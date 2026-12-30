# Window Through the Earth

![A hole opens in the floor, the view swings to Perth, and you fall through the mantle and core and land there in daylight](docs/fall.webp)

**[Open the window](https://quentin-drucker.github.io/window-through-the-earth/)** (best on a phone) · [Watch the trailer](https://quentin-drucker.github.io/window-through-the-earth/trailer.mp4) (47 s, with sound)

https://github.com/user-attachments/assets/a953f84e-457b-4a6e-86b6-037bad997106

Point your phone at the floor and look straight through the planet. At the far end is the real place where that line
comes out: the nearest town, its local time, and whether the sun is up there right now. Then fall through and stand there.

On a phone the shaft opens in your own floor, through the camera; on a computer, in a photographed one. Its wall runs from
soil and rock to glowing mantle and molten metal, but only through the layers your line really crosses: the core appears
only when you look down steeply enough to hit it.

| Fall to the far side | Go through the core | Pick any spot |
|---|---|---|
| ![Arriving in Shanghai at night, the lit skyline across the river](docs/shanghai.webp) | ![Falling from Madrid through molten metal and the white-hot inner core toward New Zealand](docs/core.webp) | ![Turning a satellite globe and clicking a new spot in the Indian Ocean](docs/globe.webp) |
| It is night in Shanghai when it is night in Shanghai. | Only a steep line reaches it. | Start from any city, too: change it in Settings. |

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

## How it works

- **One sight line per pixel.** There is no tunnel model. A single shader follows each pixel's line of sight down the shaft
  and works out what it meets: floor, rock, metal, or the sky at the far end.
- **The line is real geometry.** `src/earth.js` turns the direction you point into the exit point, the length of the line, and
  the depths where it enters and leaves each layer.
- **A bug only a phone could show.** The first version drew just the rim of the hole on a real phone. The angle at the exact
  center of the shaft is undefined, and that phone's chip turned it into garbage that wiped out the picture. Forcing the same
  garbage on a computer reproduced the fault, which is how it was found and fixed.
- **It adapts.** The picture lowers its sharpness when frames come too slowly, and only the photographs you need are loaded.

## Run it

```
npm install
npm run dev
npm test
```

`npm run data` rebuilds the place data, and `tools/build-photos.py` the compressed photographs. `/tools/listen.html` on the dev server plays every sound; all of it is synthesized. The trailer uses the same sounds; its place, time and weather readings are the ones recorded for the hours shown.

## Credits

Place names from [GeoNames](https://www.geonames.org/) (CC BY 4.0). Coastlines from [Natural Earth](https://www.naturalearthdata.com/).
Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0). Photographs and textures from
[Poly Haven](https://polyhaven.com/) (CC0). Satellite images: NASA Blue Marble, from [GIBS](https://www.earthdata.nasa.gov/gibs). Set in Archivo. Built with [Three.js](https://threejs.org/).
