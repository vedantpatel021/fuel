# Fuel — macro tracker

A free, private calorie / macro / weight tracker that installs on a phone like an app (PWA).
No accounts, no servers, no cost: each person's data stays on their own device.

## Install on iPhone

1. Open the app link in **Safari**.
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Launch **Fuel** from the Home Screen. It runs full screen and works offline.

Set it up from the Home Screen icon rather than the Safari tab — on iPhone the two keep separate data.

## What it does

- Diary with four (renameable) meals, calorie ring, protein / carb / fat targets, water
- Barcode scanner (camera) and packaged-food search via [Open Food Facts](https://world.openfoodfacts.org)
- ~200 everyday generic foods built in, searchable offline
- Custom foods, favorites, recents, saved meals, quick add, copy a meal from yesterday
- Target calculator (Mifflin-St Jeor) with editable goals
- Weight log with smoothed trend line and goal
- Progress: calorie history, averages, streak, macro split
- Backup / restore to a file, CSV export, light and dark themes, lb/kg

## Develop

```
npm install        # only needed for the dev tools
npm run serve      # http://localhost:5173
node tools/test.mjs   # end-to-end walkthrough, screenshots in tools/shots/
```

There is no build step: the site is plain HTML/CSS/ES modules. `vendor/` holds Preact + htm and the
ZXing barcode decoder (WASM) so nothing loads from a CDN.

## Release an update

1. Change the code.
2. **Bump `VERSION` in `sw.js`** (and add any new files to its `ASSETS` list). Phones keep the old
   version cached until this changes.
3. Commit and push to `main`. GitHub Pages redeploys in about a minute; phones update the next time the app is opened online.

## Data

Stored in IndexedDB on each device. Nothing syncs between phones. Use **More → Back up to a file** before
switching phones; deleting the Home Screen icon deletes that phone's data.
