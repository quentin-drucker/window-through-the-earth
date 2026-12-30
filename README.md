# Window Through the Earth

![A hole opens in the floor, the view swings to Perth, and you fall through the mantle and core and land there in daylight](docs/fall.webp)

**[Open the window](https://quentin-drucker.github.io/window-through-the-earth/)** (best on a phone)

Point your phone at the floor and look straight through the planet. At the far end is the real place where that line
comes out: the nearest town, its local time, and whether the sun is up there right now. Then fall through and stand there.

The hole is a paper tunnel book, like the peepshows sold when the Thames Tunnel opened in 1843. Each ring is a layer of
the Earth your line really crosses, so the core appears only when you look down steeply enough to hit it.

## Controls

| | Phone or tablet | Computer |
|---|---|---|
| Look around | Move the phone, or drag | Drag, or arrow keys |
| Zoom | Pinch | Scroll, or `+` and `-` |
| Fall through, fall back | The gold button | `Enter` or `Space` |
| Find a place | Pick a city and follow the arrow | `F` |
| Reset, settings, sound, help | Buttons | `R`, `S`, `M`, `H` |

If a phone's compass is off, drag sideways to correct it. Settings can also show your real floor through the camera.

## What is real, and what is drawn

- **Real:** the exit point, the length of the line, the layers it crosses, the sun's height, the local time, the current
  weather, and north (corrected from magnetic to true).
- **Drawn:** the skylines, trees, and waves are paper scenery chosen by the kind of place, not portraits of it. The soil and
  crust are thicker than they should be, or you could not see them. The Earth is treated as a sphere.

Your location stays on your device. The weather service gets only the far-side point, rounded to half a degree.

## Run it

```
npm install
npm run dev
npm test
```

`npm run data` rebuilds the place data. `/tools/listen.html` on the dev server plays every sound; all of it is synthesized.

## Credits

Place names from [GeoNames](https://www.geonames.org/) (CC BY 4.0). Coastlines from [Natural Earth](https://www.naturalearthdata.com/).
Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0). Set in Chonburi and Gupter. Built with [Three.js](https://threejs.org/).
