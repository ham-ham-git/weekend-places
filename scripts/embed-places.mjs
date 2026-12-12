import { readFile, writeFile } from "node:fs/promises";

const dataPath = new URL("../data/places.json", import.meta.url);
const htmlPath = new URL("../index.html", import.meta.url);
const snapshot = /(<script type="application\/json" id="places-data">)[\s\S]*?(<\/script>)/;

const data = JSON.parse(await readFile(dataPath, "utf8"));
const html = await readFile(htmlPath, "utf8");
if (!snapshot.test(html)) throw new Error("Missing places-data script in index.html");

const safeJson = JSON.stringify(data, null, 2).replaceAll("<", "\\u003c");
const updated = html.replace(snapshot, (_, start, end) => `${start}\n${safeJson}\n  ${end}`);
if (updated !== html) await writeFile(htmlPath, updated, "utf8");
