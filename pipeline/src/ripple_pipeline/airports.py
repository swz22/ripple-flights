"""Airport names, coordinates and time zones, from OurAirports (public domain).

BTS reports times in each airport's local time, so every airport needs a time zone
to put all flights on one clock. Time zones come from the coordinates.
"""

import shutil
import urllib.request
from pathlib import Path

import polars as pl
from timezonefinder import TimezoneFinder

from ripple_pipeline.paths import PROCESSED_DIR, RAW_DIR

SOURCE_URL = "https://davidmegginson.github.io/ourairports-data/airports.csv"
USER_AGENT = "ripple-flights-data-pipeline"

# US states plus the territories that appear in BTS data.
US_COUNTRIES = ["US", "PR", "VI", "GU", "AS", "MP"]
AIRPORT_TYPES = ["large_airport", "medium_airport", "small_airport"]
TYPE_RANK = {"large_airport": 0, "medium_airport": 1, "small_airport": 2}

# Codes BTS still uses after OurAirports switched to a newer one, matched by the
# airport's permanent ICAO identifier instead.
BTS_CODE_ALIASES = {
    "PBI": "KPBI",  # Palm Beach International, listed in OurAirports as DJT
}


def download(dest_dir: Path = RAW_DIR) -> Path:
    dest_dir.mkdir(parents=True, exist_ok=True)
    path = dest_dir / "ourairports_airports.csv"
    if path.exists():
        return path
    tmp = path.with_suffix(".csv.part")
    request = urllib.request.Request(SOURCE_URL, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=120) as response, tmp.open("wb") as out:
        shutil.copyfileobj(response, out)
    tmp.rename(path)
    return path


def clean(raw: pl.DataFrame) -> pl.DataFrame:
    """One row per US airport code (IATA), with coordinates and a time zone."""
    aliases = raw.filter(pl.col("ident").is_in(list(BTS_CODE_ALIASES.values()))).with_columns(
        pl.col("ident")
        .replace_strict({v: k for k, v in BTS_CODE_ALIASES.items()})
        .alias("iata_code")
    )
    airports = (
        pl.concat([raw.filter(~pl.col("iata_code").is_in(list(BTS_CODE_ALIASES))), aliases])
        .filter(
            pl.col("iata_code").is_not_null()
            & pl.col("iso_country").is_in(US_COUNTRIES)
            & pl.col("type").is_in(AIRPORT_TYPES)
        )
        # A few codes appear twice (e.g. an old closed field). Prefer airports with
        # scheduled service, then the bigger one.
        .with_columns(
            (pl.col("scheduled_service") != "yes").alias("_no_service"),
            pl.col("type").replace_strict(TYPE_RANK).alias("_type_rank"),
        )
        .sort("iata_code", "_no_service", "_type_rank")
        .unique("iata_code", keep="first", maintain_order=True)
        .select(
            pl.col("iata_code").alias("code"),
            "name",
            pl.col("municipality").alias("city"),
            # State for US airports (e.g. "TX"); the territory code otherwise (e.g. "PR").
            pl.when(pl.col("iso_country") == "US")
            .then(pl.col("iso_region").str.replace(r"^US-", ""))
            .otherwise(pl.col("iso_country"))
            .alias("region"),
            pl.col("latitude_deg").cast(pl.Float64).alias("lat"),
            pl.col("longitude_deg").cast(pl.Float64).alias("lon"),
            pl.col("type").str.replace("_airport", "").alias("size"),
        )
    )
    finder = TimezoneFinder()
    zones = [
        finder.timezone_at(lng=lon, lat=lat)
        for lat, lon in airports.select("lat", "lon").iter_rows()
    ]
    return airports.with_columns(pl.Series("tz", zones, dtype=pl.String))


def check_coverage(airports: pl.DataFrame, flights: pl.DataFrame) -> list[str]:
    """Airport codes used by flights that have no location. Should be empty."""
    used = pl.concat([flights.get_column("origin"), flights.get_column("dest")]).unique()
    known = set(airports.get_column("code"))
    return sorted(code for code in used if code not in known)


def build(out_path: Path = PROCESSED_DIR / "airports.parquet") -> Path:
    raw = pl.read_csv(download(), infer_schema=False)
    airports = clean(raw)
    missing_tz = airports.filter(pl.col("tz").is_null()).get_column("code").to_list()
    if missing_tz:
        raise ValueError(f"no time zone found for airports: {missing_tz}")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    airports.write_parquet(out_path)
    return out_path
