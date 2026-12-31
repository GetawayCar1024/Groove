import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const { _messages: messages } = await import("../src/i18n.js");

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const sources = readdirSync(new URL("../src/", import.meta.url))
  .filter(name => name.endsWith(".js") && name !== "i18n.js")
  .map(name => read(`src/${name}`))
  .join("\n");

const html = read("index.html");

test("both languages have the same keys", () => {
  const zh = Object.keys(messages.zh).sort();
  const en = Object.keys(messages.en).sort();

  assert.deepEqual(zh.filter(k => !en.includes(k)), [], "missing in English");
  assert.deepEqual(en.filter(k => !zh.includes(k)), [], "missing in Chinese");
});

test("every key used in the code and the page exists", () => {
  const used = new Set();

  // t("key"), and "key" strings inside t( … ? "a" : "b") conditionals.
  for (const [, call] of sources.matchAll(/\bt\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)) {
    // Skip comparison operands such as `mode === "custom" ? …`.
    for (const [, key] of call.matchAll(/(?<![=!]==\s*)"(\w+)"/g)) used.add(key);
  }

  for (const [, key] of html.matchAll(/data-i18n(?:-placeholder|-title)?="(\w+)"/g)) used.add(key);

  // Keys passed around as values: ["keep", "mergeKeep", "mergeKeepText"].
  for (const [, a, b] of sources.matchAll(/\["(?:keep|overwrite|replace)", "(\w+)", "(\w+)"\]/g)) used.add(a).add(b);

  // Busy labels: withBusyButton(button, "loading", …).
  for (const [, key] of sources.matchAll(/withBusyButton\([^,]+,\s*"(\w+)"/g)) used.add(key);

  // Values that are not message keys.
  for (const ignore of ["href", "noopener"]) used.delete(ignore);

  const missing = [...used].filter(key => !(key in messages.zh)).sort();

  assert.deepEqual(missing, []);
});

test("dynamic key families are complete", () => {
  const families = {
    range: ["short_term", "medium_term", "long_term", "custom"],
    top: ["tracks", "artists", "albums"],
    noun: ["tracks", "artists", "albums"],
    shape: ["classic", "heart", "circle", "diamond", "hexagon"],
    type: ["album", "single", "compilation"]
  };

  for (const [prefix, values] of Object.entries(families)) {
    for (const value of values) {
      assert.ok(`${prefix}_${value}` in messages.zh, `${prefix}_${value}`);
    }
  }
});
