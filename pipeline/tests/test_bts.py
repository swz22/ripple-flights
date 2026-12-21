from pathlib import Path

import polars as pl
import pytest

from ripple_pipeline import bts
from tests.conftest import make_bts_zip


def test_source_url_has_no_leading_zero_on_month():
    assert bts.source_url(2026, 7).endswith("_2026_7.zip")


def test_source_url_rejects_bad_month():
    with pytest.raises(ValueError):
        bts.source_url(2026, 13)


def test_read_zip_keeps_and_renames_columns(bts_zip: Path):
    df = bts.read_zip(bts_zip)
    assert df.columns == [name for name, _ in bts.COLUMNS.values()]
    assert "Year" not in df.columns
    first = df.row(0, named=True)
    assert first["origin"] == "DFW"
    assert first["dep_delay"] == 95
    assert first["weather_delay"] == 90
    assert first["cancelled"] is False
    assert df.schema["flight_date"] == pl.Date


def test_read_zip_turns_blanks_into_nulls(bts_zip: Path):
    cancelled = bts.read_zip(bts_zip).row(1, named=True)
    assert cancelled["cancelled"] is True
    assert cancelled["cancellation_code"] == "B"
    assert cancelled["dep_hhmm"] is None
    assert cancelled["arr_delay"] is None


def test_read_zip_reports_missing_columns(tmp_path: Path):
    import zipfile

    path = tmp_path / "broken.zip"
    with zipfile.ZipFile(path, "w") as zf:
        zf.writestr("data.csv", "FlightDate,Origin\n2026-07-14,DFW\n")
    with pytest.raises(bts.DataCheckError, match="missing columns"):
        bts.read_zip(path)


def test_check_passes_on_good_data(bts_zip: Path):
    bts.check(bts.read_zip(bts_zip), 2026, 7, min_rows=1)


def test_check_flags_problems(tmp_path: Path):
    path = make_bts_zip(
        tmp_path / "bad.zip",
        [
            {"FlightDate": "2026-08-01"},  # wrong month
            {"Origin": "dfw"},  # malformed code
            {"CRSDepTime": "1275"},  # impossible time
            {"ArrDelay": ""},  # flown but no arrival delay
        ],
    )
    with pytest.raises(bts.DataCheckError) as err:
        bts.check(bts.read_zip(path), 2026, 7, min_rows=10)
    message = str(err.value)
    for expected in (
        "only 4 rows",
        "outside 2026-07",
        "malformed airport codes",
        "impossible sched_dep_hhmm",
        "no arrival delay",
    ):
        assert expected in message


def test_download_skips_existing_file(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    existing = tmp_path / "bts_2026_7.zip"
    existing.write_bytes(b"already here")

    def fail(*_args, **_kwargs):
        raise AssertionError("should not hit the network")

    monkeypatch.setattr(bts.urllib.request, "urlopen", fail)
    assert bts.download(2026, 7, dest_dir=tmp_path) == existing
