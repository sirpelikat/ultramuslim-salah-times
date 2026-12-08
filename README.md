# UltraMuslim — Salah Times & Qibla Companion

A mobile-first web application for daily prayer times, live countdowns, Qibla direction, and gentle Salah reminders.

## Project Structure

```
├── index.html
├── package.json
├── vite.config.js
└── src/
    ├── main.js                 # Bootstrap, clock loop, event wiring
    ├── data/constants.js       # City presets, calculation methods, prayer metadata
    ├── state/store.js          # Centralized application state
    ├── services/
    │   ├── prayerApi.js        # Aladhan API client + offline fallback
    │   └── locationApi.js      # Nominatim city search & GPS reverse geocoding
    ├── utils/
    │   ├── audio.js            # Singleton Web Audio API chime
    │   ├── offlinePrayer.js    # Astronomical prayer time calculator
    │   ├── storage.js          # Safe localStorage wrapper
    │   └── time.js             # Formatting, countdowns, next-prayer calculation
    ├── ui/
    │   ├── elements.js         # Cached DOM references
    │   ├── locationModal.js    # Spring modal & 1:1 draggable mobile sheet
    │   ├── motion.js           # Spring helpers, momentum projection, rubber-banding
    │   ├── prayersView.js      # Prayer cards, tracker, staggered entrance
    │   ├── qiblaView.js        # Qibla bearing & spring compass needle
    │   ├── theme.js            # Theme, mute, notification badge, mobile tab indicator
    │   └── toast.js            # Interruptible swipe-to-dismiss alert toast
    └── styles/main.css         # Tailwind v4, translucent materials, optical type, a11y
```

## Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run preview
```
