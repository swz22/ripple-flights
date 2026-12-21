import csv
import io
import zipfile
from pathlib import Path

import pytest

from ripple_pipeline.bts import COLUMNS

# A few rows in the same shape as the real BTS file (numbers written like "109.00").
BASE_ROW = {
    "FlightDate": "2026-07-14",
    "Reporting_Airline": "AA",
    "Tail_Number": "N101AA",
    "Flight_Number_Reporting_Airline": "100",
    "Origin": "DFW",
    "Dest": "DEN",
    "CRSDepTime": "1610",
    "DepTime": "1745",
    "DepDelay": "95.00",
    "CRSArrTime": "1720",
    "ArrTime": "1850",
    "ArrDelay": "90.00",
    "Cancelled": "0.00",
    "CancellationCode": "",
    "Diverted": "0.00",
    "CRSElapsedTime": "130.00",
    "Distance": "641.00",
    "CarrierDelay": "0.00",
    "WeatherDelay": "90.00",
    "NASDelay": "0.00",
    "SecurityDelay": "0.00",
    "LateAircraftDelay": "0.00",
    "Year": "2026",  # extra column that should be dropped
}


def make_bts_zip(path: Path, rows: list[dict[str, str]]) -> Path:
    buffer = io.StringIO()
    fields = [*COLUMNS, "Year"]
    writer = csv.DictWriter(buffer, fieldnames=fields, quoting=csv.QUOTE_NONNUMERIC)
    writer.writeheader()
    for row in rows:
        writer.writerow({**BASE_ROW, **row})
    with zipfile.ZipFile(path, "w") as zf:
        zf.writestr("On_Time_2026_7.csv", buffer.getvalue())
        zf.writestr("readme.html", "<html></html>")
    return path


@pytest.fixture
def bts_zip(tmp_path: Path) -> Path:
    return make_bts_zip(
        tmp_path / "bts_2026_7.zip",
        [
            {},
            {
                "Tail_Number": "N202UA",
                "Reporting_Airline": "UA",
                "Origin": "ORD",
                "Dest": "DFW",
                "DepTime": "",
                "DepDelay": "",
                "ArrTime": "",
                "ArrDelay": "",
                "Cancelled": "1.00",
                "CancellationCode": "B",
                "WeatherDelay": "",
            },
        ],
    )
