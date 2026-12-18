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
```

## Data

Built only from public data: the Bureau of Transportation Statistics on-time performance dataset, FAA airport status, and OurAirports.

## License

MIT
