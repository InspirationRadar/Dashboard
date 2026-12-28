# Global Betting Innovation Dashboard

A first dashboard iteration for tracking comparative innovation themes across betting, contests, community, and bonuses.

## Public dashboard

The site is published with GitHub Pages at <https://inspirationradar.github.io/Dashboard/>. Pushes to `main` build and deploy the app through `.github/workflows/deploy-pages.yml`.

## Run locally

Requires Node.js 18 or newer.

```sh
npm install
npm run dev
```

Create a production build with `npm run build`.

## Data status

The current UI uses fictional, illustrative demo records only. It does not connect to live market sources, and the sample scores and operator profiles are not verified findings. Sample records live in `src/data.js` so they can later be replaced by an approved data integration.