import argparse

from ripple_pipeline import bts


def main() -> None:
    parser = argparse.ArgumentParser(prog="ripple-pipeline", description="Ripple data pipeline")
    commands = parser.add_subparsers(dest="command", required=True)

    flights = commands.add_parser("flights", help="download and clean BTS flight data")
    flights.add_argument("months", nargs="+", help="months to process, as YYYY-MM")

    args = parser.parse_args()
    if args.command == "flights":
        for value in args.months:
            year, month = (int(part) for part in value.split("-"))
            path = bts.process_month(year, month)
            print(f"{value}: saved {path}")


if __name__ == "__main__":
    main()
