# Keel

A meal planner and daily habit log that runs in the browser. Pescatarian and dairy-free, with no eggs.

- **Today:** calories and protein left, meals to tick off, daily habits, weigh-in
- **Week:** smoothie breakfasts on weekdays, kid-friendly family breakfasts on weekends, packed lunches cooked in batches, dinners on cook nights
- **Meals:** recipes with ingredients scaled for the table
- **Shop:** a grocery list built from the week's plan
- **Trends:** weight average, habit streaks, eating against target

Cook-night dinners are also gluten-free, soy-free and honey-free, with no fruit or added sugar.

## Put it on an iPhone Home Screen

1. Open the site in Safari.
2. Tap Share, then **Add to Home Screen**.
3. Open Keel from the new icon and set your numbers under Setup.

The Home Screen app keeps its own log, separate from Safari, so do your logging there.

## Where the log lives

Everything is saved on the device, in the browser's storage. Nothing is sent anywhere. Clearing website data or deleting the Home Screen icon erases it, so use **Setup > Your data > Save a backup** now and then. The same backup file restores the log in another copy of Keel.

## Changing it

The page is built from the parts in `src/`:

| File | What it holds |
| --- | --- |
| `01-head.html` | Colors, type and all the styling |
| `02-body.html` | The page frame: header and tabs |
| `03-data.js` | Ingredients and recipes |
| `04-core.js` | Targets, the week planner, the grocery maths |
| `05-store.js` | Saving, backup and restore |
| `06-ui.js` | Screens and buttons |
| `site-head.html` | Home Screen icon, full-screen and offline setup |

After an edit, run `sh build.sh` to rebuild `index.html`. When the list of files in `sw.js` changes, bump its `CACHE` name.

Nutrition figures are approximations. General guidance, not medical advice.
