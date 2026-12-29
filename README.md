# Scorekeeper

A score-keeping app for card and table games, for iPhone and Android.
Everything is stored on your own device: there is no account, no sign-in and no cloud.

## Use it

### In your browser (iPhone and Android)

Open **https://parkermkennedy.github.io/Scoring-App/** on your phone.

To put it on your home screen so it opens full-screen like an app:

- **iPhone (Safari):** tap the Share button, then **Add to Home Screen**.
- **Android (Chrome):** tap the ⋮ menu, then **Add to Home screen** or **Install app**.

After the first visit the web app also opens without internet. On an iPhone, open it once from the home-screen icon while you are online. When a new version is ready the app offers a **Refresh** button.

Your scores are saved in the browser on that phone. The browser can clear them, so save a backup file from **Settings** now and then.

### As an Android app

Download the latest `.apk` from the [Releases page](https://github.com/parkermkennedy/Scoring-App/releases) on your Android phone and open it to install.
Android will ask you to allow installs from your browser, and may warn that the developer is unknown; that is expected for apps installed outside the Play Store.

The web app and the Android app keep **separate data**. To move your players and games between them, use **Settings → Save a backup file** on one and **Restore from a backup file** on the other.

## What it does

- **Rule-aware scoring** for Wizard, Hearts, Cribbage, Gin Rummy, Spades and Euchre (Spades and Euchre in partnerships).
- **Round-by-round scoring** for Five Crowns, Flip 7, Triominoes and Mexican Train.
- **Your own game templates**, and editable **house rules** for every preloaded game.
- **Players and stats:** win rate, streaks, a breakdown by game and head-to-head records.
- **Several games in progress** per title, a history of finished games, undo, and a dealer marker that moves each round.
- **Table tools:** calculator, dice, card draw and a random number picker.
- **Settings:** light or dark theme, keep the screen awake, vibration, animations, backup and restore, and resets.

## Develop

Built with [Expo](https://expo.dev) (React Native) and TypeScript. You need Node.js 20 or newer.

```sh
npm install
npx expo start        # scan the QR code with Expo Go, or press w for the browser
```

If your phone can't reach your computer on the local network, use `npx expo start --tunnel ngrok --go`.

| Command | What it does |
| --- | --- |
| `npm test` | Runs the scoring, stats, calculator and backup tests |
| `npm run typecheck` | Type-checks the project |
| `npx expo lint` | Lints the project |
| `npm run build:web` | Builds the web app into `dist/`, with offline support |
| `npm run build:apk` | Builds the Android `.apk` with EAS (needs a free Expo account) |
| `npm run icons` | Regenerates the app icons |

### Publishing

- **Web app:** every push to `main` runs the tests, builds the site and publishes it to GitHub Pages (see `.github/workflows/pages.yml`). The site is served from `/Scoring-App`; if the repository is renamed, update `experiments.baseUrl` in `app.json` and the paths in `public/manifest.json` and `public/index.html`.
- **Offline support:** `scripts/build-sw.mjs` lists the files the web app keeps on the device and writes `dist/sw.js`. If the app starts using another icon set or font style, add it there. To turn offline support off, keep publishing a `sw.js` that calls `skipWaiting()` on install and, on activate, deletes its caches and unregisters itself; just removing the file leaves people on their saved copy.
- **Android app:** run `npm run build:apk`, download the `.apk` from the link EAS prints, and attach it to a new GitHub Release.
