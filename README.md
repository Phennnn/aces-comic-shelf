# Ace's Comic Shelf

A 3D shelf for the comics I own, plus the ones I'm still hunting. Pull a book off the shelf, turn it in your hands, open it, and flip through every issue it collects.

**Try it live: <https://aces-comic-shelf.vercel.app>**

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
- **Sound:** page-turn sounds, a soft tick when you tick off an issue, a click for the light switch and a quiet room tone, all toggled with *Sound on* in the corner.
- **Add a comic:** *+ Add a comic*, then **Scan** the barcode on the back of the book (or type its ISBN), and Open Library fills in the title, writer, year, pages and cover. Or fill it in by hand. Scanning uses your camera; where there's no camera, or the page isn't on `localhost` or `https`, it asks for a photo of the barcode instead.
- **Should I get it?:** take a photo of a comic in a shop, type the price if you like, and an AI says what it is, whether it's good, whether the price is fair, if you can start there and how it fits your shelf. One tap puts it on the wishlist or the shelf. It needs [switching on](#switch-on-should-i-get-it); without that, *Ask my own AI app* hands the same photo and question to an app you already use, for free. It can be wrong: check before you pay.
- **Accessibility:** bigger text, high contrast and less motion (it follows your device's settings until you choose), a *Read aloud* button that uses your device's own voice, and the whole shelf by keyboard: arrows to choose, Enter to take out and open, Esc to put back. Screen readers hear each comic, and *List* has them all in a table.
- **Search and filter:** type in the search box (or press `/`), or pick Owned, Wishlist, Reading, Marvel or DC. Matching books step forward and glow; the rest dim.
- **Reading tracker:** with a book in your hands, tick off the issues you've read (they get a green tick on the issue pages) and mark the one you're reading now. That book gets a gold ribbon bookmark down its spine.
- **Collection plaque:** a brass plate at the end of the top shelf with your totals: books, issues, pages, issues read, your reading streak, wishlist, and what you're reading.
- **Prices:** in the reading tracker, put what you paid for a book, or for a wishlist book the most you'd pay. In pesos; change `CURRENCY` in `index.html` for another currency.
- **Stats:** click the plaque (or *Stats*) for issues read this month, your reading streak and best streak, a chart of the last six months, what the collection is worth and what the wishlist would cost.
- **Second bookcase:** when the top shelf fills up to the plaque, new books go on a second bookcase beside the first. Slide between them with the arrows at the sides or the arrow keys; a search jumps to the case its books are in.
- **Lights off:** the room goes dark and your cursor becomes a torch.
- **List:** every book in a table (cover, title, publisher, year, shelf, issues read, rating, price). Click a column to sort by it, and a title to take that book off the shelf. It follows the search and filter.
- **Sort the shelf:** by title, publisher, year or reading order. The books slide into their new places.
- **Rating, notes, date bought:** with a book in your hands, give it stars, write yourself a note, and set when you bought it. Stars show in the hover caption and the list.
- **What to read next:** set what a book is *read after* (Secret Wars after the run that leads into it, say). The plaque then says what's up next: a book that follows one you've finished or are reading, otherwise one you haven't started. *Sort: reading order* keeps each run together on the shelf.
- **Phone:** drag to look around, pinch to zoom, flick sideways for the next bookcase, hold a comic to see its caption, tap to take it out. Works upright or on its side, on phones and tablets.
- **Install it like an app:** on Android (Chrome), menu → *Add to Home screen* / *Install app*; on iPhone or iPad (Safari), Share → *Add to Home Screen*. It opens full-screen from its own icon. It still needs the internet: there's no offline mode.
- **Backup:** *Backup* saves everything this browser keeps (progress, prices, ratings, notes, added books) to a file, and loads it back. See [Your data](#your-data).
- **Display spot:** real 3D models (`.glb`) can stand on top of the shelf. Click the Infinity Gauntlet and it snaps: half of the Spider-Men turn to dust for a few seconds. Click a Spider-Man and he hops and spins. See [Put a model on display](#put-a-model-on-display).

## Run it

Everything except the AI in *Should I get it?* is one static page, so any local web server works:

```sh
python -m http.server 5174
```

Then open <http://localhost:5174>.

## Your data

The shelf has no account or database, so what you do on it (reading progress, prices, ratings and notes, the books you add) is kept in the browser you use, for the address you opened it at. Another browser, another device, or the same shelf at another address starts empty, and clearing your browser data wipes it. *Backup* on the page saves all of it to one file; *Load a backup* on any other copy of the shelf brings it back. The one thing that leaves your browser is a question to *Should I get it?*: the photo, what you type there, and your shelf's titles, ratings and reading progress go to the AI. Notes and prices paid don't.

## Add a comic

The quick way is *+ Add a comic* on the page. Books you add that way are saved in your browser only. To make them part of the project, press *Download comics.json* in the same window and replace [`comics.json`](comics.json) with the file it gives you (it carries your prices too, as `price`). Your reading progress also stays in the browser.

To add one by hand, add an entry to [`comics.json`](comics.json): title, publisher, writer and artist, `status` (`owned` or `wishlist`), a `cover` in `covers/`, spine colours, a synopsis, and an `issues` list (`img` + `label`) for the inside pages. For a single issue, set `"format": "single"`. It stands on the shelf as a thin stapled comic with no hard covers, and its inside shows its own cover (no `issues` list needed). After adding comics, re-run the Blender script so the shelf shadows match.

## Switch on *Should I get it?*

[`api/scan.js`](api/scan.js) runs on Vercel and asks Claude through Vercel's [AI Gateway](https://vercel.com/docs/ai-gateway), so there's no AI key to store. Each question costs a little AI credit. In the Vercel project:

1. Add AI Gateway credit, and set a monthly budget there so it can't run away.
2. Under *Settings → Environment Variables*, add `SCAN_PASSCODE`: a long passcode only you know. The site is public, and this is what keeps strangers from spending your credit. Until it's set, the AI stays off.
3. Optional: `SCAN_MODEL` picks another Claude 5.6 model, such as `anthropic/claude-sonnet-5.6` (cheaper). The default is `anthropic/claude-opus-5.6`.
4. Redeploy. The page asks for the passcode the first time and remembers it in that browser.

`node tools/scan.test.mjs` checks the function with a faked AI (run `npm install` first).

## Put a model on display

Put a `.glb` file in a `models/` folder and list it in [`display.json`](display.json):

```json
[{ "src": "models/infinity-gauntlet.glb", "name": "Infinity Gauntlet", "note": "Marvel Legends", "height": 0.45, "tap": "snap" }]
```

`height` is in shelf units, where a comic is 0.96 tall. Add `"x"` (from -1.5 to 1.5) to choose its spot along the shelf, and `"turn"` (radians) to angle it. With a model listed, the camera frames a little higher so the top of the shelf is in view. Hover the model and it turns like it's on a turntable.

Two optional extras: `"base": true` stands it on a small round base, and `"tap"` is what a click does (`"web"` hops and spins, `"snap"` is the Gauntlet). Each plays the sound of the same name in `sounds/`.

Sketchfab downloads are usually too heavy for a phone and often stand with their arms straight out. [`tools/figures/bake.py`](tools/figures/bake.py) runs in Blender without opening it: it poses the figure, freezes the pose, shrinks textures to 1k WebP and compresses the mesh with Draco. The poses are in [`tools/figures/figures.json`](tools/figures/figures.json), and the command is at the top of the script. Together they went from 67 MB to 2.9 MB.

### On display now

All four are free Sketchfab models under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The three Spider-Men were posed in Blender after comic covers: Miles after [*Ultimate Invasion* #1](https://www.marvel.com/articles/comics/miles-morales-sara-pichelli-ultimate-invasion-1-variant-cover) (Sara Pichelli variant), the symbiote suit after [*Secret Wars* #8](https://www.marvel.com/comics/issue/10590/slug) (Mike Zeck, 1984) and the Amazing suit after [*Spider-Man* #1](https://www.marvel.com/comics/issue/10767/spider-man_1990_1) (Todd McFarlane, 1990). All four were stripped of their skeletons and compressed for the web. Their captions on the shelf credit the creators too.

| Figure | Model | Creator |
| --- | --- | --- |
| Miles Morales | [Miles from Spider-Man: Across The Spider Verse](https://sketchfab.com/3d-models/miles-from-spider-man-across-the-spider-verse-6585b5cd701d4b11a66618e20b7c8df7) | [CVRxEarth](https://sketchfab.com/CVRxEarth) |
| The Amazing Spider-Man | [Spider-Man (2014; The Amazing Spider-Man 2)](https://sketchfab.com/3d-models/spider-man-2014-the-amazing-spider-man-2-25f852c6e434494f8ab8e41aab7e0341) | [Mr. P](https://sketchfab.com/mrpgremlin) |
| Infinity Gauntlet | [Manopla Infinito 3D Model](https://sketchfab.com/3d-models/manopla-infinito-3d-model-6b5999434cfa497a98b17cae569f56ad) | [Gothic_404](https://sketchfab.com/gothic404) |
| Symbiote Spider-Man | [Spider-Man Symbiote Spider-Man 2 PS5 Blend](https://sketchfab.com/3d-models/spider-man-symbiote-spider-man-2-ps5-blend-04297927f69840aa9bded9ba39a45cea) | [CVRxEarth](https://sketchfab.com/CVRxEarth) |

## How it's built

| Piece | Where |
| --- | --- |
| The app: Three.js r170 from a CDN, no build step | [`index.html`](index.html) |
| The room: a headless Blender script that models it, bakes the lighting and exports `room.glb` and `unit2.glb` (the second bookcase) | [`build_room.py`](build_room.py) |
| *Should I get it?*, the one piece that runs on a server | [`api/scan.js`](api/scan.js) |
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

The music, page-turn, snap and web sounds were made with ElevenLabs.

## Note on the artwork

This is a personal, non-commercial fan project. Cover art and characters belong to Marvel and DC. The images are here only to show a collection I own (or want), and come from the Marvel and DC Fandom wikis and Open Library.
