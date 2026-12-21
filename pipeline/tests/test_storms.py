from datetime import date

import polars as pl

from ripple_pipeline import storms

DAY1, DAY2 = date(2026, 7, 14), date(2026, 7, 15)


def leg(fid, origin, carried, source, root, day=DAY1, **extra):
    return {
        "flight_id": fid,
        "flight_date": day,
        "origin": origin,
        "carried": carried,
        "chain_source_airport": source,
        "chain_root_id": root,
        "dep_delay": extra.get("dep_delay", carried),
        "arr_delay": extra.get("arr_delay", 0),
        "cancelled": extra.get("cancelled", False),
        "weather_delay": extra.get("weather", 0),
        "nas_delay": 0,
    }


CHAINS = pl.DataFrame(
    [
        # Day 1: a DFW storm spreads to DEN and ORD.
        leg(0, "DFW", 0, "DFW", 0, dep_delay=120, weather=100),
        leg(1, "DEN", 80, "DFW", 0),
        leg(2, "ORD", 50, "DFW", 0),
        leg(3, "DFW", 0, "DFW", 3, dep_delay=0, cancelled=True),
        # Day 1: a smaller ATL problem spreads to one airport.
        leg(4, "ATL", 0, "ATL", 4, dep_delay=40),
        leg(5, "MIA", 30, "ATL", 4),
        # Day 2: delay carried at the source airport itself doesn't count as spread.
        leg(6, "ORD", 0, "ORD", 6, day=DAY2, dep_delay=60),
        leg(7, "ORD", 45, "ORD", 6, day=DAY2),
        leg(8, "LGA", 20, "ORD", 6, day=DAY2),
    ]
)


def test_rank_days_picks_biggest_spread_per_day():
    ranked = storms.rank_days(CHAINS)
    assert ranked.get_column("flight_date").to_list() == [DAY1, DAY2]
    top = ranked.row(0, named=True)
    assert top["airport"] == "DFW"
    assert top["spread_min"] == 130
    assert top["airports_reached"] == 2
    assert top["flights_hit"] == 2


def test_rank_days_ignores_delay_carried_at_the_source():
    day2 = storms.rank_days(CHAINS).row(1, named=True)
    assert day2["airport"] == "ORD"
    assert day2["spread_min"] == 20
    assert day2["airports_reached"] == 1


def test_rank_days_reports_conditions_at_source():
    top = storms.rank_days(CHAINS).row(0, named=True)
    assert top["departures"] == 2
    assert top["late_share"] == 0.5
    assert top["cancel_share"] == 0.5
    assert top["weather_min"] == 100


def test_month_key_keeps_ids_apart():
    a = storms._with_month_key(CHAINS.head(1), "2026-07")
    b = storms._with_month_key(CHAINS.head(1), "2026-08")
    assert a.item(0, "flight_id") != b.item(0, "flight_id")
    assert a.item(0, "chain_root_id") == "2026-07/0"


def test_size_adjusted_ranking_uses_spread_per_departure(monkeypatch):
    monkeypatch.setattr(storms, "MIN_DEPARTURES_FOR_RATE", 1)
    ranked = storms.rank_days(CHAINS, by="size-adjusted")
    top = ranked.row(0, named=True)
    # Day 1: DFW spread 130 min over 2 departures (65 each) beats ATL's 30 over 1.
    assert top["airport"] == "DFW"
    assert top["spread_per_departure"] == 65


def test_size_adjusted_ranking_skips_tiny_airports(monkeypatch):
    monkeypatch.setattr(storms, "MIN_DEPARTURES_FOR_RATE", 2)
    airports = storms.rank_days(CHAINS, by="size-adjusted").get_column("airport").to_list()
    assert airports == ["DFW", "ORD"]


def test_rank_days_rejects_unknown_ordering():
    import pytest

    with pytest.raises(ValueError):
        storms.rank_days(CHAINS, by="loudest")
