from datetime import date

import polars as pl
import pytest

from ripple_pipeline import analytics


def flights(*rows: dict) -> pl.DataFrame:
    base = {
        "flight_date": date(2026, 7, 13),  # a Monday
        "airline": "AA",
        "origin": "DFW",
        "dest": "DEN",
        "sched_dep_hhmm": 900,
        "dep_delay": 0,
        "arr_delay": 0,
        "cancelled": False,
        "diverted": False,
        "carrier_delay": None,
        "weather_delay": None,
        "nas_delay": None,
        "late_aircraft_delay": None,
        "security_delay": None,
        "carried": 0,
        "chain_source_airport": "DFW",
    }
    return pl.DataFrame([{**base, **r} for r in rows])


def test_departure_stats_count_cancellations_separately():
    df = flights({"dep_delay": 30}, {"dep_delay": 0}, {"dep_delay": None, "cancelled": True})
    stats = analytics.departure_stats(df)
    assert stats["departures"] == 3
    assert stats["late_share"] == 0.5  # of the two that flew
    assert stats["cancel_share"] == pytest.approx(0.3333, abs=1e-4)
    assert stats["avg_late_delay_min"] == 30


def test_heatmap_hides_cells_with_too_few_flights():
    df = flights(*([{"dep_delay": 20}] * 3), {"sched_dep_hhmm": 1700})
    cells = analytics.heatmap(df, min_flights=2)
    assert cells == [{"weekday": 0, "hour": 9, "flights": 3, "late_share": 1.0}]


def test_causes_by_month_are_shares_of_late_flights():
    df = flights(
        {"arr_delay": 60, "weather_delay": 45, "late_aircraft_delay": 15},
        {"arr_delay": 5, "carrier_delay": 5},  # under 15 min: not counted
    )
    (month,) = analytics.causes_by_month(df)
    assert month["month"] == "2026-07"
    assert month["weather"] == 0.75
    assert month["late_aircraft"] == 0.25
    assert month["airline"] == 0


def test_routes_only_rank_well_flown_routes_as_least_reliable(monkeypatch):
    monkeypatch.setattr(analytics, "MIN_ROUTE_FLIGHTS", 2)
    df = flights(
        {"dest": "DEN", "dep_delay": 30},
        {"dest": "DEN", "dep_delay": 0},
        {"dest": "ORD", "dep_delay": 90},  # one flight: too few to judge
    )
    out = analytics.routes(df)
    assert [r["dest"] for r in out["busiest"]] == ["DEN", "ORD"]
    assert [r["dest"] for r in out["least_reliable"]] == ["DEN"]


def test_spread_from_counts_only_delay_carried_to_other_airports():
    df = flights(
        {"origin": "DFW", "carried": 40},  # carried at the source itself
        {"origin": "DEN", "carried": 30},
        {"origin": "ORD", "carried": 20, "chain_source_airport": "ATL"},
    )
    out = analytics.spread_from(df, "DFW")
    assert out == {"minutes": 30, "top_receivers": [{"airport": "DEN", "minutes": 30}]}


def test_airlines_use_names_and_keep_unknown_codes():
    df = flights({"airline": "WN"}, {"airline": "ZZ", "arr_delay": 40})
    rows = {r["airline"]: r for r in analytics.airlines(df, df)}
    assert rows["WN"]["name"] == "Southwest"
    assert rows["ZZ"]["name"] == "ZZ"
    assert rows["ZZ"]["on_time_share"] == 0


def test_causes_overall_add_up_to_one():
    df = flights(
        {"arr_delay": 60, "weather_delay": 30, "carrier_delay": 30},
        {"arr_delay": 40, "late_aircraft_delay": 40},
    )
    shares = analytics.causes(df)
    assert shares["weather"] == 0.3
    assert shares["late_aircraft"] == 0.4
    assert sum(shares.values()) == pytest.approx(1)
