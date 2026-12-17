# Currency Rates Dashboard

A responsive currency rates dashboard with live exchange rates, trend charts and a saved watchlist.

**Live demo:** [LIVE_URL_HERE](LIVE_URL_HERE)

![Currency Rates Dashboard screenshot](docs/screenshot.png)

## Features

- **Currency converter** with an accessible searchable currency list (`USD`, `EUR`, `GBP`, `JPY`, and world currencies from Frankfurter)
- **Trend chart** with `7D`, `30D`, `90D`, and `1Y` ranges, summary stats (latest, change, high, low, average), and mouse, touch, and keyboard inspection
- **Rate cards** for `USD to EUR`, `GBP to USD`, `USD to JPY`, and `USD to CHF` with 30-day sparklines and change indicators
- **Watchlist & Popular pairs** table stored in the browser (`localStorage`) with sorting and mobile stacked cards
- **Shareable links** syncing the selected pair, amount, and chart range in URL query parameters with a **Copy link** button
- **Resilient states** with fixed-height loading skeletons, retryable error states, and friendly handling for pairs with no rate data
- **Keyboard accessible** controls, ARIA combobox/tablist patterns, visible focus rings, and `prefers-reduced-motion` support

## Tech stack

- React 19
- TypeScript
- Tailwind CSS
- Vite
- Plain SVG charts (no chart library)

## Getting started

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Data

Rates from the [Frankfurter API](https://frankfurter.dev). Mid-market reference rates updated daily. Not a bank's buy or sell rate.

## Credits

Design based on '[Crypto Portfolio Dashboards](https://www.figma.com/community/file/1436420496189660959/crypto-portfolio-dashboards)' by Quang Kiet, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Rebuilt in React, TypeScript and Tailwind with changed content and live exchange-rate data.
