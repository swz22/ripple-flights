"""Find the days when one airport's delays spread furthest across the country.

Uses the delay chains: every minute a plane carries onto a flight leaving a
*different* airport counts as delay that spread from the chain's source airport.
"""

from pathlib import Path

import polars as pl

from ripple_pipeline.paths import PROCESSED_DIR

# Size-adjusted ranking ignores airports with fewer departures than this that day,
# where one or two very late flights would swamp the average.
MIN_DEPARTURES_FOR_RATE = 60

RANK_BY = {
    # Total delay minutes spread: favours big hubs, which have more flights to pass on.
    "total": "spread_min",
    # Delay spread per departure at the source: lets smaller airports' worst days show up.
    "size-adjusted": "spread_per_departure",
}


def rank_days(chains: pl.DataFrame, top: int = 10, by: str = "total") -> pl.DataFrame:
    """The top days, one row per day, by delay spread from a single airport.

    `by` is "total" (minutes spread) or "size-adjusted" (minutes spread per departure).
    """
    if by not in RANK_BY:
        raise ValueError(f"by must be one of {sorted(RANK_BY)}, got {by!r}")
    roots = chains.select(
        pl.col("flight_id").alias("chain_root_id"), pl.col("flight_date").alias("chain_date")
    )
    spread = (
        chains.filter(
            (pl.col("carried") > 0) & (pl.col("origin") != pl.col("chain_source_airport"))
        )
        .join(roots, on="chain_root_id", how="left")
        .group_by("chain_date", "chain_source_airport")
        .agg(
            pl.col("carried").sum().alias("spread_min"),
            pl.col("origin").n_unique().alias("airports_reached"),
            pl.len().alias("flights_hit"),
        )
        .rename({"chain_date": "flight_date", "chain_source_airport": "airport"})
    )

    at_source = chains.group_by("flight_date", pl.col("origin").alias("airport")).agg(
        pl.len().alias("departures"),
        (pl.col("dep_delay") >= 15).mean().alias("late_share"),
        pl.col("cancelled").mean().alias("cancel_share"),
        pl.col("weather_delay").sum().alias("weather_min"),
        pl.col("nas_delay").sum().alias("airspace_min"),
    )
    national = chains.group_by("flight_date").agg(
        pl.len().alias("us_flights"),
        (pl.col("arr_delay") >= 15).mean().alias("us_late_share"),
        pl.col("cancelled").mean().alias("us_cancel_share"),
    )

    ranked = (
        spread.join(at_source, on=["flight_date", "airport"], how="left")
        .join(national, on="flight_date", how="left")
        .with_columns((pl.col("spread_min") / pl.col("departures")).alias("spread_per_departure"))
    )
    if by == "size-adjusted":
        ranked = ranked.filter(pl.col("departures") >= MIN_DEPARTURES_FOR_RATE)
    return (
        ranked.sort(RANK_BY[by], descending=True)
        .unique("flight_date", keep="first", maintain_order=True)  # best airport per day
        .head(top)
    )


def load_all_chains(chain_dir: Path = PROCESSED_DIR / "chains") -> pl.DataFrame:
    files = sorted(chain_dir.glob("*.parquet"))
    if not files:
        raise FileNotFoundError(f"no chain files in {chain_dir}; run the chains step first")
    # Chain ids are row numbers within each month, so keep months separate when joining.
    return pl.concat([_with_month_key(pl.read_parquet(f), f.stem) for f in files], how="vertical")


def _with_month_key(df: pl.DataFrame, month: str) -> pl.DataFrame:
    """Make flight ids unique across months by prefixing the month."""
    key = lambda c: pl.concat_str(pl.lit(month), pl.lit("/"), pl.col(c).cast(pl.String))  # noqa: E731
    return df.with_columns(
        key("flight_id").alias("flight_id"), key("chain_root_id").alias("chain_root_id")
    )
