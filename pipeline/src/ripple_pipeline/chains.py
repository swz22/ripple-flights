"""Trace how delays pass from flight to flight on the same aircraft.

For each aircraft (tail number), flights are put in time order. For each pair of
back-to-back flights where the plane lands at A and then leaves from A:

    inbound   = how late the plane arrived
    absorbed  = part of the inbound delay soaked up by spare ground time
                (scheduled ground time beyond MIN_TURN_MIN)
    carried   = inbound delay not absorbed, capped at the next departure's delay
    new_delay = the rest of the next departure's delay, created at that airport

A chain is a run of flights that keep carrying delay forward. Each chain's source
airport is where its first flight picked up the most new delay.

Limits: this follows aircraft only. BTS has no crew data, so delays passed along
by crews are not traced.
"""

from pathlib import Path

import polars as pl

from ripple_pipeline.paths import PROCESSED_DIR

# Assumed minimum time on the ground between flights. Real values vary by aircraft
# (about 25 min for regional jets to 60+ for widebodies). 50 was chosen by checking
# July 2026 against the airlines' own "late aircraft" delay reports: from 30 to 50
# minutes, agreement on whether a late inbound plane contributed rises from 75% to
# 82%, and it stays flat above 50. Our totals come to about 78% of the airlines',
# because we only count delay up to the next departure's delay (a conservative cap).
MIN_TURN_MIN = 50
# Longer gaps than this are treated as separate trips (e.g. overnight maintenance).
MAX_LINK_GAP_MIN = 12 * 60


def add_utc_times(flights: pl.DataFrame, airports: pl.DataFrame) -> pl.DataFrame:
    """Add scheduled and actual departure/arrival times in UTC.

    BTS times are local to each airport. Scheduled departure is converted using the
    origin's time zone; everything else is derived from durations, which avoids
    errors around midnight and across time zones.
    """
    zones = airports.select(pl.col("code").alias("origin"), pl.col("tz").alias("_tz"))
    with_tz = flights.with_row_index("_order").join(zones, on="origin", how="left")
    missing = with_tz.filter(pl.col("_tz").is_null()).get_column("origin").unique().to_list()
    if missing:
        raise ValueError(f"no time zone for origin airports: {sorted(missing)}")

    local_dep = pl.col("flight_date").cast(pl.Datetime("us")) + pl.duration(
        minutes=(pl.col("sched_dep_hhmm") // 100) * 60 + pl.col("sched_dep_hhmm") % 100
    )
    parts = []
    # Time zone conversion needs one zone per call, so convert each zone's flights together.
    for (zone,), part in with_tz.partition_by("_tz", as_dict=True).items():
        parts.append(
            part.with_columns(
                local_dep.dt.replace_time_zone(zone, ambiguous="earliest", non_existent="null")
                .dt.convert_time_zone("UTC")
                .alias("sched_dep_utc")
            )
        )
    # Converting zone by zone shuffles rows; put them back in their original order.
    out = pl.concat(parts).sort("_order").drop("_tz", "_order")
    return out.with_columns(
        (pl.col("sched_dep_utc") + pl.duration(minutes=pl.col("sched_elapsed_min"))).alias(
            "sched_arr_utc"
        ),
        (pl.col("sched_dep_utc") + pl.duration(minutes=pl.col("dep_delay"))).alias("dep_utc"),
    ).with_columns(
        (pl.col("sched_arr_utc") + pl.duration(minutes=pl.col("arr_delay"))).alias("arr_utc"),
    )


def build_chains(flights: pl.DataFrame) -> pl.DataFrame:
    """Link each flight to the previous flight on the same aircraft and split its delay.

    Expects the columns added by add_utc_times. Cancelled and diverted flights, and
    flights without a tail number, are kept but never linked.
    """
    linkable = pl.col("tail_number").is_not_null() & ~pl.col("cancelled") & ~pl.col("diverted")
    df = flights.with_row_index("flight_id").with_columns(linkable.alias("_linkable"))
    legs = df.filter("_linkable").sort("tail_number", "sched_dep_utc")

    prev = lambda col: pl.col(col).shift(1).over("tail_number")  # noqa: E731
    legs = legs.with_columns(
        prev("flight_id").alias("prev_flight_id"),
        prev("dest").alias("_prev_dest"),
        prev("arr_delay").alias("_prev_arr_delay"),
        ((pl.col("sched_dep_utc") - prev("sched_arr_utc")).dt.total_minutes()).alias(
            "sched_turn_min"
        ),
    )
    is_link = (pl.col("_prev_dest") == pl.col("origin")) & pl.col("sched_turn_min").is_between(
        0, MAX_LINK_GAP_MIN
    )
    dep_late = pl.col("dep_delay").clip(lower_bound=0)
    legs = (
        legs.with_columns(
            pl.when(is_link).then(pl.col("prev_flight_id")).alias("prev_flight_id"),
            pl.when(is_link).then(pl.col("sched_turn_min")).alias("sched_turn_min"),
            pl.when(is_link)
            .then(pl.col("_prev_arr_delay").clip(lower_bound=0))
            .otherwise(0)
            .alias("inbound_delay"),
        )
        .with_columns(
            pl.min_horizontal(
                "inbound_delay",
                (pl.col("sched_turn_min") - MIN_TURN_MIN).clip(lower_bound=0).fill_null(0),
            ).alias("absorbed"),
        )
        .with_columns(
            pl.min_horizontal(pl.col("inbound_delay") - pl.col("absorbed"), dep_late).alias(
                "carried"
            ),
        )
        .with_columns(
            (dep_late - pl.col("carried")).alias("new_delay"),
            # Delay picked up in the air or waiting to land, charged to the destination.
            (pl.col("arr_delay") - pl.col("dep_delay")).clip(lower_bound=0).alias("air_delay"),
        )
    )

    # A new chain starts at every flight that didn't carry delay in.
    legs = legs.with_columns(
        (pl.col("carried") == 0).cum_sum().over("tail_number").alias("_chain_seq"),
    ).with_columns(
        pl.col("flight_id").first().over("tail_number", "_chain_seq").alias("chain_root_id"),
        (pl.int_range(pl.len()).over("tail_number", "_chain_seq")).alias("chain_position"),
    )
    roots = legs.filter(pl.col("chain_position") == 0).select(
        pl.col("flight_id").alias("chain_root_id"),
        pl.when(pl.col("air_delay") > pl.col("new_delay"))
        .then(pl.col("dest"))
        .otherwise(pl.col("origin"))
        .alias("chain_source_airport"),
    )
    legs = legs.join(roots, on="chain_root_id", how="left")

    link_cols = [
        "flight_id",
        "prev_flight_id",
        "sched_turn_min",
        "inbound_delay",
        "absorbed",
        "carried",
        "new_delay",
        "air_delay",
        "chain_root_id",
        "chain_position",
        "chain_source_airport",
    ]
    return (
        df.join(legs.select(link_cols), on="flight_id", how="left")
        .drop("_linkable")
        .sort("flight_id")
    )


def process_month(year: int, month: int) -> Path:
    flights = pl.read_parquet(PROCESSED_DIR / "flights" / f"{year}-{month:02d}.parquet")
    airports = pl.read_parquet(PROCESSED_DIR / "airports.parquet")
    chains = build_chains(add_utc_times(flights, airports))
    out_dir = PROCESSED_DIR / "chains"
    out_dir.mkdir(parents=True, exist_ok=True)
    out = out_dir / f"{year}-{month:02d}.parquet"
    chains.write_parquet(out, compression="zstd")
    return out
