"""Summaries behind the airport pages and the Explore page.

Definitions (the same everywhere on the site):
- A departure is "late" when it leaves 15 or more minutes after schedule, the
  industry's standard threshold. Cancelled flights are counted separately.
- An arrival is "on time" when it arrives less than 15 minutes late.
- Rates on small groups are hidden below MIN_FLIGHTS, so a "100% late" from three
  flights never appears.
"""

import json
from pathlib import Path

import polars as pl

from ripple_pipeline.paths import PROCESSED_DIR, REPO_ROOT

OUT_DIR = REPO_ROOT / "apps" / "web" / "src" / "data"
TOP_AIRPORTS = 50
MIN_FLIGHTS = 30
MIN_ROUTE_FLIGHTS = 200

AIRLINE_NAMES = {
    "AA": "American",
    "AS": "Alaska",
    "B6": "JetBlue",
    "DL": "Delta",
    "F9": "Frontier",
    "G4": "Allegiant",
    "HA": "Hawaiian",
    "MQ": "Envoy",
    "NK": "Spirit",
    "OH": "PSA",
    "OO": "SkyWest",
    "UA": "United",
    "WN": "Southwest",
    "YX": "Republic",
    "9E": "Endeavor",
}
CAUSES = {
    "late_aircraft_delay": "late_aircraft",
    "carrier_delay": "airline",
    "nas_delay": "air_traffic",
    "weather_delay": "weather",
    "security_delay": "security",
}
WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

DEP_LATE = pl.col("dep_delay") >= 15
FLOWN = ~pl.col("cancelled")


def _share(expr: pl.Expr) -> pl.Expr:
    return expr.mean().round(4)


def departure_stats(df: pl.DataFrame) -> dict:
    """Headline numbers for a set of departures."""
    flown = df.filter(FLOWN)
    late = flown.filter(DEP_LATE)
    return {
        "departures": df.height,
        "late_share": round(float(flown.select(_share(DEP_LATE)).item() or 0), 4),
        "cancel_share": round(float(df.select(_share(pl.col("cancelled"))).item() or 0), 4),
        "avg_late_delay_min": round(float(late["dep_delay"].mean() or 0), 1),
    }


def heatmap(df: pl.DataFrame, min_flights: int = MIN_FLIGHTS) -> list[dict]:
    """Share of departures leaving late, by weekday and scheduled hour (local time)."""
    return (
        df.filter(FLOWN)
        .with_columns(
            (pl.col("flight_date").dt.weekday() - 1).alias("weekday"),  # Mon = 0
            (pl.col("sched_dep_hhmm") // 100).clip(0, 23).alias("hour"),
        )
        .group_by("weekday", "hour")
        .agg(pl.len().alias("flights"), _share(DEP_LATE).alias("late_share"))
        .filter(pl.col("flights") >= min_flights)
        .sort("weekday", "hour")
        .to_dicts()
    )


def best_hours(cells: list[dict], top: int = 3) -> list[dict]:
    """Scheduled hours with the lowest share of late departures, across all weekdays."""
    by_hour = (
        pl.DataFrame(cells)
        .with_columns((pl.col("late_share") * pl.col("flights")).alias("late"))
        .group_by("hour")
        .agg(pl.col("flights").sum(), pl.col("late").sum())
        .filter(pl.col("flights") >= MIN_FLIGHTS * 7)
        .with_columns((pl.col("late") / pl.col("flights")).round(4).alias("late_share"))
        .sort(["late_share", "hour"])
    )
    return by_hour.select("hour", "late_share", "flights").head(top).to_dicts()


def causes(df: pl.DataFrame) -> dict:
    """Share of delay minutes by reported cause, for flights 15+ min late."""
    late = df.filter(pl.col("arr_delay") >= 15)
    minutes = {name: int(late[src].fill_null(0).sum()) for src, name in CAUSES.items()}
    total = sum(minutes.values()) or 1
    return {name: round(m / total, 4) for name, m in minutes.items()}


def causes_by_month(df: pl.DataFrame) -> list[dict]:
    """Share of delay minutes by reported cause, per month, for flights 15+ min late."""
    late = df.filter(pl.col("arr_delay") >= 15)
    rows = (
        late.group_by(pl.col("flight_date").dt.strftime("%Y-%m").alias("month"))
        .agg([pl.col(src).fill_null(0).sum().alias(name) for src, name in CAUSES.items()])
        .sort("month")
    )
    out = []
    for r in rows.to_dicts():
        total = sum(r[name] for name in CAUSES.values()) or 1
        out.append({"month": r["month"], **{n: round(r[n] / total, 4) for n in CAUSES.values()}})
    return out


def routes(df: pl.DataFrame, top: int = 10) -> dict:
    """Busiest routes from this airport, and the least reliable well-flown ones."""
    by_dest = (
        df.group_by("dest")
        .agg(
            pl.len().alias("flights"),
            _share(pl.col("cancelled")).alias("cancel_share"),
            pl.col("dep_delay").filter(FLOWN).ge(15).mean().round(4).alias("late_share"),
        )
        # Ties break alphabetically so every run writes identical files.
        .sort(["flights", "dest"], descending=[True, False])
    )
    busiest = by_dest.head(top)
    worst = (
        by_dest.filter(pl.col("flights") >= MIN_ROUTE_FLIGHTS)
        .sort(["late_share", "dest"], descending=[True, False])
        .head(5)
    )
    return {"busiest": busiest.to_dicts(), "least_reliable": worst.to_dicts()}


def spread_from(chains: pl.DataFrame, airport: str, top: int = 5) -> dict:
    """Delay this airport passed on to others through aircraft, and where it went."""
    passed = chains.filter(
        (pl.col("chain_source_airport") == airport)
        & (pl.col("carried") > 0)
        & (pl.col("origin") != airport)
    )
    receivers = (
        passed.group_by("origin")
        .agg(pl.col("carried").sum().alias("minutes"))
        .sort(["minutes", "origin"], descending=[True, False])
        .head(top)
        .rename({"origin": "airport"})
    )
    return {"minutes": int(passed["carried"].sum() or 0), "top_receivers": receivers.to_dicts()}


def airport_summary(flights: pl.DataFrame, chains: pl.DataFrame, code: str, info: dict) -> dict:
    deps = flights.filter(pl.col("origin") == code)
    cells = heatmap(deps)
    return {
        "code": code,
        **info,
        "stats": departure_stats(deps),
        "heatmap": cells,
        "best_hours": best_hours(cells),
        "causes": causes(deps),
        "routes": routes(deps),
        "spread": spread_from(chains, code),
    }


def daily(flights: pl.DataFrame) -> list[dict]:
    """Share of flights arriving 15+ minutes late, every day."""
    return (
        flights.filter(FLOWN & ~pl.col("diverted"))
        .group_by("flight_date")
        .agg(pl.len().alias("flights"), _share(pl.col("arr_delay") >= 15).alias("late_share"))
        .sort("flight_date")
        .with_columns(pl.col("flight_date").cast(pl.String).alias("date"))
        .select("date", "flights", "late_share")
        .to_dicts()
    )


def monthly(flights: pl.DataFrame) -> list[dict]:
    flown = FLOWN & ~pl.col("diverted")
    return (
        flights.group_by(pl.col("flight_date").dt.strftime("%Y-%m").alias("month"))
        .agg(
            pl.len().alias("flights"),
            (pl.col("arr_delay") >= 15).filter(flown).mean().round(4).alias("late_share"),
            _share(pl.col("cancelled")).alias("cancel_share"),
        )
        .sort("month")
        .to_dicts()
    )


def airlines(flights: pl.DataFrame, chains: pl.DataFrame) -> list[dict]:
    flown = FLOWN & ~pl.col("diverted")
    base = flights.group_by("airline").agg(
        pl.len().alias("flights"),
        (pl.col("arr_delay") < 15).filter(flown).mean().round(4).alias("on_time_share"),
        _share(pl.col("cancelled")).alias("cancel_share"),
    )
    carry = (
        chains.filter(FLOWN)
        .group_by("airline")
        .agg((pl.col("carried").fill_null(0) > 0).mean().round(4).alias("carried_in_share"))
    )
    return (
        base.join(carry, on="airline", how="left")
        .with_columns(pl.col("airline").replace_strict(AIRLINE_NAMES, default=None).alias("name"))
        .with_columns(pl.coalesce("name", "airline").alias("name"))
        .sort(["on_time_share", "airline"], descending=[True, False])
        .to_dicts()
    )


def top_spreaders(chains: pl.DataFrame, top: int = 10) -> list[dict]:
    """Airports whose delays travelled furthest through aircraft, in total minutes."""
    return (
        chains.filter(
            (pl.col("carried") > 0) & (pl.col("origin") != pl.col("chain_source_airport"))
        )
        .group_by(pl.col("chain_source_airport").alias("airport"))
        .agg(pl.col("carried").sum().alias("minutes"))
        .sort(["minutes", "airport"], descending=[True, False])
        .head(top)
        .to_dicts()
    )


def _write(path: Path, payload: object) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, separators=(",", ":"), default=str))
    return path


