from datetime import date

import polars as pl

from ripple_pipeline import chains, export
from tests.test_chains import flight as chain_flight

NO_CAUSES = dict.fromkeys(
    ["carrier_delay", "weather_delay", "nas_delay", "late_aircraft_delay", "security_delay"]
)


def flight(**overrides):
    return chain_flight(**{**NO_CAUSES, **overrides})


AIRPORTS = pl.DataFrame(
    {
        "code": ["DFW", "DEN", "ORD"],
        "name": ["Dallas", "Denver", "Chicago"],
        "city": ["Dallas", "Denver", "Chicago"],
        "region": ["TX", "CO", "IL"],
        "lat": [32.9, 39.86, 41.98],
        "lon": [-97.04, -104.67, -87.9],
        "tz": ["America/Chicago", "America/Denver", "America/Chicago"],
    }
)
DAY = date(2026, 7, 14)


def day_chains() -> pl.DataFrame:
    rows = [
        # Yesterday's arrival into DFW: links from today's first flight point outside the day.
        flight(
            flight_date=date(2026, 7, 13),
            flight_number="0",
            origin="ORD",
            dest="DFW",
            sched_dep_hhmm=2100,
            sched_elapsed_min=150,
            dep_delay=0,
            arr_delay=0,
        ),
        flight(flight_number="1", dep_delay=95, arr_delay=90, weather_delay=90),
        flight(
            flight_number="2",
            origin="DEN",
            dest="ORD",
            sched_dep_hhmm=1810,
            sched_elapsed_min=150,
            dep_delay=75,
            arr_delay=70,
        ),
    ]
    return chains.build_chains(chains.add_utc_times(pl.DataFrame(rows), AIRPORTS))


def test_build_day_exports_only_that_day():
    payload = export.build_day(day_chains(), AIRPORTS, DAY, "DFW")
    assert payload["date"] == "2026-07-14"
    assert payload["flights"]["flight_number"] == ["1", "2"]
    assert payload["airports"]["code"] == ["DEN", "DFW", "ORD"]


def test_build_day_uses_minutes_from_local_midnight_at_source():
    payload = export.build_day(day_chains(), AIRPORTS, DAY, "DFW")
    assert payload["t0_utc"] == "2026-07-14T05:00:00+00:00"  # midnight CDT
    # Flight 1 is scheduled at 16:10 Dallas time.
    assert payload["flights"]["sched_dep"][0] == 16 * 60 + 10
    assert payload["flights"]["dep"][0] == 16 * 60 + 10 + 95


def test_build_day_links_point_at_positions_in_the_file():
    f = export.build_day(day_chains(), AIRPORTS, DAY, "DFW")["flights"]
    assert f["prev"] == [None, 0]  # flight 1's previous leg was yesterday
    assert f["chain_root"] == [0, 0]
    codes = export.build_day(day_chains(), AIRPORTS, DAY, "DFW")["airports"]["code"]
    assert [codes[i] for i in f["origin"]] == ["DFW", "DEN"]
    assert codes[f["chain_source"][1]] == "DFW"


def test_build_day_summary_counts_spread_from_source():
    summary = export.build_day(day_chains(), AIRPORTS, DAY, "DFW")["summary"]
    assert summary["flights"] == 2
    assert summary["spread_flights"] == 1
    assert summary["spread_airports"] == 1
    assert summary["spread_min"] > 0


def test_build_day_reports_delay_causes_at_source():
    causes = export.build_day(day_chains(), AIRPORTS, DAY, "DFW")["summary"]["source_causes"]
    assert set(causes) == {"airline", "weather", "air_traffic", "late_aircraft", "security"}
    # The DFW flight's 90 minutes were all reported as weather.
    assert causes["weather"] == 1.0


def test_replay_day_titles_read_naturally():
    from ripple_pipeline.replay_days import REPLAY_DAYS

    assert REPLAY_DAYS[0].title == "Dallas/Fort Worth, June 7, 2026"
