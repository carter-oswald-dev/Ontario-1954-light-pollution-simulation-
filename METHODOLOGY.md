# Methodology: a 1954 night sky for southern Ontario

This document explains how the sky-brightness map behind this page was built: where the data came from, how each step works, and how far each step can be trusted. It ends with how the planetarium view turns that map into a picture of the sky, and with the 2025 map used for comparison.

The method has five parts:

1. **Starting point:** a coarse 1955 light-pollution map, traced by hand, georeferenced and corrected.
2. **Detail:** where people and buildings actually were around 1954, from 1950s topographic maps and 1954 air photos.
3. **Sharpening:** a fine-grained skyglow model built from that detail, fitted to the corrected 1955 map at regional scale.
4. **Uncertainty:** a Monte Carlo error range for the result.
5. **Display:** a stripped-down Stellarium port that turns sky brightness into a view of the sky.

---

## 1. The original 1955 light-pollution map

### Source
The starting point is the historical North America map for 1955 published on the Italian light-pollution research site (lightpollution.it, the group behind the World Atlas of the Artificial Night Sky Brightness). That map is coarse. It shows artificial sky brightness in a handful of colour classes, each a ratio of artificial to natural sky brightness.

### Tracing and georeferencing
- The map image was traced by hand, colour class by colour class, over southern Ontario.
- The traced image was georeferenced to geographic coordinates (EPSG:4326). Control points were city positions matched against OpenStreetMap; the fit's residual is about 4 pixels, roughly 1 km on the ground.
- Each class was then given a single sky-brightness value in mag/arcsec².

### Corrections
The first conversion to mag/arcsec² mixed two different natural-sky baselines, so the traced map needed correcting:

| | Natural sky (zenith) |
|---|---|
| 2001 World Atlas | 21.6 mag/arcsec² (252 µcd/m²) |
| 2016 World Atlas | 22.0 mag/arcsec² (174 µcd/m²) |

- All values were recomputed against a 22.0 mag/arcsec² natural sky.
- Class ratios were placed at the logarithmic middle of each class and scaled by 1.45 to match that baseline. The corrected class edges are artificial/natural ratios of 0.16, 0.48, 1.45, 4.3 and 13.
- Total sky brightness = 22.0 − 2.5·log₁₀(1 + ratio).

The result is the **corrected 1955 map**: a georeferenced raster of class values on a grid of about 2 km (0.02°).

### Limits of the original map
- It is a model, not a measurement. It was built from population data, not from 1950s sky observations.
- Its classes are wide: each covers about a factor of 3 in artificial light.
- It is smooth and blocky, so it cannot show anything smaller than a few km.

---

## 2. Where the light sources were: topographic maps

### Choosing the sheets
- **Area:** every 1:50,000 NTS half-sheet (East/West) that overlaps the 1954 air-photo coverage.
- **Style:** only sheets dated 1949–1958, which all share one drawing style. A detector trained on one style does not transfer reliably to another, such as the 1960s editions or the 1:63,360 series.
- **Edition:** where there were several 1950s editions, the one closest to 1954.
- **Checks:** every sheet's style was checked visually. One 1964 reprint in a newer style was dropped.
- **Result:** 111 half-sheets. Most are dated 1950–1957; one is a 1960 printing of a 1950 survey.

### What the legend says
The 1950s legend uses:
- a small solid square for a **house**;
- a short solid bar for a **barn**;
- larger T, L or U shapes for bigger **buildings**;
- a square with an "S" for a **school**, a cross for a **church**, a dot on a stem for a **mill**.

### Finding symbols
A detector looks for small, solid, dark, low-colour blobs at the printed symbol size, using both 0.5 mm and 0.75 mm because the size varies between sheets.
- Settings are deliberately loose (shape ratio up to 3.5, low score cut-off), so barns and smudged symbols are kept for the next stage to judge.
- Detections at both sizes, and on the edges of neighbouring sheets, are merged within 15 m.
- Everything outside each sheet's printed map border was removed. This took out legend and margin false positives: 7,070 of the first 50,390 candidates were outside the border, and nearly all of those were labelled "not a building".

