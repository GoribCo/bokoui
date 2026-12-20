/**
 * Copies every bokoui theme into index.html, between the GENERATED markers.
 * The page is deployed as one file, so the tokens are inlined instead of linked.
 * Run after adding or changing a style:  node examples/showcase/sync-themes.mjs
 *
 * `:root[data-theme="x"]` becomes `[data-theme="x"]`, so each tile in the style picker can wear its own theme.
 */
import { readFileSync, writeFileSync } from "node:fs";

const src = new URL("../../packages/bokoui/src/", import.meta.url);
const page = new URL("./index.html", import.meta.url);
const read = (path) => readFileSync(new URL(path, src), "utf8");

const themes = [...read("core/themes.ts").matchAll(/\{ id: "([^"]+)", label: "([^"]+)" \}/g)].map(([, id, label]) => [id, label]);
if (!themes.length) throw new Error("No themes found in core/themes.ts");

const minify = (css) =>
  css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ").replace(/ ?([{};]) ?/g, "$1").replace(/: /g, ":").replace(/;}/g, "}").trim();

const sheets = themes.map(([id]) => minify(read(`styles/themes/${id}.css`)));

// Flat holds the defaults. :where() keeps them weaker than any theme.
const flat = sheets[themes.findIndex(([id]) => id === "flat")]
  .replace(':root:not([data-mode="dark"])', ':where([data-theme]:not([data-mode="dark"]))')
  .replace(':root[data-mode="dark"]', ':where([data-theme][data-mode="dark"])')
  .replace(":root{", ":where([data-theme]){");
const others = sheets.filter((_, i) => themes[i][0] !== "flat").map((css) => css.replaceAll(":root[data-theme", "[data-theme"));

// Tokens only some themes set must not leak from the page into a tile that lacks them.
const names = (css) => new Set([...css.matchAll(/(--bokoui-[\w-]+):/g)].map((m) => m[1]));
const defaults = names(flat);
const optional = [...names(others.join(""))].filter((name) => !defaults.has(name)).sort();
const reset = `:where([data-theme]){${optional.map((name) => `${name}:initial`).join(";")}}`;

const css = [reset, flat, ...others].join("\n");
if (css.includes(":root")) throw new Error("Unexpected :root selector in a theme file; update sync-themes.mjs");

const fill = (html, open, close, body) => {
  const start = html.indexOf(open);
  const end = html.indexOf(close, start);
  if (start < 0 || end < 0) throw new Error(`Marker not found: ${open}`);
  return html.slice(0, start + open.length) + "\n" + body + "\n" + html.slice(end);
};

let html = readFileSync(page, "utf8");
html = fill(html, "/* GENERATED themes: sync-themes.mjs */", "/* END themes */", css);
html = fill(html, "/* GENERATED theme list: sync-themes.mjs */", "/* END theme list */", `var THEMES = ${JSON.stringify(themes)};`);
html = html.replace(/(<[^>]+ data-theme-count>)\d+/g, `$1${themes.length}`);
writeFileSync(page, html);
console.log(`${themes.length} themes, ${(css.length / 1024).toFixed(0)} KB`);
