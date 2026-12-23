// Builds the land once and keeps it in assets/land, so that visitors don't have to wait for it.
// Run it after changing projects.js, terrain.js or the layout in land.js: npm run land
import { deflateSync } from "node:zlib";
import { readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";

const root = new URL("../assets/", import.meta.url),
  code = ["projects", "terrain", "land"].map((f) => readFileSync(new URL(`js/${f}.js`, root), "utf8")).join("\n"),
  files = new Function("window", "document", `${code}\nreturn Land.kept(window.PROJECTS);`)({}, { currentScript: null });

for (const f of readdirSync(new URL("land/", root))) unlinkSync(new URL(`land/${f}`, root));
for (const { name, bytes } of files) {
  const small = deflateSync(bytes, { level: 9 });
  writeFileSync(new URL(`land/${name}`, root), small);
  console.log(name, Math.round(small.length / 1024) + " KB");
}
