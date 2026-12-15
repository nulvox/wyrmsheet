import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assets = path.join(root, "docs");
const html = fs.readFileSync(path.join(assets, "index.html"), "utf8");
assert.match(html, /<select id="app-theme-select">/);
assert.equal((html.match(/src="js\/theme\.js"/g) || []).length, 1);
assert.ok(html.indexOf('src="js/theme.js"') < html.indexOf("<body>"), "app palette must be available before first paint");

function makeElement(id) {
    const attributes = new Map(id ? [["data-char-root", id]] : []);
    const listeners = new Map();
    const e = {
        value: "",
        picker: null,
        addEventListener(name, fn) { listeners.set(name, fn); },
        fire(name) { if (listeners.has(name)) listeners.get(name)(); },
        setAttribute(key, value) { attributes.set(key, String(value)); },
        getAttribute(key) { return attributes.get(key) ?? null; },
        removeAttribute(key) { attributes.delete(key); },
        querySelector() { return e.picker; }
    };
    return e;
}

function harness(initial, prefersLight) {
    const storage = new Map(initial === undefined ? [] : [["wyrmsheet_theme", initial]]);
    const app = makeElement();
    const header = makeElement();
    const sheets = [];
    const events = new Map();
    const media = {
        matches: prefersLight,
        addEventListener(_, fn) { this.fire = fn; }
    };
    const ctx = vm.createContext({
        localStorage: {
            getItem: key => storage.get(key) ?? null,
            setItem: (key, value) => storage.set(key, value)
        },
        window: {
            matchMedia(query) { assert.equal(query, "(prefers-color-scheme: light)"); return media; },
            addEventListener: (type, fn) => events.set(type, fn)
        },
        document: {
            documentElement: header,
            getElementById: id => id === "app-theme-select" ? app : null,
            querySelectorAll: () => sheets
        }
    });
    vm.runInContext(fs.readFileSync(path.join(assets, "js/theme.js"), "utf8"), ctx);
    ctx.Theme.applyPageTheme();
    ctx.Theme.init();
    return { app, header, sheets, storage, events, media, theme: ctx.Theme };
}

const h = harness(undefined, true);
assert.equal(h.app.value, "system");
assert.equal(h.header.getAttribute("data-theme"), "light");
h.media.matches = false;
h.media.fire();
assert.equal(h.header.getAttribute("data-theme"), "dark");
h.app.value = "light";
h.app.fire("change");
assert.equal(h.storage.get("wyrmsheet_theme"), "light");
h.media.matches = false;
h.media.fire();
assert.equal(h.header.getAttribute("data-theme"), "light", "manual app choices ignore system changes");
assert.equal(harness(h.storage.get("wyrmsheet_theme"), false).header.getAttribute("data-theme"), "light", "app choice persists across reload");
assert.equal(harness("forest", true).app.value, "dark", "legacy app palette migrates to its light/dark family");

const h1 = makeElement("one");
const h2 = makeElement("two");
const h3 = makeElement("one");
h1.picker = makeElement();
h3.picker = makeElement();
h.sheets.push(h1, h2, h3);
h.theme.applySheetTheme(h2, { id: "two", theme: "light" });
h.theme.updateCharacterSheets({ id: "one", theme: "verdigris" });
assert.equal(h1.getAttribute("data-theme"), "verdigris");
assert.equal(h3.getAttribute("data-theme"), "verdigris", "both views of one sheet update");
assert.equal(h3.picker.value, "verdigris");
assert.equal(h2.getAttribute("data-theme"), "light", "other sheets do not change");
h.theme.updateCharacterSheets({ id: "one", theme: "" });
assert.equal(h1.getAttribute("data-theme"), null, "Use app theme inherits instead of freezing a snapshot");
h.app.value = "dark";
h.app.fire("change");
assert.equal(h.header.getAttribute("data-theme"), "dark");
assert.equal(h2.getAttribute("data-theme"), "light", "dark app does not change an explicit Light sheet");
assert.equal(h1.getAttribute("data-theme"), null);
h.storage.set("wyrmsheet_theme", "system");
h.events.get("storage")({ key: "wyrmsheet_theme" });
assert.equal(h.app.value, "system");

const choices = h.theme.sheetOptions();
assert.equal(choices[0].label, "Use app theme");
assert.equal(choices.length, 17);
assert.equal(new Set(choices.map(x => x.value)).size, choices.length);
assert.equal(choices.find(x => x.value === "bloodmoon").label, "Blood Moon");

const css = fs.readFileSync(path.join(assets, "css/style.css"), "utf8").split("/* Per-sheet theme picker")[0];
const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]+)\}/g)];
function rgb(hex) {
    assert.match(hex, /^#[a-f\d]{6}$/i);
    return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
}
function luminance(hex) {
    return rgb(hex).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
        .reduce((total, v, i) => total + v * [.2126, .7152, .0722][i], 0);
}
function contrast(a, b) {
    const [lo, hi] = [luminance(a), luminance(b)].sort((a, b) => a - b);
    return (hi + .05) / (lo + .05);
}
const backdropPairs = [
    ["text", "bg"], ["text", "section-bg"], ["text", "card-bg"],
    ["text-muted", "bg"], ["text-muted", "section-bg"], ["text-muted", "card-bg"], ["text-muted", "pill-bg"],
    ["section-heading", "section-bg"], ["input-text", "input-bg"], ["on-accent", "accent"],
    ["btn-text", "btn-bg"], ["btn-text", "btn-hover-bg"], ["warning-text", "warning-bg"],
    ["header-text", "header-bg"], ["tab-text", "tab-bg"], ["tab-active-text", "tab-active-bg"],
    ["danger", "section-bg"], ["success", "section-bg"]
];
for (const { value, group } of choices.slice(1)) {
    const vars = new Map();
    let scheme;
    for (const [, selectors, body] of rules) {
        // Deliberately don't let :root fill gaps. Explicit sheet selectors must
        // provide their own tokens even with a different palette on the page.
        if (!selectors.includes('[data-theme="' + value + '"]')) continue;
        for (const [, key, val] of body.matchAll(/--([a-z-]+):\s*(#[a-f\d]{6})\s*;/gi)) vars.set(key, val);
        const colorScheme = body.match(/color-scheme:\s*(dark|light)/);
        if (colorScheme) scheme = colorScheme[1];
    }
    assert.equal(scheme, group.startsWith("Light") ? "light" : "dark", value + " native control color scheme");
    for (const [fg, bg] of backdropPairs) {
        assert.ok(vars.has(fg) && vars.has(bg), value + " is missing sheet CSS tokens for " + fg + "/" + bg);
        const ratio = contrast(vars.get(fg), vars.get(bg));
        assert.ok(ratio >= 4.5, value + " " + fg + " on " + bg + " has only " + ratio.toFixed(2) + ":1 contrast");
    }
}
console.log("Theme controls, inheritance, and text contrast passed for all 16 palettes.");
