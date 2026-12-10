import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const docsDir = path.join(rootDir, "docs");

if (!globalThis.crypto) {
    globalThis.crypto = crypto.webcrypto;
}

// 1. Syntax-check every JS file in docs/js/
const jsDir = path.join(docsDir, "js");
for (const file of fs.readdirSync(jsDir)) {
    if (!file.endsWith(".js")) continue;
    const fullPath = path.join(jsDir, file);
    const code = fs.readFileSync(fullPath, "utf8");
    new vm.Script(code, { filename: file });
}

// 2. Load ClassCatalogData
const catalogCode = fs.readFileSync(path.join(jsDir, "class-catalog.js"), "utf8");
vm.runInThisContext(catalogCode, { filename: "class-catalog.js" });
if (!globalThis.ClassCatalogData || !globalThis.ClassCatalogData.classes || !globalThis.ClassCatalogData.classes.Monk) {
    throw new Error("ClassCatalogData failed to evaluate");
}

// 3. Boot docs/wasm_exec.js and instantiate docs/main.wasm
const wasmExecCode = fs.readFileSync(path.join(docsDir, "wasm_exec.js"), "utf8");
vm.runInThisContext(wasmExecCode, { filename: "wasm_exec.js" });

const go = new globalThis.Go();
const wasmBytes = fs.readFileSync(path.join(docsDir, "main.wasm"));
const { instance } = await WebAssembly.instantiate(wasmBytes, go.importObject);
go.run(instance);

await new Promise((resolve) => setTimeout(resolve, 20));

for (const fnName of [
    "createCharacter",
    "updateCharacter",
    "importCharacter",
    "exportCharacter",
    "validateCharacter",
    "normalizeClassFeatures",
]) {
    if (typeof globalThis[fnName] !== "function") {
        throw new Error(`Expected WASM global function ${fnName} to be registered`);
    }
}

// 4. Test createCharacter()
const createdEnv = JSON.parse(globalThis.createCharacter());
if (createdEnv.error) {
    throw new Error(`createCharacter returned error: ${createdEnv.error}`);
}
const createdChar = JSON.parse(createdEnv.character);
if (createdChar.level !== 1 || createdChar.abilities.length !== 6 || createdChar.skills.length !== 18) {
    throw new Error(`Unexpected default character from WASM: ${JSON.stringify(createdChar)}`);
}

// 5. Test importCharacter() and normalizeClassFeatures() with a Way of Shadow Monk
const monkMW = JSON.stringify({
    _meta_sheet_data_version: "1",
    name: "Ohm",
    class: "Monk",
    level: "5",
    race: "Human(variant)",
    background: "Haunted One",
    strength: "10",
    dexterity: "18",
    constitution: "14",
    intelligence: "10",
    wisdom: "16",
    charisma: "8",
    caster: "1",
    spell_0_1: "Minor Illusion",
    spell_1_slots: "5",
    spell_1_slots_left: "0",
    spell_2_1: "Silence",
    spell_2_2: "Darkness",
    spell_2_3: "Darkvision",
    spell_2_4: "Pass without Trace",
    spell_2_5: "2 ki/ea",
    spell_3_1: "Stunning strike (1ki)",
    spell_3_2: "Focused Aim (1-3 ki)",
    __txt_other_notes: "# Darkness\nRange: 60 feet\nDuration: Concentration, up to 10 minutes\nMagical darkness.",
    __txt_features_traits: "==Monk: Way of the Shadow (Active)==\n# Flurry of Blows\nSpend 1 ki point.\n# Shadow Arts\nSpend 2 ki points.",
});

const importedEnv = JSON.parse(globalThis.importCharacter(monkMW));
if (importedEnv.error || importedEnv.sourceFormat !== "mythweavers") {
    throw new Error(`importCharacter failed: ${JSON.stringify(importedEnv)}`);
}
const importedMonk = JSON.parse(importedEnv.character);
if (importedMonk.subclass !== "Way of Shadow") {
    throw new Error(`Expected subclass Way of Shadow, got ${importedMonk.subclass}`);
}
if (importedMonk.spellcasting.isCaster) {
    throw new Error("Expected Vancian spellcasting.isCaster to be false for normalized Way of Shadow Monk");
}
if (!importedMonk.classResources || importedMonk.classResources[0].max !== "5" || importedMonk.classResources[0].saveDC !== "14") {
    throw new Error(`Unexpected Ki Points resource: ${JSON.stringify(importedMonk.classResources)}`);
}
if (!importedMonk.classFeatures || importedMonk.classFeatures.length < 7) {
    throw new Error(`Expected classFeatures to be populated, got ${importedMonk.classFeatures?.length}`);
}

// 6. Test normalizeClassFeatures() on a Wyrmsheet JSON that still has Vancian spells on a Monk
importedMonk.spellcasting.isCaster = true;
importedMonk.spellcasting.levels[2].spells = ["Darkness", "Pass without Trace"];
const normEnv = JSON.parse(globalThis.normalizeClassFeatures(JSON.stringify(importedMonk)));
if (normEnv.error) {
    throw new Error(`normalizeClassFeatures failed: ${normEnv.error}`);
}
const normChar = JSON.parse(normEnv.character);
if (normChar.spellcasting.isCaster || normChar.spellcasting.levels[2].spells.length !== 0) {
    throw new Error("normalizeClassFeatures did not clear non-caster Vancian spells");
}

