# Ripple

See how US flight delays start, spread and ripple across the country.

> Work in progress.

## What it does

- **Storm Day Replay:** watch delays spread airport to airport on a bad weather day, traced plane by plane through tail numbers.
- **Airport insights:** on-time rates, the best and worst times to fly, and what causes delays.
- **Live view:** current air traffic and FAA delay status.
- **Delay risk:** the chance of a delay for an airline, route and time, with the model's reasons.
- **Ask the data:** plain-English questions answered with real queries you can inspect.

## Repo layout

```
apps/web    Next.js frontend
apps/api    FastAPI backend
pipeline    Python data pipeline (download, clean and prepare flight data)
```

## Running the data pipeline

```
cd pipeline
uv run ripple-pipeline flights 2026-07    # download and clean one month of BTS data
uv run ripple-pipeline airports            # airport locations and time zones
uv run ripple-pipeline chains 2026-07     # trace delays passed between flights on the same plane
uv run ripple-pipeline storms --top 10     # rank days by how far one airport's delays spread
uv run ripple-pipeline storms --by size-adjusted  # same, per departure, so smaller airports show up
uv run ripple-pipeline export 2026-06-07 DFW  # write a replay day for the website
uv run ripple-pipeline export-all         # write every curated day (see replay_days.py) and the index
uv run ripple-pipeline analytics          # airport and Explore summaries for the website
```

Working files land in `data/` (not committed). Exported replay days go to `apps/web/public/replay/` and are committed, so the site needs no backend for them.

## Data

Built only from public data: the Bureau of Transportation Statistics on-time performance dataset, FAA airport status, and OurAirports.

## License

MIT
