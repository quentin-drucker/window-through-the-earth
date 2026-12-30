# Window Through the Earth

![A hole opens in the floor, the view swings to Perth, and you fall through the mantle and core and land there in daylight](docs/fall.webp)

**[Open the window](https://quentin-drucker.github.io/window-through-the-earth/)** (best on a phone)

Point your phone at the floor and look straight through the planet. At the far end is the real place where that line
comes out: the nearest town, its local time, and whether the sun is up there right now. Then fall through and stand there.

On a phone the shaft opens in your own floor, through the camera; on a computer, in a photographed one. Its wall runs from
soil and rock to glowing mantle and molten metal, but only through the layers your line really crosses: the core appears
only when you look down steeply enough to hit it.

## Controls

| | Phone or tablet | Computer |
|---|---|---|
| Look around | Move the phone, or drag | Drag, or arrow keys |
| Zoom | Pinch | Scroll, or `+` and `-` |
| Fall through, fall back | The gold button | `Enter` or `Space` |
| Find a place | Pick a city and follow the pointer | `F` |
| Open the globe, pick any spot | Tap the small globe | `G` |
| Reset, settings, sound, help | Buttons (sound is in Settings) | `R`, `S`, `M`, `H` |

If a phone's compass is off, drag sideways to correct it.

## What is real, and what is not

- **Real:** the exit point, the length of the line, the layers it crosses, the sun's height, the local time, the current
  weather, and north (corrected from magnetic to true).
- **Similar, not the same:** the scenery is a 360-degree photograph of the same kind of place in similar light, and the
  screen says where it was taken. The sea is simulated under a photographed sky.
- **Simplified:** soil and rock are drawn thicker than they should be, or you could not see them. Layer temperatures are
  typical values. The Earth is treated as a sphere.

Your location and the camera picture stay on your device. The weather service gets only the far-side point, rounded to half a degree.

## Run it

```
npm install
npm run dev
npm test
```

`npm run data` rebuilds the place data, and `tools/build-photos.py` the compressed photographs. `/tools/listen.html` on the dev server plays every sound; all of it is synthesized.

## Credits

Place names from [GeoNames](https://www.geonames.org/) (CC BY 4.0). Coastlines from [Natural Earth](https://www.naturalearthdata.com/).
Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0). Photographs and textures from
[Poly Haven](https://polyhaven.com/) (CC0). Satellite images: NASA Blue Marble, from [GIBS](https://www.earthdata.nasa.gov/gibs). Set in Archivo. Built with [Three.js](https://threejs.org/).