// 7. Test exportCharacter() in both formats
const exportedNative = globalThis.exportCharacter(JSON.stringify(normChar), "wyrmsheet");
if (!JSON.parse(exportedNative).classFeatures) {
    throw new Error("Native export missing classFeatures");
}
const exportedMW = globalThis.exportCharacter(JSON.stringify(normChar), "mythweavers");
if (JSON.parse(exportedMW)._meta_sheet_data_version !== "1") {
    throw new Error("Myth-Weavers export missing _meta_sheet_data_version");
}

// 8. Test CharacterUI DOM rendering & interactive Ki/Resource/Feature actions
class MockElement {
    constructor(tagName) {
        this.tagName = tagName.toUpperCase();
        this.className = "";
        this.textContent = "";
        this.value = "";
        this.type = "";
        this.placeholder = "";
        this.title = "";
        this.disabled = false;
        this.checked = false;
        this.style = {};
        this.attributes = {};
        this.children = [];
        this.parentNode = null;
        this.listeners = {};
        this._innerHTML = "";
    }
    set innerHTML(val) {
        this._innerHTML = val;
        if (val === "") this.children = [];
    }
    get innerHTML() {
        return this._innerHTML;
    }
    get childNodes() {
        return this.children;
    }
    setAttribute(k, v) {
        this.attributes[k] = String(v);
    }
    getAttribute(k) {
        return this.attributes[k];
    }
    appendChild(child) {
        child.parentNode = this;
        this.children.push(child);
        return child;
    }
    remove() {
        if (this.parentNode) {
            const idx = this.parentNode.children.indexOf(this);
            if (idx >= 0) this.parentNode.children.splice(idx, 1);
        }
    }
    addEventListener(evt, fn) {
        if (!this.listeners[evt]) this.listeners[evt] = [];
        this.listeners[evt].push(fn);
    }
    click() {
        for (const fn of this.listeners["click"] || []) {
            fn({ target: this });
        }
    }
    matchesSelector(sel) {
        if (sel.startsWith(".")) {
            const cls = sel.slice(1);
            return (this.className || "").split(/\s+/).includes(cls);
        }
        if (sel.startsWith("[") && sel.endsWith("]")) {
            const inner = sel.slice(1, -1);
            const [attr, rawVal] = inner.split("=");
            const val = rawVal ? rawVal.replace(/^"|"$/g, "") : undefined;
            return val !== undefined ? this.attributes[attr] === val : attr in this.attributes;
        }
        return this.tagName.toLowerCase() === sel.toLowerCase();
    }
    querySelector(sel) {
        for (const ch of this.children) {
            if (ch.matchesSelector(sel)) return ch;
            const found = ch.querySelector(sel);
            if (found) return found;
        }
        return null;
    }
    querySelectorAll(sel, out = []) {
        for (const ch of this.children) {
            if (ch.matchesSelector(sel)) out.push(ch);
            ch.querySelectorAll(sel, out);
        }
        return out;
    }
}

const bodyEl = new MockElement("body");
globalThis.document = {
    activeElement: null,
    body: bodyEl,
    createElement: (tag) => new MockElement(tag),
    querySelector: (sel) => bodyEl.querySelector(sel),
    getElementById: () => bodyEl,
};
globalThis.characters = { [normChar.id]: normChar };
globalThis.Storage = { saveCharacter: () => {} };
globalThis.TabManager = { renameTab: () => {} };
globalThis.Share = { showToast: () => {} };

const charUiCode = fs.readFileSync(path.join(jsDir, "character-ui.js"), "utf8");
vm.runInThisContext(charUiCode, { filename: "character-ui.js" });

const container = new MockElement("div");
bodyEl.appendChild(container);
normChar.classResources[0].current = "5";
globalThis.CharacterUI.renderCharacterSheetInto(normChar, container);

const metricCards = container.querySelectorAll(".class-metric-card");
if (metricCards.length < 5) {
    throw new Error(`Expected at least 5 Monk class metric cards, got ${metricCards.length}`);
}
const pips = container.querySelectorAll(".resource-pip");
if (pips.length !== 5) {
    throw new Error(`Expected 5 Ki Point pips, got ${pips.length}`);
}
const featureCards = container.querySelectorAll(".class-feature-card");
if (featureCards.length < 7) {
    throw new Error(`Expected at least 7 rendered class feature cards, got ${featureCards.length}`);
}

// Click a "Spend 2 Ki" button on a Shadow Arts spell feature and verify Ki drops from 5 to 3
const spendBtns = container.querySelectorAll(".btn-spend-resource");
const spend2Btn = spendBtns.find((b) => b.textContent.includes("2 Ki"));
if (!spend2Btn) {
    throw new Error("Could not find 'Spend 2 Ki' button on rendered Shadow Arts feature cards");
}
spend2Btn.click();
if (normChar.classResources[0].current !== "3") {
    throw new Error(`Expected Ki Points current to drop to 3 after spending 2 Ki, got ${normChar.classResources[0].current}`);
}

// Click "Short Rest" button and verify Ki restores to 5
const allBtns = container.querySelectorAll("button");
const shortRestBtn = allBtns.find((b) => b.textContent.includes("Short Rest"));
if (!shortRestBtn) {
    throw new Error("Could not find Short Rest button");
}
shortRestBtn.click();
if (normChar.classResources[0].current !== "5") {
    throw new Error(`Expected Ki Points to restore to 5 after Short Rest, got ${normChar.classResources[0].current}`);
}

console.log("WASM runtime, JS syntax & CharacterUI DOM integration test passed");
process.exit(0);
