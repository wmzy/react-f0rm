# Docs site

Docusaurus site for https://wmzy.github.io/react-f0rm/ — guides, API reference, examples and migration notes. A pnpm workspace member; install from the repo root.

## Build

```sh
npm run docs:build       # repo root: builds the static site into docs-site/build
cd docs-site && npx tsc  # typechecks the React pages (docusaurus build does not)
```

The build throws on broken internal links (`onBrokenLinks: 'throw'`).

## Deploy

No manual deploy: `.github/workflows/deploy-docs.yml` builds the site and pushes `docs-site/build` to the `gh-pages` branch.

## Structure

- `docs/` — the markdown content; the sidebar order lives in `sidebars.ts`.
- `src/pages/` — landing page (`index.tsx`) and feature cards.
- `static/` — favicon and logos.
