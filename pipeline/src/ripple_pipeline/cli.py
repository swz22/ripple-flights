import argparse

import polars as pl

from ripple_pipeline import airports, bts, chains
from ripple_pipeline.paths import PROCESSED_DIR


def main() -> None:
    parser = argparse.ArgumentParser(prog="ripple-pipeline", description="Ripple data pipeline")
    commands = parser.add_subparsers(dest="command", required=True)

    flights = commands.add_parser("flights", help="download and clean BTS flight data")
    flights.add_argument("months", nargs="+", help="months to process, as YYYY-MM")

    commands.add_parser("airports", help="build airport locations and time zones")

    chain_cmd = commands.add_parser("chains", help="trace delay chains through aircraft")
    chain_cmd.add_argument("months", nargs="+", help="months to process, as YYYY-MM")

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