### Teaching a model what is a building
About 1,200 candidate symbols were labelled by hand, as *home*, *other building* or *not a building*, in four rounds of active learning:
- Most cards in each round were the ones the model was least sure about.
- 40 random cards per round gave an unbiased accuracy check.
- In later rounds the model's guess was shown. Labels still disagreed with it often enough to rule out anchoring.

Two models are combined, each scored on cards it had not been trained on:
- **Shape features:** gradient-histogram (HOG), colour, blob and detector features fed to a gradient-boosted tree model.
- **Pixels:** a small neural network on 32×32 pixel crops, trained on all 8 rotations and mirror images of each crop.

Scoring runs in two steps:
1. **Building or not:** a model trained only on this yes/no question. It is right 87% of the time, against 83% for a three-way model.
2. **Home or other building:** run only on the candidates that passed step 1.

**Result:** 224,569 buildings, about 60% of them classed as homes. Rural, village and town settings are recorded from the density of map ink around each point.

### Gaps in the topo coverage
25 half-sheets in the air-photo area have no 1950s edition. They have only 1930s–40s or 1960s editions. They include the areas around Strathroy, St. Thomas, Port Stanley, Bothwell, Woodstock, Chatham, Brampton, Grimsby and Orillia. These were filled from the air photos (section 3).

---

## 3. Where the light sources were: 1954 air photos

### The mosaic
- **Source:** 236 scanned and georeferenced 1954 air photos of southern Ontario, originally flown for Energy, Mines and Resources Canada.
- **Trimming:** each photo's border was cut using the brightness and texture of its rows and columns.
- **Brightness:** balanced photo to photo with offsets solved across overlaps, plus a smooth correction field.
- **Tiles:** web tiles at about 3.5 m per pixel.

### Filling the topo gaps
At about 3 m per pixel a single farmhouse is only a few pixels across, so the air photos are not used to find individual houses. Instead, a model predicts **how many rural homes are in each 0.9 km photo tile** from the tile's texture:
- the spread of brightness;
- edge density;
- counts of small bright and dark blobs (roofs, shadows, trees) at several sizes.

**Training:** about 52,000 rural photo tiles where the topo maps give the true home count. A gradient-boosted model with a Poisson loss was used. Towns were left out: tiles near listed towns, or containing town-density map symbols.

**Accuracy,** tested on whole blocks of map the model never saw:

| Level | Accuracy |
|---|---|
| Single 0.9 km tile | weak (R² 0.20) |
| 2 km cell | typically off by about 40% |
| Half-sheet area (~20 × 28 km) | typically off by about 25%, totals within 3% |

Skyglow spreads light over tens of km, so it is the block-level accuracy that matters. The model estimates about **22,600 rural homes** in the gaps, about 2.3 per km², in line with the neighbouring topo sheets.

### Checking map buildings against the photos
A separate labelling tool shows each topo building next to the 1954 photo of the same spot. The answers are *building there*, *clearly empty*, *can't tell* or *photo unusable*. The rule is to drop a map building only when the photo clearly shows nothing that could hide one: "can't tell", for example a house under trees, keeps the point. This clean-up step is still being labelled and has not yet been applied to the map.

---

## 4. The sharpened skyglow model

### Light sources

**Towns and villages.** Built-up outlines were extracted from all 111 sheets:
- An area counts as built up where at least 15% of the map within 250 m is black ink.
- Outlines smaller than 8 ha were dropped, as were outlines under 0.3 km² holding fewer than 3 building symbols (mostly text and line clutter).
- **Result:** 1,029 settlement outlines. Two gap sheets used outlines from their 1962–63 editions.

**Listed towns** (about 50, with 1950s populations from census tables or estimates) have their population spread over their own outlines. Eight with no matching outline are drawn as discs of the expected size. Large cities beyond the area, such as Detroit, Buffalo and Cleveland, are included as point sources.

**Unlisted villages and hamlets** (810 outlines) get a population from their outline area. The relation is fitted on the listed small towns: population ≈ 1,670 × (area in km²)^0.89. They count at half weight, because area-based estimates run high for hamlets.

**Rural homes:**
- 104,000 topo homes outside settlement outlines, plus the air-photo estimates in the gaps.
- Each home counts as 4 people × 85% electrified × 25% of a town dweller's light. The 25% is an evening estimate, not a measurement: a farmhouse had a few lit windows and perhaps a yard light, but no street lamps or shop windows.
- At this weight, rural homes add about 2–12% to natural sky brightness. That is a faint, even background.

