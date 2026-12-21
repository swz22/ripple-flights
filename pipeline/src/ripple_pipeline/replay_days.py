"""The curated replay days shown on the website.

Days were picked from the storm rankings (`ripple-pipeline storms`, by total and by
size-adjusted spread) for variety: big hubs and smaller airports, weather-driven
days and days driven mostly by late planes.
"""

from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class ReplayDayConfig:
    day: date
    airport: str
    place: str
    kicker: str

    @property
    def title(self) -> str:
        return f"{self.place}, {self.day:%B} {self.day.day}, {self.day.year}"


REPLAY_DAYS = [
    ReplayDayConfig(
        date(2026, 6, 7),
        "DFW",
        "Dallas/Fort Worth",
        "The widest spread of 2026: delay from DFW reached 141 other airports.",
    ),
    ReplayDayConfig(
        date(2026, 6, 19),
        "DFW",
        "Dallas/Fort Worth",
        "The most delay passed on from one airport in 2026, with over a third of DFW "
        "departures cancelled.",
    ),
    ReplayDayConfig(
        date(2026, 3, 16),
        "ORD",
        "Chicago O'Hare",
        "A bad day everywhere: more than half of all US flights arrived late.",
    ),
    ReplayDayConfig(
        date(2026, 8, 1),
        "MDW",
        "Chicago Midway",
        "The most delay passed on per departure of any airport in 2026, mostly by "
        "late planes rather than weather.",
    ),
    ReplayDayConfig(
        date(2026, 5, 18),
        "STL",
        "St. Louis",
        "A mid-sized airport whose delays still reached 49 others.",
    ),
]
