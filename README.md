# Plane of Inertia

Interactive 3D Earth that morphs between a flat azimuthal-equidistant disk and a globe, with sky, geography and history layers, a flight simulator (GTAiroplane 6) and a 13-track racing game.

```
npm install
npm run dev          # development
npm run build        # typecheck + production build into dist/
npm run preview -- --port 4180
node --test tests/unit/*.test.ts
node tests/e2e/run.mjs http://localhost:4180 [--size=mobile|desktop] [--only=race,flight]
```

The browser suite needs Playwright with Chromium. Sources: `src/types/earth.ts` is the contract between engine and UI; `src/engine/projection.ts` holds the disk/globe math; `CLAUDE.md` lists the working rules.

## What is real, modelled or fictional
- Real: Natural Earth borders, elevation and seabed relief, sun/moon/planet positions (computed), eclipse dates, places.
- Live when online: Open-Meteo weather, USGS earthquakes, close-up terrain tiles.
- Modelled or schematic, and labelled so: ISS position (orbit model, not tracking), aircraft positions, yacht, cable and current paths, clouds, aurora, magnetic field presets, historical map reconstructions.
- Fictional: names, positions and stories of the 32 "Kobayashi" outer lands.
- The disk is a map projection. Eye view uses observed sky geometry, including the 24-hour Antarctic summer sun.

## Credits
NASA Blue Marble and Black Marble (via `three-globe`), AWS Terrain Tiles (Mapzen/Tilezen; ETOPO1, SRTM, GMTED2010 and others), Natural Earth (`world-atlas`), moon and cloud textures from the three.js examples, star data from d3-celestial (BSD-3-Clause), Open-Meteo (CC BY 4.0), USGS.
`scripts/build_assets.py` rebuilds the relief and imagery; `public/data/sky.json` and `public/textures/timezones.png` were prepared by hand and have no build script yet.
