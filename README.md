# Grid Golf Editor Site

Public web editor and published web builds for PuzzleGolf. This repository intentionally excludes the Unity project and its Git history.

## Contents

- `tools/level-editor-web/`: browser editor and optional Cloudflare Worker source.
- `level-authoring/schemas/level.schema.json`: shared level format schema required to build the editor.
- `game-build/`: published WebGL output only; no Unity source files.
- `web-build/index.html`: public home page.

## Deploy

GitHub Actions builds the editor and publishes the home page, editor, and WebGL game to GitHub Pages. Set these repository Actions variables before enabling deployment:

- `VITE_LEVEL_SUBMISSION_URL`: public Cloudflare Worker `/submit` URL.
- `VITE_TURNSTILE_SITE_KEY`: public Turnstile site key.

The Pages workflow skips the build and deploy while either variable is missing, so an unconfigured push cannot replace the live site with a broken editor.

These values are embedded in the browser build and are not secrets. Keep Cloudflare Worker secrets in Cloudflare's secret store.

The `grid-golf-levels` repository remains the level catalog and submission review destination.
