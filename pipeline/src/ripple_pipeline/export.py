"""Export one day as a compact JSON file the website loads directly (no backend needed).

Columns are stored as parallel arrays ("columnar") rather than one object per flight,
which keeps the file small. Times are minutes from midnight at the source airport.
"""

import json
from dataclasses import asdict
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import polars as pl

from ripple_pipeline.paths import PROCESSED_DIR, REPO_ROOT
from ripple_pipeline.replay_days import REPLAY_DAYS, ReplayDayConfig

REPLAY_DIR = REPO_ROOT / "apps" / "web" / "public" / "replay"
INDEX_PATH = REPO_ROOT / "apps" / "web" / "src" / "lib" / "replay" / "days.json"

# BTS delay cause columns -> labels used on the site.
CAUSES = {
    "carrier_delay": "airline",
    "weather_delay": "weather",
    "nas_delay": "air_traffic",
    "late_aircraft_delay": "late_aircraft",
    "security_delay": "security",
}
FORMAT_VERSION = 1

FLIGHT_FIELDS = [
    "airline",
    "flight_number",
    "tail_number",
    "origin",
    "dest",
    "sched_dep",
    "sched_arr",
    "dep",
    "arr",
    "dep_delay",
    "arr_delay",
    "cancelled",
    "diverted",
    "prev",
    "inbound_delay",
    "absorbed",
    "carried",
    "new_delay",
    "air_delay",
    "chain_root",
    "chain_position",
    "chain_source",
]


def build_day(chains: pl.DataFrame, airports: pl.DataFrame, day: date, source_airport: str) -> dict:
    flights = chains.filter(pl.col("flight_date") == day)
    if flights.is_empty():
        raise ValueError(f"no flights on {day}")

    tz = airports.filter(pl.col("code") == source_airport).item(0, "tz")
    t0 = datetime(day.year, day.month, day.day, tzinfo=ZoneInfo(tz)).astimezone(ZoneInfo("UTC"))

    codes = sorted(set(flights.get_column("origin")) | set(flights.get_column("dest")))
    code_index = {code: i for i, code in enumerate(codes)}
    # Position of each flight in this file, so links can point at other flights.
    flight_index = {fid: i for i, fid in enumerate(flights.get_column("flight_id"))}

    def minutes(col: str) -> pl.Expr:
        return ((pl.col(col) - pl.lit(t0)).dt.total_minutes()).cast(pl.Int32)

    cols = flights.select(
        "airline",
        "flight_number",
        "tail_number",
        pl.col("origin").replace_strict(code_index).alias("origin"),
        pl.col("dest").replace_strict(code_index).alias("dest"),
        minutes("sched_dep_utc").alias("sched_dep"),
        minutes("sched_arr_utc").alias("sched_arr"),
        minutes("dep_utc").alias("dep"),
        minutes("arr_utc").alias("arr"),
        "dep_delay",
        "arr_delay",
        pl.col("cancelled").cast(pl.Int8),
        pl.col("diverted").cast(pl.Int8),
        # Links to flights outside this day (e.g. last night's arrival) become null.
        pl.col("prev_flight_id").replace_strict(flight_index, default=None).alias("prev"),
        "inbound_delay",
        "absorbed",
        "carried",
        "new_delay",
        "air_delay",
        pl.col("chain_root_id").replace_strict(flight_index, default=None).alias("chain_root"),
        "chain_position",
        pl.col("chain_source_airport")
        .replace_strict(code_index, default=None)
        .alias("chain_source"),
    )

    airport_rows = (
        airports.filter(pl.col("code").is_in(codes))
        .sort("code")
        .select("code", "name", "city", "region", "lat", "lon")
    )
    if airport_rows.height != len(codes):
        raise ValueError("some airports used by flights have no location")

    # Same rule as the storm ranking: chains that started on this day, including legs
    # that run past midnight.
    spread = chains.filter(
        (pl.col("carried") > 0)
        & (pl.col("chain_source_airport") == source_airport)
        & (pl.col("origin") != source_airport)
        & pl.col("chain_root_id").is_in(flights.get_column("flight_id").implode())
    )
    at_source = flights.filter(pl.col("origin") == source_airport)
    cause_minutes = {label: int(at_source[col].sum() or 0) for col, label in CAUSES.items()}
    cause_total = sum(cause_minutes.values()) or 1

    return {
        "version": FORMAT_VERSION,
        "date": day.isoformat(),
        "source_airport": source_airport,
        "time_zone": tz,
        "t0_utc": t0.isoformat(),
        "summary": {
            "flights": flights.height,
            "airports": len(codes),
            "spread_min": int(spread.get_column("carried").sum()),
            "spread_airports": spread.get_column("origin").n_unique(),
            "spread_flights": spread.height,
            "source_departures": at_source.height,
            "source_late_share": round(float((at_source["dep_delay"] >= 15).mean() or 0), 3),
            "source_cancel_share": round(float(at_source["cancelled"].mean() or 0), 3),
            "us_late_share": round(float((flights["arr_delay"] >= 15).mean() or 0), 3),
            "us_cancel_share": round(float(flights["cancelled"].mean() or 0), 3),
            # Share of delay minutes at the source airport, by the airlines' reported cause.
            "source_causes": {k: round(v / cause_total, 3) for k, v in cause_minutes.items()},
        },
        "airports": {
            "code": airport_rows["code"].to_list(),
            "name": airport_rows["name"].to_list(),
            "city": airport_rows["city"].to_list(),
            "region": airport_rows["region"].to_list(),
            "lat": [round(v, 4) for v in airport_rows["lat"]],
            "lon": [round(v, 4) for v in airport_rows["lon"]],
        },
        "flights": {field: cols.get_column(field).to_list() for field in FLIGHT_FIELDS},
    }


def export_day(day: date, source_airport: str, out_dir: Path = REPLAY_DIR) -> Path:
    month = f"{day.year}-{day.month:02d}"
    chains = pl.read_parquet(PROCESSED_DIR / "chains" / f"{month}.parquet")
    airports = pl.read_parquet(PROCESSED_DIR / "airports.parquet")
    payload = build_day(chains, airports, day, source_airport)
    out_dir.mkdir(parents=True, exist_ok=True)
    out = out_dir / f"{day.isoformat()}.json"
    out.write_text(json.dumps(payload, separators=(",", ":")))
    return out


def export_all(days: list[ReplayDayConfig] = REPLAY_DAYS) -> list[Path]:
    """Export every curated day, plus the index the website uses to list them."""
    paths = [export_day(d.day, d.airport) for d in days]
    index = []
    for config, path in zip(days, paths, strict=True):
        summary = json.loads(path.read_text())["summary"]
        index.append(
            {
                **{k: v for k, v in asdict(config).items() if k != "day"},
                "date": config.day.isoformat(),
                "title": config.title,
                "summary": summary,
            }
        )
    INDEX_PATH.write_text(json.dumps(index, indent=2) + "\n")
    return [*paths, INDEX_PATH]
