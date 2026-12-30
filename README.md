# Ripple

**See how one airport's bad day ripples across the country.** Ripple follows every US airliner through its day, plane by plane, to show where flight delays start and how far they travel.

**Live site: [ripple-flights.vercel.app](https://ripple-flights.vercel.app)**

![Replay of June 7, 2026: delay from Dallas/Fort Worth spreading to 141 airports](docs/replay.jpg)

## What you can do

| Page | What it shows |
|---|---|
| [**Replays**](https://ripple-flights.vercel.app/replay/2026-06-07) | Five days when one airport's delays spread across the country, played back over 24 hours. Click any plane or trail to follow its delay from flight to flight. |
| [**Live**](https://ripple-flights.vercel.app/live) | Every airliner over the US right now, with FAA ground stops and delay programs, and how today compares with a normal day at that airport. |
| [**Airports**](https://ripple-flights.vercel.app/airports) | The 50 busiest airports: how often departures leave late, the best hours to fly, what causes the delay, and where it goes next. |
| [**Explore**](https://ripple-flights.vercel.app/explore) | All 5.9 million flights from January to October 2026: every day, the monthly trends and the airlines. |
| [**About**](https://ripple-flights.vercel.app/about) | How the delay tracing works, how it was checked, and the trade-offs behind the app. |

![An airport page: delay by hour and weekday, causes, and routes](docs/airport.jpg)

## How it works

**1. Trace each plane through its day.** Every flight record from the Bureau of Transportation Statistics includes the plane's tail number. Ripple puts each plane's flights in order, and when a plane lands late and takes off again, splits the delay three ways:

- **Absorbed:** soaked up by spare time on the ground
- **Carried:** passed on to the plane's next flight
- **New:** delay that started at that airport

A run of flights that keep carrying delay forward is a **delay chain**. Following chains out of one airport shows how its bad day spread.

**2. Check it against the airlines.** The split depends on one assumption: the minimum time a plane needs on the ground. Airlines separately report how much of each late flight was caused by a late incoming plane, which gives an independent check. With a 50-minute minimum turnaround, Ripple agrees with the airlines **83% of the time** across ten months of flights.

**3. Ship the results as files.** Past days never change, so the pipeline computes each replay once and writes it as a compact file (about 450 KB compressed per day) that the website loads directly. The live page is the only part that needs a server: one shared route fetches aircraft positions and FAA status for every visitor, well inside the data providers' rate limits.

More detail, including the calibration table and known limits, is on the [About page](https://ripple-flights.vercel.app/about).

## Built with

| Part | Tools |
|---|---|
| Website | Next.js 16, React 19, TypeScript, Tailwind CSS 4 |
| Maps | deck.gl on WebGL, with a US map drawn from public state shapes (no map service or API keys) |
| Charts | ECharts, each with a "Show as table" view |
| Data pipeline | Python 3.13, Polars, uv |
| Quality | Vitest, pytest, Biome, Ruff, GitHub Actions on every push |
| Hosting | Vercel (free tier) |

Everything runs on free tiers and public data.

## Repo layout

```
apps/web    The website (Next.js), including the live data routes
apps/api    A FastAPI service: a placeholder with a health check, not deployed
pipeline    The Python data pipeline: download, clean, trace chains, export
docs        Screenshots for this README
```

## Run it locally

**Website** (Node.js 24, the version CI uses):

```
cd apps/web
npm install
npm run dev        # http://127.0.0.1:3100
```

The replay days and summaries the site needs are committed, so it runs without the pipeline.

**Data pipeline** (needs [uv](https://docs.astral.sh/uv/)):

```
cd pipeline
uv run ripple-pipeline flights 2026-07         # download and clean one month of BTS data
uv run ripple-pipeline airports                # airport locations and time zones
uv run ripple-pipeline chains 2026-07          # trace delay passed between flights on the same plane
uv run ripple-pipeline storms --top 10         # rank days by how far one airport's delay spread
uv run ripple-pipeline storms --by size-adjusted   # the same, per departure, so smaller airports show up
uv run ripple-pipeline export 2026-06-07 DFW   # write one replay day for the website
uv run ripple-pipeline export-all              # write every curated day (see replay_days.py) and the index
uv run ripple-pipeline analytics               # airport and Explore summaries for the website
```

Working files go to `data/` (not committed). Exported replay days go to `apps/web/public/replay/`.

**Checks:**

```
cd apps/web && npm run lint && npm run typecheck && npm test
cd pipeline && uv run ruff check . && uv run pytest
```

## Data and credits

Built only from public data:

- [Bureau of Transportation Statistics](https://www.transtats.bts.gov/) on-time performance data, January to October 2026
- [OurAirports](https://ourairports.com/) for airport locations
- [adsb.fi](https://adsb.fi/) for live aircraft positions, used under its free terms for personal, non-commercial projects
- [FAA National Airspace System Status](https://nasstatus.faa.gov/) for live airport delays

## License

[MIT](LICENSE)
