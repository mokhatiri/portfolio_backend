# Portfolio

My portfolio, as a place you can walk through. It opens on a 3D shore at sunset, where each mountain is a project. Scroll and it lifts into a map you can turn, light and filter. Then the page goes island by island: each part opens on its own island in ink, and its projects follow as black or white scenes that act out their own idea.

Plain HTML, CSS and JavaScript. The land is drawn with WebGL2, without any library, and there is no build step.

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
| `assets/js/land.js` | The 3D land, the map and the ink drawing |
| `assets/js/main.js` | Scrolling, the scenes and the project pages |
| `assets/css/style.css` | How it looks |
| `api/` | Chat and contact functions, not used by this page |

To add a project, copy an entry in `projects.js` and change it. It gets its own mountain, its own page and its line in the list.

## Good to know

- Without WebGL2, or if the graphics card gives up during a visit, plain JavaScript draws the same land. Without JavaScript the text can still be read.
- If the visitor asked their system for less motion, things appear without moving.
- The font is [Hanken Grotesk](https://github.com/marcologous/hanken-grotesk), under the SIL Open Font License.
- The formulas use [STIX Two Math](https://github.com/stipub/stixfonts), under the same licence.
