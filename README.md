# Night sky of 1954

A small, stripped-down Stellarium-style planetarium for a clear, moonless night over southern Ontario around 1954.
Click a spot on the map of modelled 1950s sky brightness (or switch to 2025 for comparison), and the all-sky dome is drawn for that spot using a
JavaScript port of Stellarium's sky maths.

Open `index.html` through a web server (GitHub Pages works as-is). Opening the file directly from disk will not
load the data files, because browsers block `fetch()` on `file://` pages.

See `METHODOLOGY.md` for how the sky-brightness map was built.

## Files

| File | What it is |
|---|---|
| `index.html` | The page: map, controls and sky drawing |
| `METHODOLOGY.md` | How the map and the sky view were made |
| `stellarium-port.js` | JavaScript port of parts of Stellarium (tone reproducer, sky drawer, Schaefer sky brightness, Milky Way brightness) |
| `sky1955.png` | Modelled sky brightness grid (R = median, G = bright end, B = dark end), 0.005° cells; value v → mag = 22.05 − (v−1) × 0.028, 0 = no data |
| `sky1955.json` | Grid metadata, constellation lines and Stellarium's B−V colour table |
| `sky2025.png` | 2025 sky brightness from David Lorenz's Light Pollution Atlas 2025, cropped and put on the same grid and encoding (R = zone middle, G = bright edge, B = dark edge) |
| `stars2025.png` | Same star catalogue with positions for 2025 |
| `stars1954.png` | Stellarium star catalogue to mag 7.5, positions moved to 1954 (proper motion + precession), packed as RGB bytes: 8 bytes per star (uint16 RA, int16 Dec×360, int16 mag×1000, int16 B−V×1000) |
| `milkyway.png`, `star16x16.png`, `haloLune.png` | Textures from Stellarium |

## Credits and licences

- Sky-drawing code ported from [Stellarium](https://github.com/Stellarium/stellarium), GPL-2.0-or-later
  (`StelToneReproducer`, `StelSkyDrawer`, `StelCore`, `Skybright`, `MilkyWay`, `AtmospherePreetham`).
  Because of this, the project is distributed under the GNU GPL, version 2 or later; see `COPYING`.
- Star catalogue and star textures: Stellarium.
- Milky Way panorama: Axel Mellinger, University of Potsdam, as packaged with Stellarium
  ("Modify and redistribute this image if proper credit to the original image is given").
- Constellation lines: d3-celestial (BSD licence).
- 2025 sky brightness: David Lorenz, Light Pollution Atlas 2025 (https://djlorenz.github.io/astronomy/lp/), from VIIRS annual night-time lights by the Earth Observation Group, Colorado School of Mines. No licence is stated on the site; credit the author and check with him before redistributing the data more widely.
- Sky brightness model: topo-sharpened 1955 model built from 1950s topographic maps, 1954 air photos and the
  corrected 1955 light pollution atlas.
