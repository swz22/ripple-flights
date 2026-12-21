from datetime import UTC, date, datetime

import polars as pl
import pytest

from ripple_pipeline import chains

AIRPORTS = pl.DataFrame(
    {
        "code": ["DFW", "DEN", "ORD"],
        "tz": ["America/Chicago", "America/Denver", "America/Chicago"],
    }
)


@pytest.fixture(autouse=True)
def min_turn_30(monkeypatch: pytest.MonkeyPatch):
    """Pin the turnaround assumption so the expected numbers below stay readable."""
    monkeypatch.setattr(chains, "MIN_TURN_MIN", 30)


def flight(**overrides) -> dict:
    base = {
        "flight_date": date(2026, 7, 14),
        "airline": "AA",
        "tail_number": "N101AA",
        "flight_number": "1",
        "origin": "DFW",
        "dest": "DEN",
        "sched_dep_hhmm": 1610,
        "dep_delay": 0,
        "sched_elapsed_min": 130,
        "arr_delay": 0,
        "cancelled": False,
        "diverted": False,
    }
    return {**base, **overrides}


def run(*rows: dict) -> pl.DataFrame:
    return chains.build_chains(chains.add_utc_times(pl.DataFrame(list(rows)), AIRPORTS))


def test_local_times_become_utc():
    out = chains.add_utc_times(pl.DataFrame([flight(dep_delay=95, arr_delay=90)]), AIRPORTS)
    row = out.row(0, named=True)
    # 16:10 in Dallas in July (CDT, UTC-5) is 21:10 UTC.
    assert row["sched_dep_utc"] == datetime(2026, 7, 14, 21, 10, tzinfo=UTC)
    assert row["sched_arr_utc"] == datetime(2026, 7, 14, 23, 20, tzinfo=UTC)
    assert row["dep_utc"] == datetime(2026, 7, 14, 22, 45, tzinfo=UTC)
    assert row["arr_utc"] == datetime(2026, 7, 15, 0, 50, tzinfo=UTC)


def test_three_leg_chain_splits_delay():
    # DFW -> DEN arrives 90 late. DEN leg scheduled 50 min after arrival (20 min spare
    # beyond the 30-min minimum), leaves 75 late. DEN -> ORD arrives 70 late; next leg
    # has 40 min ground time (10 spare), leaves 60 late.
    out = run(
        flight(flight_number="1", dep_delay=95, arr_delay=90),
        flight(
            flight_number="2",
            origin="DEN",
            dest="ORD",
            sched_dep_hhmm=1810,
            sched_elapsed_min=150,
            dep_delay=75,
            arr_delay=70,
        ),
        flight(
            flight_number="3",
            origin="ORD",
            dest="DFW",
            sched_dep_hhmm=2220,
            sched_elapsed_min=150,
            dep_delay=60,
            arr_delay=55,
        ),
    )
    first, second, third = out.sort("flight_id").iter_rows(named=True)

    assert first["prev_flight_id"] is None
    assert first["carried"] == 0
    assert first["new_delay"] == 95

    # Sched arrival DEN 23:20 UTC, sched departure 00:10 UTC -> 50 min ground time.
    assert second["prev_flight_id"] == first["flight_id"]
    assert second["sched_turn_min"] == 50
    assert second["inbound_delay"] == 90
    assert second["absorbed"] == 20
    assert second["carried"] == 70
    assert second["new_delay"] == 5

    # Sched arrival ORD 02:40 UTC, sched departure 03:20 UTC -> 40 min ground time.
    assert third["sched_turn_min"] == 40
    assert third["absorbed"] == 10
    assert third["carried"] == 60
    assert third["new_delay"] == 0

    # All three belong to one chain that started at DFW.
    assert {r["chain_root_id"] for r in (first, second, third)} == {first["flight_id"]}
    assert [r["chain_position"] for r in (first, second, third)] == [0, 1, 2]
    assert third["chain_source_airport"] == "DFW"


def test_on_time_plane_starts_a_new_chain():
    out = run(
        flight(flight_number="1", dep_delay=0, arr_delay=-5),
        flight(
            flight_number="2",
            origin="DEN",
            dest="ORD",
            sched_dep_hhmm=1810,
            sched_elapsed_min=150,
            dep_delay=40,
            arr_delay=35,
        ),
    )
    first, second = out.sort("flight_id").iter_rows(named=True)
    assert second["inbound_delay"] == 0
    assert second["carried"] == 0
    assert second["new_delay"] == 40
    assert second["chain_root_id"] == second["flight_id"]
    assert second["chain_source_airport"] == "DEN"


def test_delay_gained_in_the_air_is_charged_to_destination():
    # Leaves on time but arrives 80 late (e.g. holding near DEN): source is DEN.
    out = run(
        flight(flight_number="1", dep_delay=0, arr_delay=80),
        flight(
            flight_number="2",
            origin="DEN",
            dest="ORD",
            sched_dep_hhmm=1810,
            sched_elapsed_min=150,
            dep_delay=50,
            arr_delay=45,
        ),
    )
    second = out.sort("flight_id").row(1, named=True)
    assert second["carried"] == 50
    assert second["chain_source_airport"] == "DEN"


def test_no_link_when_plane_is_somewhere_else():
    out = run(
        flight(flight_number="1", dep_delay=90, arr_delay=90),
        flight(
            flight_number="2",
            origin="ORD",
            dest="DFW",
            sched_dep_hhmm=2200,
            dep_delay=30,
            arr_delay=30,
        ),
    )
    second = out.sort("flight_id").row(1, named=True)
    assert second["prev_flight_id"] is None
    assert second["carried"] == 0


@pytest.mark.parametrize("field", ["cancelled", "diverted"])
def test_cancelled_or_diverted_flights_are_not_linked(field: str):
    out = run(
        flight(flight_number="1", dep_delay=90, arr_delay=90, **{field: True}),
        flight(
            flight_number="2",
            origin="DEN",
            dest="ORD",
            sched_dep_hhmm=1810,
            sched_elapsed_min=150,
            dep_delay=40,
            arr_delay=35,
        ),
    )
    first, second = out.sort("flight_id").iter_rows(named=True)
    assert first["carried"] is None  # not part of any chain
    assert second["prev_flight_id"] is None


def test_flights_without_tail_number_are_kept_unlinked():
    out = run(flight(tail_number=None, dep_delay=20, arr_delay=20))
    assert out.height == 1
    assert out.row(0, named=True)["chain_root_id"] is None


def test_missing_time_zone_is_an_error():
    with pytest.raises(ValueError, match="no time zone"):
        chains.add_utc_times(pl.DataFrame([flight(origin="XYZ")]), AIRPORTS)


def test_utc_conversion_keeps_row_order():
    rows = [
        flight(flight_number="1"),
        flight(flight_number="2", origin="DEN"),
        flight(flight_number="3"),
    ]
    out = chains.add_utc_times(pl.DataFrame(rows), AIRPORTS)
    assert out.get_column("flight_number").to_list() == ["1", "2", "3"]
