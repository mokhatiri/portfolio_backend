# Portfolio

My portfolio, as a place you can walk through. It opens with a flight between islands where each mountain is a project. Evening falls on the way and a swarm of stars writes my name. Scroll and the day comes back, and the land lifts into a map you can turn, light and filter. Then the page goes island by island: each part opens on its own island in ink, and its projects follow as black or white scenes that act out their own idea.

Plain HTML, CSS and JavaScript. The land is drawn with WebGL2, without any library, and there is no build step for the page.

## Run it

```
python3 -m http.server 8000
```

Then open http://localhost:8000. The two functions in `api/` need Vercel (`vercel dev`) and their own keys.

## Where things are

| File | What it holds |
| --- | --- |
| `assets/js/projects.js` | Every project: text, year, links, place on the map |
| `index.html` | The scenes, the about text, the path and the contact |
| `assets/js/terrain.js` | Makes the islands: mountains, worn slopes, woods and shadows, beside the page in a worker |
| `assets/js/paint.js` | Draws them on the graphics card: rock, sea, sky, boats, ink and the stars |
| `assets/js/land.js` | The flight, the map, the hours of the day, and the version drawn without a graphics card |
| `assets/js/main.js` | Scrolling, the scenes and the project pages |
| `assets/css/style.css` | How it looks |
| `api/` | Chat and contact functions, not used by this page |

To add a project, copy an entry in `projects.js` and change it. It gets its own mountain, its own page and its line in the list. Then run `npm run land`: it keeps the finished land in `assets/land`, so visitors don't have to wait while it is built. If you forget, the page still works and builds the land itself.

## Good to know

- Without WebGL2, or if the graphics card gives up during a visit, plain JavaScript draws the same land. Without JavaScript the text can still be read.
- "Turn off 3D" switches to that lighter version, and the browser remembers it.
- If the visitor asked their system for less motion, things appear without moving.
- The font is [Hanken Grotesk](https://github.com/marcologous/hanken-grotesk), under the SIL Open Font License.
- The formulas use [STIX Two Math](https://github.com/stipub/stixfonts), under the same licence.