### Spreading the light
Light from each source spreads with a kernel of d⁻² · exp(−d / 150 km), out to 400 km. It is computed on a 500 m grid, with a 0.5 km minimum distance.

### Fitting to the corrected 1955 map at regional scale
The model gives the *shape* of the skyglow; the corrected 1955 map sets the *level*:
1. One global scale factor is fitted so that as many 2 km cells as possible fall in the right atlas class.
2. Where the model falls outside a cell's atlas class, the log distance to the nearest edge of that class is recorded.
3. Those distances are smoothed over about 15 km and applied as a correction, three times over. The correction is limited to ×/÷5.

Because the correction is smooth, it sets regional brightness without copying the atlas's blocky class edges. The fine detail comes from the maps.

| | Exact class match | Within one class |
|---|---|---|
| Before regional fitting | 52% | 92% |
| After | 70% | 98% |

The "after" figures are partly built in, because the model was fitted to the same map.

### What the comparisons showed
- **The town model matters more than rural homes.** The town-only model and the town + rural model match the atlas about equally well (about 58–61% exact class).
- **The 1955 atlas has no rural signal.** Once towns are accounted for, rural home density is slightly *negatively* related to what is left over (rank correlation −0.24). The atlas cannot confirm or rule out the rural layer.
- **Most of the remaining mismatch is near towns,** where outlines and populations matter, plus a broad regional gradient in the atlas: brighter toward Toronto and the north-east, darker in the far south-west.

---

## 5. Uncertainty

The map was rebuilt 60 times, each run drawing the uncertain inputs at random:

| Input | Range |
|---|---|
| Rural light per person | 2–50% of a town dweller (main value 25%) |
| Village populations | ×0.5 to ×2 |
| Light spread | power 1.8–2.4, decay scale 80–300 km |
| Atlas level | global shift (σ = 0.25 in log) plus a smooth regional wobble about 30 km across (σ = 0.3 in log) |
| Regional fitting scale | 10, 15 or 25 km |

**Outputs:**
- a median map;
- 16th and 84th percentile maps, the bright and dark ends;
- a ±1σ error in magnitudes;
- a ×/÷ factor on the artificial light.

**Typical error:**
- ±0.09 mag/arcsec² overall; 90% of the area is under ±0.27.
- As a factor on artificial light: ×/÷ about 1.5, ranging 1.4–1.7.
- Town cores and their edges are least certain, at up to ±0.5 mag.

**Not included in these error bars,** so the true uncertainty is larger:
- light per person in 1950s towns, town by town;
- estimated town populations;
- errors in outline detection;
- the choice of natural-sky baseline.

---

## 6. The planetarium view

The page turns the sky brightness at a chosen spot into a view of the sky, using a JavaScript port of parts of **Stellarium** (`stellarium-port.js`).

**Light pollution** works the way Stellarium's own setting does. The mag/arcsec² value becomes a luminance (cd/m² = 10.8×10⁴ × 10^(−0.4·mag)), which drives the rest:
- **Eye adaptation:** Stellarium's tone reproducer. Its input scale is set from the naked-eye limit for that luminance, and the world adaptation luminance from the average sky luminance.
- **Stars:** size and brightness from Stellarium's sky drawer, the faintest star it draws, extinction toward the horizon (0.13 mag per airmass) and its B−V colour table.
- **Natural sky glow:** Stellarium's Schaefer sky-brightness model, including its solar-cycle term for 1954.
- **Milky Way:** Stellarium's Milky Way brightness rule. The Milky Way dims as light pollution rises.

**Observer limit.** Stars are capped at what a person with good eyesight could see: never fainter than 6.5 mag (6.0 for average eyesight). They are also capped at the naked-eye limit for that sky brightness from Schaefer's formula, applied after extinction.

**Stars** come from Stellarium's Hipparcos/Gaia catalogue to magnitude 7.5, with positions moved back to 1954 for proper motion and precession.

**Like Stellarium:**
- Light pollution is spread evenly over the sky, so no glow domes are drawn over towns.
- Stellarium adds its own natural glow on top of the light-pollution value, so the darkest sites look slightly brighter than the number alone would give.

