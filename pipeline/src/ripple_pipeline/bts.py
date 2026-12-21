"""Download and clean the BTS On-Time Performance data, one month at a time.

Source: Bureau of Transportation Statistics, "Reporting Carrier On-Time Performance
(1987-present)". Public domain. Times in the source are local to each airport, as HHMM.
"""

import io
import shutil
import urllib.request
import zipfile
from pathlib import Path

import polars as pl

from ripple_pipeline.paths import PROCESSED_DIR, RAW_DIR

URL_TEMPLATE = (
    "https://transtats.bts.gov/PREZIP/"
    "On_Time_Reporting_Carrier_On_Time_Performance_1987_present_{year}_{month}.zip"
)
USER_AGENT = "ripple-flights-data-pipeline"

# Source column -> our column name and type. Everything else is dropped.
COLUMNS: dict[str, tuple[str, pl.DataType]] = {
    "FlightDate": ("flight_date", pl.Date()),
    "Reporting_Airline": ("airline", pl.String()),
    "Tail_Number": ("tail_number", pl.String()),
    "Flight_Number_Reporting_Airline": ("flight_number", pl.String()),
    "Origin": ("origin", pl.String()),
    "Dest": ("dest", pl.String()),
    "CRSDepTime": ("sched_dep_hhmm", pl.Int16()),
    "DepTime": ("dep_hhmm", pl.Int16()),
    "DepDelay": ("dep_delay", pl.Int16()),
    "CRSArrTime": ("sched_arr_hhmm", pl.Int16()),
    "ArrTime": ("arr_hhmm", pl.Int16()),
    "ArrDelay": ("arr_delay", pl.Int16()),
    "Cancelled": ("cancelled", pl.Boolean()),
    "CancellationCode": ("cancellation_code", pl.String()),
    "Diverted": ("diverted", pl.Boolean()),
    "CRSElapsedTime": ("sched_elapsed_min", pl.Int16()),
    "Distance": ("distance_mi", pl.Int16()),
    "CarrierDelay": ("carrier_delay", pl.Int16()),
    "WeatherDelay": ("weather_delay", pl.Int16()),
    "NASDelay": ("nas_delay", pl.Int16()),
    "SecurityDelay": ("security_delay", pl.Int16()),
    "LateAircraftDelay": ("late_aircraft_delay", pl.Int16()),
}

MIN_ROWS_PER_MONTH = 100_000


class DataCheckError(ValueError):
    """Raised when a downloaded file doesn't look like valid BTS data."""


def source_url(year: int, month: int) -> str:
    if not 1 <= month <= 12:
        raise ValueError(f"month must be 1-12, got {month}")
    return URL_TEMPLATE.format(year=year, month=month)


def download(year: int, month: int, dest_dir: Path = RAW_DIR) -> Path:
    """Download the month's zip unless it's already on disk. Returns the zip path."""
    dest_dir.mkdir(parents=True, exist_ok=True)
    path = dest_dir / f"bts_{year}_{month}.zip"
    if path.exists():
        return path
    tmp = path.with_suffix(".zip.part")
    request = urllib.request.Request(source_url(year, month), headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=300) as response, tmp.open("wb") as out:
        shutil.copyfileobj(response, out)
    tmp.rename(path)
    return path


def read_zip(zip_path: Path) -> pl.DataFrame:
    """Read the CSV inside a BTS zip, keeping and renaming only the columns we use."""
    with zipfile.ZipFile(zip_path) as zf:
        csv_names = [n for n in zf.namelist() if n.lower().endswith(".csv")]
        if len(csv_names) != 1:
            raise DataCheckError(f"expected one CSV in {zip_path.name}, found {csv_names}")
        raw = zf.read(csv_names[0])

    header = pl.read_csv(io.BytesIO(raw), n_rows=0).columns
    missing = [c for c in COLUMNS if c not in header]
    if missing:
        raise DataCheckError(f"{zip_path.name} is missing columns: {missing}")

    # Read everything as text first, then cast: the source writes numbers like "109.00".
    df = pl.read_csv(
        io.BytesIO(raw),
        columns=list(COLUMNS),
        schema_overrides=dict.fromkeys(COLUMNS, pl.String()),
    )
    return df.select(
        _cast(pl.col(src), dtype).alias(name) for src, (name, dtype) in COLUMNS.items()
    )


def _cast(col: pl.Expr, dtype: pl.DataType) -> pl.Expr:
    col = col.str.strip_chars().replace("", None)
    if dtype == pl.Date():
        return col.str.to_date("%Y-%m-%d")
    if dtype == pl.Boolean():
        return col.cast(pl.Float64).cast(pl.Int8).cast(pl.Boolean)
    if dtype == pl.Int16():
        return col.cast(pl.Float64).round(0).cast(pl.Int16)
    return col


def check(df: pl.DataFrame, year: int, month: int, min_rows: int = MIN_ROWS_PER_MONTH) -> None:
    """Fail loudly if the data doesn't look like a normal month of US flights."""
    problems: list[str] = []
    if df.height < min_rows:
        problems.append(f"only {df.height} rows (expected at least {min_rows})")

    wrong_month = df.filter(
        (pl.col("flight_date").dt.year() != year) | (pl.col("flight_date").dt.month() != month)
    ).height
    if wrong_month:
        problems.append(f"{wrong_month} rows are outside {year}-{month:02d}")

    for col in ("flight_date", "airline", "origin", "dest", "sched_dep_hhmm", "sched_arr_hhmm"):
        nulls = df.get_column(col).null_count()
        if nulls:
            problems.append(f"{nulls} rows have no {col}")

    bad_codes = df.filter(
        ~pl.col("origin").str.contains(r"^[A-Z0-9]{3}$")
        | ~pl.col("dest").str.contains(r"^[A-Z0-9]{3}$")
    ).height
    if bad_codes:
        problems.append(f"{bad_codes} rows have malformed airport codes")

    for col in ("sched_dep_hhmm", "dep_hhmm", "sched_arr_hhmm", "arr_hhmm"):
        bad_times = df.filter(
            (pl.col(col) < 0) | (pl.col(col) > 2400) | (pl.col(col) % 100 > 59)
        ).height
        if bad_times:
            problems.append(f"{bad_times} rows have impossible {col} values")

    flown = df.filter(~pl.col("cancelled") & ~pl.col("diverted"))
    no_arrival = flown.get_column("arr_delay").null_count()
    if no_arrival:
        problems.append(f"{no_arrival} completed flights have no arrival delay")

    if problems:
        raise DataCheckError(f"BTS {year}-{month:02d} failed checks: " + "; ".join(problems))


def process_month(year: int, month: int, out_dir: Path = PROCESSED_DIR / "flights") -> Path:
    """Download, clean and check one month, then save it as Parquet. Returns the file path."""
    df = read_zip(download(year, month))
    check(df, year, month)
    out_dir.mkdir(parents=True, exist_ok=True)
    out = out_dir / f"{year}-{month:02d}.parquet"
    df.sort("flight_date", "airline", "tail_number", "sched_dep_hhmm").write_parquet(
        out, compression="zstd"
    )
    return out
