import polars as pl

from ripple_pipeline import airports

COLUMNS = [
    "ident",
    "type",
    "name",
    "latitude_deg",
    "longitude_deg",
    "iso_country",
    "iso_region",
    "municipality",
    "scheduled_service",
    "iata_code",
]


def raw(*rows: tuple) -> pl.DataFrame:
    return pl.DataFrame([dict(zip(COLUMNS, row, strict=True)) for row in rows])


DFW = (
    "KDFW",
    "large_airport",
    "Dallas Fort Worth International",
    "32.8968",
    "-97.0380",
    "US",
    "US-TX",
    "Dallas-Fort Worth",
    "yes",
    "DFW",
)


def test_clean_keeps_us_airports_with_codes():
    table = airports.clean(
        raw(
            DFW,
            (
                "CYYZ",
                "large_airport",
                "Toronto Pearson",
                "43.67",
                "-79.63",
                "CA",
                "CA-ON",
                "Toronto",
                "yes",
                "YYZ",
            ),
            (
                "00A",
                "heliport",
                "Some Heliport",
                "40.07",
                "-74.93",
                "US",
                "US-PA",
                "Bensalem",
                "no",
                None,
            ),
        )
    )
    assert table.get_column("code").to_list() == ["DFW"]
    row = table.row(0, named=True)
    assert row["region"] == "TX"
    assert row["size"] == "large"
    assert row["tz"] == "America/Chicago"


def test_clean_prefers_airport_with_scheduled_service_when_codes_clash():
    table = airports.clean(
        raw(
            (
                "KOLD",
                "small_airport",
                "Old Closed Field",
                "10.0",
                "-90.0",
                "US",
                "US-TX",
                "X",
                "no",
                "DFW",
            ),
            DFW,
        )
    )
    assert table.height == 1
    assert table.row(0, named=True)["name"] == "Dallas Fort Worth International"


def test_clean_maps_renamed_codes_back_to_bts_codes():
    table = airports.clean(
        raw(
            (
                "KPBI",
                "large_airport",
                "Palm Beach",
                "26.68",
                "-80.09",
                "US",
                "US-FL",
                "West Palm Beach",
                "yes",
                "DJT",
            ),
        )
    )
    assert "PBI" in table.get_column("code").to_list()


def test_clean_uses_territory_code_as_region():
    table = airports.clean(
        raw(
            (
                "TJSJ",
                "large_airport",
                "San Juan",
                "18.44",
                "-66.00",
                "PR",
                "PR-U-A",
                "San Juan",
                "yes",
                "SJU",
            ),
        )
    )
    assert table.row(0, named=True)["region"] == "PR"
    assert table.row(0, named=True)["tz"] == "America/Puerto_Rico"


def test_check_coverage_lists_unknown_codes():
    table = airports.clean(raw(DFW))
    flights = pl.DataFrame({"origin": ["DFW", "XYZ"], "dest": ["ABC", "DFW"]})
    assert airports.check_coverage(table, flights) == ["ABC", "XYZ"]