def build(out_dir: Path = OUT_DIR) -> list[Path]:
    chains = pl.read_parquet(sorted((PROCESSED_DIR / "chains").glob("*.parquet")))
    flights = chains  # chain files hold every flight, plus the chain columns
    airports = pl.read_parquet(PROCESSED_DIR / "airports.parquet")

    busiest = (
        flights.group_by("origin")
        .len()
        .sort(["len", "origin"], descending=[True, False])
        .head(TOP_AIRPORTS)["origin"]
        .to_list()
    )
    info = {
        r["code"]: {"name": r["name"], "city": r["city"], "region": r["region"]}
        for r in airports.filter(pl.col("code").is_in(busiest)).to_dicts()
    }
    national = {**departure_stats(flights), "causes": causes(flights)}
    period = {
        "from": str(flights["flight_date"].min()),
        "to": str(flights["flight_date"].max()),
    }

    written = []
    index = []
    for code in busiest:
        summary = airport_summary(flights, chains, code, info[code])
        written.append(_write(out_dir / "airports" / f"{code}.json", summary))
        index.append({"code": code, **info[code], **summary["stats"]})

    written.append(
        _write(
            out_dir / "airports.json", {"period": period, "national": national, "airports": index}
        )
    )
    used = set(flights["origin"]) | set(flights["dest"])
    # City, position and time zone for every airport the flights use:
    # {"DFW": ["Dallas-Fort Worth", 32.8968, -97.038, "America/Chicago"], ...}
    places = {
        r["code"]: [r["city"] or r["name"], round(r["lat"], 4), round(r["lon"], 4), r["tz"]]
        for r in airports.filter(pl.col("code").is_in(list(used))).to_dicts()
    }
    written.append(_write(out_dir / "airport-places.json", dict(sorted(places.items()))))

    explore = {
        "period": period,
        "national": national,
        "monthly": monthly(flights),
        "daily": daily(flights),
        "airlines": airlines(flights, chains),
        "top_spreaders": [{**row, **info.get(row["airport"], {})} for row in top_spreaders(chains)],
        "causes_by_month": causes_by_month(flights),
    }
    written.append(_write(out_dir / "explore.json", explore))
    return written
