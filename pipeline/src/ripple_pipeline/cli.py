import argparse
from datetime import date

import polars as pl

from ripple_pipeline import airports, analytics, bts, chains, export, storms
from ripple_pipeline.paths import PROCESSED_DIR


def main() -> None:
    parser = argparse.ArgumentParser(prog="ripple-pipeline", description="Ripple data pipeline")
    commands = parser.add_subparsers(dest="command", required=True)

    flights = commands.add_parser("flights", help="download and clean BTS flight data")
    flights.add_argument("months", nargs="+", help="months to process, as YYYY-MM")

    commands.add_parser("airports", help="build airport locations and time zones")

    chain_cmd = commands.add_parser("chains", help="trace delay chains through aircraft")
    chain_cmd.add_argument("months", nargs="+", help="months to process, as YYYY-MM")

    storm_cmd = commands.add_parser("storms", help="rank days by how far delays spread")
    storm_cmd.add_argument("--top", type=int, default=10, help="how many days to show")
    storm_cmd.add_argument(
        "--by",
        choices=sorted(storms.RANK_BY),
        default="total",
        help="total minutes spread, or minutes spread per departure at the source",
    )

    export_cmd = commands.add_parser("export", help="export one day for the website's replay")
    export_cmd.add_argument("day", help="day to export, as YYYY-MM-DD")
    export_cmd.add_argument("airport", help="source airport code, e.g. DFW")

    commands.add_parser("export-all", help="export every curated replay day and the index")

    commands.add_parser("analytics", help="write airport and Explore summaries for the website")

    args = parser.parse_args()
    if args.command == "flights":
        for value in args.months:
            year, month = (int(part) for part in value.split("-"))
            path = bts.process_month(year, month)
            print(f"{value}: saved {path}")
    elif args.command == "chains":
        for value in args.months:
            year, month = (int(part) for part in value.split("-"))
            path = chains.process_month(year, month)
            print(f"{value}: saved {path}")
    elif args.command == "storms":
        ranked = storms.rank_days(storms.load_all_chains(), top=args.top, by=args.by)
        out = PROCESSED_DIR / f"storm_days_{args.by}.parquet"
        ranked.write_parquet(out)
        _print_storm_days(ranked)
        print(f"saved {out}")
    elif args.command == "export":
        path = export.export_day(date.fromisoformat(args.day), args.airport.upper())
        print(f"saved {path} ({path.stat().st_size / 1024:,.0f} KB)")
    elif args.command == "export-all":
        for path in export.export_all():
            print(f"saved {path} ({path.stat().st_size / 1024:,.0f} KB)")
    elif args.command == "analytics":
        paths = analytics.build()
        size = sum(p.stat().st_size for p in paths) / 1024
        print(f"saved {len(paths)} files to {analytics.OUT_DIR} ({size:,.0f} KB)")
    elif args.command == "airports":
        path = airports.build()
        print(f"saved {path}")
        _report_coverage(pl.read_parquet(path))


def _report_coverage(airport_table: pl.DataFrame) -> None:
    """Warn about airports in the downloaded flight data that have no location."""
    flight_files = sorted((PROCESSED_DIR / "flights").glob("*.parquet"))
    if not flight_files:
        return
    flights = pl.read_parquet(flight_files, columns=["origin", "dest"])
    missing = airports.check_coverage(airport_table, flights)
    if missing:
        print(f"warning: no location for {len(missing)} airports used by flights: {missing}")
    else:
        print(f"all airports in {len(flight_files)} month(s) of flights have locations")


if __name__ == "__main__":
    main()


def _print_storm_days(ranked: pl.DataFrame) -> None:
    print(
        f"{'date':<11} {'source':<6} {'spread min':>10} {'per dep':>7} {'airports':>8} "
        f"{'late at src':>11} "
        f"{'cxl at src':>10} {'US late':>7} {'US cxl':>6}"
    )
    for r in ranked.iter_rows(named=True):
        print(
            f"{r['flight_date']!s:<11} {r['airport']:<6} {r['spread_min']:>10,} "
            f"{r['spread_per_departure']:>7.1f} {r['airports_reached']:>8} "
            f"{r['late_share']:>11.0%} {r['cancel_share']:>10.0%} "
            f"{r['us_late_share']:>7.0%} {r['us_cancel_share']:>6.0%}"
        )