**Not drawn:** the moon, planets, clouds and landscape.

---

## 7. The 2025 comparison map

The page can also show the sky in 2025, using the **2025 Light Pollution Atlas by David Lorenz** (djlorenz.github.io/astronomy/lp/).

**Where it comes from.** Lorenz recalculates Pierantonio Cinzano's World Atlas method using annual cloud-free night-time lights from NOAA's VIIRS satellite, as processed by the Earth Observation Group at the Colorado School of Mines. Like the 1955 map, it is a model of how upward light scatters in the atmosphere, not a direct measurement of the sky.

**What was used.**
- The full-resolution North America map (`NorthAmerica2025.png`, 1/120°, domain 7°N–75°N, 180°W–51°W, plate carrée), taken from the site's public GitHub repository.
- The map was cropped to this area (83.5°W–78.6°W, 41.4°N–45.6°N) using that published domain, so no hand georeferencing was needed.
- It was then resampled (nearest neighbour) onto the same 0.005° grid as the 1954 map.

**Converting colours to values.** The map has 15 colour zones (0, 1a, 1b … 7a, 7b). Each zone is a range of the Light Pollution Index (LPI), the ratio of artificial to natural sky brightness, with a natural sky of 22.0 mag/arcsec²:
- Each zone number is ×3 in artificial light, and each a/b half-step is ×√3. LPI = 1 falls at the 3b/4a boundary.
- Each zone is given the geometric middle of its LPI range, converted with mag = 22.0 − 2.5·log₁₀(1 + LPI).
- The zone's edges give the bright and dark ends. In 2025 mode the page's slider moves between them, in place of the Monte Carlo range used for 1954.

**What the comparison shows.** Over the area covered by both maps:
- the sky got a median of about 0.8 mag/arcsec² brighter between 1955 and 2025 (10th–90th percentile 0.2–2.0 mag);
- the median LPI went from about 0.27 to about 2.3.

The biggest changes are around Toronto, Hamilton and the Golden Horseshoe, the corridor between London and Guelph, Windsor and the Leamington greenhouse area.

**Caveats.**
- The two maps were made by different methods. The 1955 map is a population-based model sharpened with 1950s map evidence; the 2025 map is driven by satellite-measured light.
- The 2025 zones are wide (×√3), and every point in a zone gets the same middle value. In bright town cores the zone value can come out darker than the sharpened 1955 core, which shows up as small dark rings in the change map; those are artefacts of the zone steps.
- The Lorenz site states no licence. Credit David Lorenz and the Earth Observation Group, and check with the author before redistributing the cropped data more widely.

---

## 8. Main limitations

- The 1955 base map is itself a population-based model with wide classes, and it was traced by hand from an image.
- The rural light level, 25% of a town dweller's evening light, is an informed guess. No 1950s measurement of farm lighting was found.
- Village populations are estimated from outline areas; some town populations are estimates, not census counts.
- Topo symbols mark buildings, not whether they were lived in or lit. The air-photo check of map buildings has not been applied yet.
- The topo gaps rely on an area-level estimate from photo texture, not on individual houses.
- The planetarium uses Stellarium's simplifications: even light pollution across the sky, and no local glow domes.

---

## Credits

- **Original 1955 light-pollution map:** lightpollution.it (historical North America maps from the World Atlas group), traced and georeferenced for this project.
- **1:50,000 topographic maps:** National Topographic System, Canada; scans via the Ontario historical topographic map collections (Scholars GeoPortal / Borealis, McMaster University).
- **1954 air photos:** Digital Air Photographs, Southern Ontario 1954, University of Toronto Map & Data Library (originally Energy, Mines and Resources Canada).
- **Sky drawing:** Stellarium (GPL-2.0-or-later). Star catalogue and textures from Stellarium; Milky Way panorama by Axel Mellinger, University of Potsdam.
- **Constellation lines:** d3-celestial (BSD).
- **2025 sky brightness:** David Lorenz, Light Pollution Atlas 2025 (https://djlorenz.github.io/astronomy/lp/), based on Cinzano's World Atlas method and VIIRS annual night-time lights (version 2) from the Earth Observation Group, Payne Institute, Colorado School of Mines (https://eogdata.mines.edu/products/vnl/).
