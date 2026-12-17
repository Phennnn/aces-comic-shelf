# Ace's Comic Shelf

A 3D shelf for the comics I own, plus the ones I'm still hunting. Pull a book off the shelf, turn it in your hands, open it, and flip through every issue it collects.

https://github.com/Phennnn/aces-comic-shelf/raw/main/media/showcase.mp4

![The shelf](media/shelf.jpg)

| Turn it in your hands | Open it up | Every issue inside |
| --- | --- | --- |
| ![Inspect](media/inspect.jpg) | ![Synopsis](media/synopsis.jpg) | ![Issues](media/issues.jpg) |

## What it does

- **Shelf:** a walnut slat wall with floating shelves and LED strips under each one. The room is modelled and light-baked in Blender, so it looks like a render but runs live in the browser.
- **Camera look:** the LEDs bloom, the shelf drifts out of focus behind the book in your hands, and a light film grain and vignette sit over everything. Covers have a glossy laminate.
- **Real books:** cover boards, overhang, a spine, and a page block whose edges show the pages.
- **Inspect:** click a spine to pull the book out, then drag to spin it.
- **Inside:** click the book to open it. The first spread has the details and a synopsis. Turn the page to see every issue the book collects, with covers, in reading order.
- **Figures:** my action figures stand on top of the shelf: Symbiote Spider-Man, Blokees Doctor Doom and Batman (Champion Class), and ZD Toys Brand New Day Spider-Man. They're built from simple shapes with drawn textures in [`figures.js`](figures.js). Hover one and it turns like it's on a turntable.
- **Wishlist:** books I don't own yet sit on the shelf too, marked as wishlist.
- **Sound:** page-turn sounds, toggled with *Sound on* in the corner.

## Run it

It's one static page, so any local web server works:

```sh
python -m http.server 5174
```

Then open <http://localhost:5174>.

## Add a comic

Add an entry to [`comics.json`](comics.json): title, publisher, writer and artist, `status` (`owned` or `wishlist`), a `cover` in `covers/`, spine colours, a synopsis, and an `issues` list (`img` + `label`) for the inside pages. For a single issue, set `"format": "single"`. It stands on the shelf as a thin stapled comic with no hard covers, and its inside shows its own cover (no `issues` list needed). After adding comics, re-run the Blender script so the shelf shadows match.

## How it's built

| Piece | Where |
| --- | --- |
| The app: Three.js r170 from a CDN, no build step | [`index.html`](index.html) |
| The room: a headless Blender script that models it, bakes the lighting and exports `room.glb` | [`build_room.py`](build_room.py) |
| Book data | [`comics.json`](comics.json) |
| Action figures, built in code | [`figures.js`](figures.js) |
| The 30-second showcase, made with [HyperFrames](https://hyperframes.heygen.com) | [`video/`](video) |
| The script that films the app frame by frame on a virtual clock | [`tools/capture/`](tools/capture) |

Rebuild the room (about 14 minutes at 128 samples):

```sh
blender --background --python build_room.py
```

Re-film the footage and render the video:

```sh
cd tools/capture && npm install && CHROME=/path/to/chrome node capture.mjs frames
ffmpeg -framerate 30 -i frames/%05d.jpg -c:v libx264 -pix_fmt yuv420p -crf 16 ../../video/assets/app.mp4
cd ../../video && npx hyperframes render
```

The music and page-turn sounds were made with ElevenLabs.

## Note on the artwork

This is a personal, non-commercial fan project. Cover art and characters belong to Marvel and DC. The images are here only to show a collection I own (or want), and come from the Marvel and DC Fandom wikis.
