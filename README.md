# Ace's Comic Shelf

A 3D shelf for the comics I own, plus the ones I'm still hunting. Pull a book off the shelf, turn it in your hands, open it, and flip through every issue it collects.

**Try it live: <https://phennnn.github.io/aces-comic-shelf/>**

https://github.com/Phennnn/aces-comic-shelf/raw/main/media/showcase.mp4

![The shelf](media/shelf.jpg)

| Turn it in your hands | Open it up | Every issue inside |
| --- | --- | --- |
| ![Inspect](media/inspect.jpg) | ![Synopsis](media/synopsis.jpg) | ![Issues](media/issues.jpg) |

| Search the shelf | Track what you've read | Lights off |
| --- | --- | --- |
| ![Search](media/search.jpg) | ![Reading tracker](media/tracker.jpg) | ![Lights off](media/lights-off.jpg) |

## What it does

- **Shelf:** a walnut slat wall with floating shelves and LED strips under each one. The room is modelled and light-baked in Blender, so it looks like a render but runs live in the browser.
- **Camera look:** the LEDs bloom, the shelf drifts out of focus behind the book in your hands, and a light film grain and vignette sit over everything. Covers have a glossy laminate.
- **Real books:** cover boards, overhang, a spine, and a page block whose edges show the pages.
- **Inspect:** click a spine to pull the book out, then drag to spin it.
- **Inside:** click the book to open it. The first spread has the details and a synopsis. Turn the page to see every issue the book collects, with covers, in reading order.
- **Wishlist:** books I don't own yet sit on the shelf too, marked as wishlist.
- **Sound:** page-turn sounds, toggled with *Sound on* in the corner.
- **Add a comic:** *+ Add a comic*, then **Scan** the barcode on the back of the book (or type its ISBN), and Open Library fills in the title, writer, year, pages and cover. Or fill it in by hand. Scanning uses your camera; where there's no camera, or the page isn't on `localhost` or `https`, it asks for a photo of the barcode instead.
- **Search and filter:** type in the search box (or press `/`), or pick Owned, Wishlist, Reading, Marvel or DC. Matching books step forward and glow; the rest dim.
- **Reading tracker:** with a book in your hands, tick off the issues you've read (they get a green tick on the issue pages) and mark the one you're reading now. That book gets a gold ribbon bookmark down its spine.
- **Collection plaque:** a brass plate at the end of the top shelf with your totals: books, issues, pages, issues read, your reading streak, wishlist, and what you're reading.
- **Prices:** in the reading tracker, put what you paid for a book, or for a wishlist book the most you'd pay. In pesos; change `CURRENCY` in `index.html` for another currency.
- **Stats:** click the plaque (or *Stats*) for issues read this month, your reading streak and best streak, a chart of the last six months, what the collection is worth and what the wishlist would cost.
- **Second bookcase:** when the top shelf fills up to the plaque, new books go on a second bookcase beside the first. Slide between them with the arrows at the sides or the arrow keys; a search jumps to the case its books are in.
- **Lights off:** the room goes dark and your cursor becomes a torch.
- **Display spot:** real 3D models (`.glb`) can stand on top of the shelf. See [Put a model on display](#put-a-model-on-display).

## Run it

It's one static page, so any local web server works:

```sh
python -m http.server 5174
```

Then open <http://localhost:5174>.

## Add a comic

The quick way is *+ Add a comic* on the page. Books you add that way are saved in your browser only. To make them part of the project, press *Download comics.json* in the same window and replace [`comics.json`](comics.json) with the file it gives you (it carries your prices too, as `price`). Your reading progress also stays in the browser.

To add one by hand, add an entry to [`comics.json`](comics.json): title, publisher, writer and artist, `status` (`owned` or `wishlist`), a `cover` in `covers/`, spine colours, a synopsis, and an `issues` list (`img` + `label`) for the inside pages. For a single issue, set `"format": "single"`. It stands on the shelf as a thin stapled comic with no hard covers, and its inside shows its own cover (no `issues` list needed). After adding comics, re-run the Blender script so the shelf shadows match.

## Put a model on display

Put a `.glb` file in a `models/` folder and list it in [`display.json`](display.json):

```json
[{ "src": "models/infinity-gauntlet.glb", "name": "Infinity Gauntlet", "note": "Marvel Legends", "height": 0.45 }]
```

`height` is in shelf units, where a comic is 0.96 tall. Add `"x"` (from -1.5 to 1.5) to choose its spot along the shelf. With a model listed, the camera frames a little higher so the top of the shelf is in view. Hover the model and it turns like it's on a turntable.

## How it's built

| Piece | Where |
| --- | --- |
| The app: Three.js r170 from a CDN, no build step | [`index.html`](index.html) |
| The room: a headless Blender script that models it, bakes the lighting and exports `room.glb` and `unit2.glb` (the second bookcase) | [`build_room.py`](build_room.py) |
| Book data | [`comics.json`](comics.json) |
| The display spot for 3D models | [`display.js`](display.js), [`display.json`](display.json) |
| The showcase video, made with [HyperFrames](https://hyperframes.heygen.com) | [`video/`](video) |
| The script that films the app frame by frame on a virtual clock | [`tools/capture/`](tools/capture) |

Rebuild the room and the second bookcase, `room.glb` and `unit2.glb` (about 25 minutes at 128 samples, longer at the default 256):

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

This is a personal, non-commercial fan project. Cover art and characters belong to Marvel and DC. The images are here only to show a collection I own (or want), and come from the Marvel and DC Fandom wikis and Open Library.
