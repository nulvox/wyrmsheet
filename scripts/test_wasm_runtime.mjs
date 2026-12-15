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
    "parseMythWeaversURL",
]) {
    if (typeof globalThis[fnName] !== "function") {
        throw new Error(`Expected WASM global function ${fnName} to be registered`);
    }
}

// Verify parseMythWeaversURL WASM export
const parsedUrlRes = JSON.parse(globalThis.parseMythWeaversURL("https://www.myth-weavers.com/sheets/?id=2530223"));
if (parsedUrlRes.sheetId !== "2530223" || parsedUrlRes.apiUrl !== "https://www.myth-weavers.com/api/sheets/2530223/data") {
    throw new Error(`Unexpected parseMythWeaversURL result: ${JSON.stringify(parsedUrlRes)}`);
}
const badUrlRes = JSON.parse(globalThis.parseMythWeaversURL("https://example.com/?id=2530223"));
if (!badUrlRes.error) {
    throw new Error("Expected parseMythWeaversURL to reject non-myth-weavers host");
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

// Foundry Actor interchange through the same WASM entry points the file picker uses.
const foundryFixture = {
    name: "Foundry Fixture", type: "character", _stats: { systemId: "dnd5e", systemVersion: "6.1.2" },
    system: { attributes: { hp: { value: 11, max: 20 } } }, items: [],
    prototypeToken: { texture: { src: "token.webp" } }, effects: [{ name: "Preserve" }]
};
const foundryEnv = JSON.parse(globalThis.importCharacter(JSON.stringify(foundryFixture)));
if (foundryEnv.error || foundryEnv.sourceFormat !== "foundry") throw new Error("Actor import was not recognized");
const foundryChar = JSON.parse(foundryEnv.character);
if (foundryChar.hp !== "11") throw new Error("Expected Actor HP to import");
foundryChar.hp = "13";
const foundryEdited = JSON.parse(globalThis.exportCharacter(JSON.stringify(foundryChar), "foundry"));
if (foundryEdited.system.attributes.hp.value !== 13 || foundryEdited.prototypeToken.texture.src !== "token.webp" ||
    foundryEdited.effects[0].name !== "Preserve") throw new Error("Actor update lost payload fields");

// The same compiled WASM used by the UI preserves separate lists and native IDs.
const containerActor = {
    name: "Cargo fixture", type: "vehicle", _stats: { systemId: "dnd5e" }, system: {},
    items: [
        { _id: "Container0000001", name: "Cart chest", type: "container",
          system: { currency: { gp: 4 }, properties: ["weightlessContents"], weight: { value: 2, units: "lb" } } },
        { _id: "Contained0000001", name: "Rope", type: "loot",
          system: { container: "Container0000001", weight: { value: 5, units: "lb" }, quantity: 1 } }
    ]
};
const cargo = JSON.parse(JSON.parse(globalThis.importCharacter(JSON.stringify(containerActor))).character);
if (cargo.equipment.length !== 0 || cargo.inventories.length !== 1 || cargo.inventories[0].items[0].name !== "Rope" ||
    cargo.inventories[0].currency.gp !== "4" || cargo.inventories[0].countsTowardEncumbrance) {
    throw new Error("Actor containers did not project through the WASM file importer");
}
cargo.equipment.push(cargo.inventories[0].items.pop());
const cargoMoved = JSON.parse(globalThis.exportCharacter(JSON.stringify(cargo), "foundry"));
if (cargoMoved.items[1].system.container !== null || cargoMoved.items[0].system.currency.gp !== 4 ||
    cargoMoved.items[1]._id !== "Contained0000001") throw new Error("WASM export did not retain the moved child identity");

// 4b. Test additional inventories & encumbrance weighting through updateCharacter()
const invChar = JSON.parse(createdEnv.character);
invChar.equipment = [{ name: "Longsword", weight: "3" }];
invChar.inventories = [
    { title: "Backpack", countsTowardEncumbrance: true, items: [{ name: "Rope", weight: "5" }, { name: "Torch", weight: "1" }] },
    { title: "Cart", countsTowardEncumbrance: false, currency: { gp: "25" }, items: [{ name: "Chest of coins", weight: "10" }] }
];
const invEnv = JSON.parse(globalThis.updateCharacter(JSON.stringify(invChar)));
if (invEnv.error) {
    throw new Error(`updateCharacter failed: ${invEnv.error}`);
}
if (invEnv.computed.totalWeight !== 9) {
    throw new Error(`Expected totalWeight 9 (3 worn + 6 backpack, cart excluded), got ${invEnv.computed.totalWeight}`);
}
if (!invEnv.computed.inventoryWeights || invEnv.computed.inventoryWeights.length !== 2 ||
    invEnv.computed.inventoryWeights[0] !== 6 || invEnv.computed.inventoryWeights[1] !== 10) {
    throw new Error(`Unexpected inventoryWeights: ${JSON.stringify(invEnv.computed.inventoryWeights)}`);
}
const invChar2 = JSON.parse(invEnv.character);
invChar2.inventories[0].countsTowardEncumbrance = false;
const invEnv2 = JSON.parse(globalThis.updateCharacter(JSON.stringify(invChar2)));
if (invEnv2.computed.totalWeight !== 3) {
    throw new Error(`Expected totalWeight 3 after untoggling backpack, got ${invEnv2.computed.totalWeight}`);
}
if (invEnv2.computed.inventoryWeights[0] !== 6) {
    throw new Error("inventoryWeights should report raw weight regardless of encumbrance toggle");
}

// 4c. Test hit dice pools migration & summary sync through updateCharacter()
const hdChar = JSON.parse(createdEnv.character);
hdChar.hitDice = "5/5d8";
hdChar.level = 5;
const hdEnv = JSON.parse(globalThis.updateCharacter(JSON.stringify(hdChar)));
if (hdEnv.error) {
    throw new Error(`updateCharacter failed: ${hdEnv.error}`);
}
const hd = JSON.parse(hdEnv.character);
if (!hd.hitDicePools || hd.hitDicePools.length !== 1 ||
    hd.hitDicePools[0].die !== "d8" || hd.hitDicePools[0].max !== 5 || hd.hitDicePools[0].current !== 5) {
    throw new Error(`Expected migrated d8 pool 5/5, got ${JSON.stringify(hd.hitDicePools)}`);
}
if (hd.hitDice !== "5/5d8") {
    throw new Error(`Expected legacy summary "5/5d8", got ${JSON.stringify(hd.hitDice)}`);
}

// Mixed multiclass pools are preserved and the summary stays in sync
hd.hitDicePools = [{ die: "d8", current: 3, max: 5 }, { die: "d10", current: 2, max: 3 }];
const hdEnv2 = JSON.parse(globalThis.updateCharacter(JSON.stringify(hd)));
const hd2 = JSON.parse(hdEnv2.character);
if (hd2.hitDice !== "3/5d8 / 2/3d10") {
    throw new Error(`Expected summary "3/5d8 / 2/3d10", got ${JSON.stringify(hd2.hitDice)}`);
}
if (!(hdEnv2.warnings || []).some((w) => w.includes("Total hit dice (8) differs from character level (5)"))) {
    throw new Error(`Expected hit-dice level mismatch warning, got ${JSON.stringify(hdEnv2.warnings)}`);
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
    removeAttribute(k) {
        delete this.attributes[k];
    }
    appendChild(child) {
        child.parentNode = this;
        this.children.push(child);
        return child;
    }
    replaceChild(newChild, oldChild) {
        const idx = this.children.indexOf(oldChild);
        if (idx >= 0) {
            newChild.parentNode = this;
            oldChild.parentNode = null;
            this.children[idx] = newChild;
        }
        return oldChild;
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
        if (sel.startsWith("#")) {
            return this.id === sel.slice(1);
        }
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
const docListeners = {};
globalThis.document = {
    activeElement: null,
    body: bodyEl,
    createElement: (tag) => new MockElement(tag),
    querySelector: (sel) => bodyEl.querySelector(sel),
    getElementById: (id) => bodyEl.querySelector("#" + id),
    addEventListener: (evt, fn) => {
        if (!docListeners[evt]) docListeners[evt] = [];
        docListeners[evt].push(fn);
    },
    removeEventListener: (evt, fn) => {
        if (!docListeners[evt]) return;
        docListeners[evt] = docListeners[evt].filter((f) => f !== fn);
    },
};
globalThis.characters = { [normChar.id]: normChar };
globalThis.Storage = { saveCharacter: () => {} };
globalThis.TabManager = { renameTab: () => {} };
globalThis.Share = { showToast: () => {} };

const themeCode = fs.readFileSync(path.join(jsDir, "theme.js"), "utf8");
vm.runInThisContext(themeCode, { filename: "theme.js" });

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

// 8b. Test the hit dice tracker card: Spend consumes a die, Long Rest restores all pools
// (hd2 shares its id with other tests that re-parse createdEnv.character, so
// give it a unique id to avoid data-char-root collisions in the mock document)
hd2.id = "hit-dice-ui-test";
globalThis.characters[hd2.id] = hd2;
const hdContainer = new MockElement("div");
bodyEl.appendChild(hdContainer);
globalThis.CharacterUI.renderCharacterSheetInto(hd2, hdContainer);
const hdRows = hdContainer.querySelectorAll(".hit-dice-row");
if (hdRows.length !== 2) {
    throw new Error(`Expected 2 hit dice pool rows, got ${hdRows.length}`);
}
const hdSpendBtns = hdContainer.querySelectorAll(".hit-dice-spend");
if (hdSpendBtns.length !== 2) {
    throw new Error(`Expected 2 hit dice Spend buttons, got ${hdSpendBtns.length}`);
}
hdSpendBtns[0].click();
if (hd2.hitDicePools[0].current !== 2) {
    throw new Error(`Expected d8 pool to drop to 2 after spending, got ${hd2.hitDicePools[0].current}`);
}
if (hd2.hitDice !== "2/5d8 / 2/3d10") {
    throw new Error(`Expected summary "2/5d8 / 2/3d10" after spend, got ${JSON.stringify(hd2.hitDice)}`);
}
const hdLongRestBtns = hdContainer.querySelectorAll(".hit-dice-longrest");
if (hdLongRestBtns.length !== 1) {
    throw new Error(`Expected 1 hit dice Long Rest button, got ${hdLongRestBtns.length}`);
}
hdLongRestBtns[0].click();
if (hd2.hitDicePools[0].current !== 5 || hd2.hitDicePools[1].current !== 3) {
    throw new Error(`Expected all pools restored after Long Rest, got ${JSON.stringify(hd2.hitDicePools)}`);
}
if (hd2.hitDice !== "5/5d8 / 3/3d10") {
    throw new Error(`Expected summary "5/5d8 / 3/3d10" after Long Rest, got ${JSON.stringify(hd2.hitDice)}`);
}

// 8c. Test the class levels bar: rows, steppers, derived total level
const clChar = JSON.parse(createdEnv.character);
clChar.id = "class-levels-ui-test";
globalThis.characters[clChar.id] = clChar;
const clContainer = new MockElement("div");
bodyEl.appendChild(clContainer);
globalThis.CharacterUI.renderCharacterSheetInto(clChar, clContainer);
if (clChar.classLevels && clChar.classLevels.length !== 0) {
    throw new Error(`Expected no class level rows initially, got ${JSON.stringify(clChar.classLevels)}`);
}
const findClassBtn = (text) => clContainer.querySelectorAll("button").find((b) => b.textContent.includes(text));
const addClassBtn = findClassBtn("+ New Class");
if (!addClassBtn) {
    throw new Error("Could not find '+ New Class' button");
}
addClassBtn.click();
let nameInputs = clContainer.querySelectorAll(".class-level-name");
if (nameInputs.length !== 1) {
    throw new Error(`Expected 1 class name input after adding a row, got ${nameInputs.length}`);
}
nameInputs[0].value = "Fighter";
for (const fn of nameInputs[0].listeners["input"] || []) fn();
if (clChar.classLevels[0].name !== "Fighter") {
    throw new Error(`Expected class name to persist, got ${JSON.stringify(clChar.classLevels)}`);
}
// Naming a row after a known class auto-creates its hit dice pool (Fighter -> d10).
const findPool = (char, die) => (char.hitDicePools || []).find((p) => p.die === die);
if (!findPool(clChar, "d10") || findPool(clChar, "d10").max !== 1) {
    throw new Error(`Expected a d10 pool after naming a Fighter row, got ${JSON.stringify(clChar.hitDicePools)}`);
}
const plusBtn = () => clContainer.querySelectorAll(".class-level-adjust").find((b) => b.textContent === "+");
plusBtn().click();
plusBtn().click();
if (clChar.classLevels[0].levels !== 3) {
    throw new Error(`Expected Fighter levels 3 after two + clicks, got ${clChar.classLevels[0].levels}`);
}
if (clChar.level !== 3) {
    throw new Error(`Expected derived level 3, got ${clChar.level}`);
}
if (findPool(clChar, "d10").max !== 3) {
    throw new Error(`Expected d10 pool max 3 after leveling Fighter, got ${JSON.stringify(clChar.hitDicePools)}`);
}
findClassBtn("+ New Class").click();
nameInputs = clContainer.querySelectorAll(".class-level-name");
if (nameInputs.length !== 2) {
    throw new Error(`Expected 2 class name inputs after second row, got ${nameInputs.length}`);
}
nameInputs[1].value = "Rogue";
for (const fn of nameInputs[1].listeners["input"] || []) fn();
if (!findPool(clChar, "d8") || findPool(clChar, "d8").max !== 1) {
    throw new Error(`Expected a d8 pool after naming a Rogue row, got ${JSON.stringify(clChar.hitDicePools)}`);
}
const minusBtns = () => clContainer.querySelectorAll(".class-level-adjust").filter((b) => b.textContent === "\u2212");
if (minusBtns().length !== 2) {
    throw new Error(`Expected 2 minus buttons, got ${minusBtns().length}`);
}
// Rogue row starts at 1 level; the first "+" stepper bumps Fighter to 4, so the
// derived level must be 5 (Fighter 4 + Rogue 1)
plusBtn().click();
if (clChar.level !== 5) {
    throw new Error(`Expected derived level 5 (Fighter 4 + Rogue 1), got ${clChar.level}`);
}
if (findPool(clChar, "d10").max !== 4) {
    throw new Error(`Expected d10 pool max 4 after leveling Fighter, got ${JSON.stringify(clChar.hitDicePools)}`);
}
if (findPool(clChar, "d8").max !== 1) {
    throw new Error(`Expected d8 pool max 1 (Rogue still 1 level), got ${JSON.stringify(clChar.hitDicePools)}`);
}
if (clChar.hitDice !== "4/4d10 / 1/1d8") {
    throw new Error(`Expected hit dice summary "4/4d10 / 1/1d8", got ${JSON.stringify(clChar.hitDice)}`);
}
if (clContainer.querySelectorAll(".hit-dice-row").length !== 2) {
    throw new Error(`Expected 2 hit dice pool rows in the bar, got ${clContainer.querySelectorAll(".hit-dice-row").length}`);
}
const clTotalBadge = clContainer.querySelectorAll(".class-level-total")[0];
if (!clTotalBadge || clTotalBadge.textContent !== "Total 5") {
    throw new Error(`Expected total badge 'Total 5', got ${clTotalBadge && clTotalBadge.textContent}`);
}
// Identity Level input must be disabled while rows are tracked
const levelWrap = clContainer.querySelectorAll(".field-level")[0];
const levelInput = levelWrap && levelWrap.querySelectorAll("input")[0];
if (!levelInput || !levelInput.disabled) {
    throw new Error("Expected identity Level input to be disabled when class rows exist");
}
// Removing all rows returns to legacy mode
const removeBtns = () => clContainer.querySelectorAll(".class-level-remove");
removeBtns()[0].click();
removeBtns()[0].click();
if (clChar.classLevels && clChar.classLevels.length !== 0) {
    throw new Error(`Expected all class rows removed, got ${JSON.stringify(clChar.classLevels)}`);
}
// Legacy mode: clearing rows leaves the auto-synced pools untouched (manual control).
if (clChar.hitDicePools.length !== 2) {
    throw new Error(`Expected pools to survive row removal, got ${JSON.stringify(clChar.hitDicePools)}`);
}
const levelWrapAfter = clContainer.querySelectorAll(".field-level")[0];
const levelInputAfter = levelWrapAfter && levelWrapAfter.querySelectorAll("input")[0];
if (levelInputAfter && levelInputAfter.disabled) {
    throw new Error("Expected identity Level input to be re-enabled after clearing rows");
}

// 8d. Test the subclass dropdown: a known class renders a <select> of official subclasses
const subChar = JSON.parse(createdEnv.character);
subChar.id = "subclass-dropdown-test";
subChar.class = "Monk";
globalThis.characters[subChar.id] = subChar;
const subContainer = new MockElement("div");
bodyEl.appendChild(subContainer);
globalThis.CharacterUI.renderCharacterSheetInto(subChar, subContainer);
const subWrap = subContainer.querySelectorAll(".field-subclass")[0];
const subSelect = subWrap && subWrap.querySelectorAll("select")[0];
if (!subSelect) {
    throw new Error("Expected subclass field to render as a <select> for a known class");
}
const subOptions = subSelect.querySelectorAll("option").map((o) => o.value);
if (subOptions[0] !== "") {
    throw new Error(`Expected empty placeholder option first, got ${JSON.stringify(subOptions[0])}`);
}
if (!subOptions.includes("Way of Shadow") || !subOptions.includes("Way of the Open Hand")) {
    throw new Error(`Expected official Monk subclasses in dropdown, got ${JSON.stringify(subOptions)}`);
}
subSelect.value = "Way of Shadow";
for (const fn of subSelect.listeners["change"] || []) fn();
if (subChar.subclass !== "Way of Shadow") {
    throw new Error(`Expected subclass to persist via dropdown, got ${JSON.stringify(subChar.subclass)}`);
}

// A custom/homebrew subclass value is preserved as a selectable option.
const brewChar = JSON.parse(createdEnv.character);
brewChar.id = "subclass-homebrew-test";
brewChar.class = "Monk";
brewChar.subclass = "Way of the Mystic"
globalThis.characters[brewChar.id] = brewChar;
const brewContainer = new MockElement("div");
bodyEl.appendChild(brewContainer);
globalThis.CharacterUI.renderCharacterSheetInto(brewChar, brewContainer);
const brewWrap = brewContainer.querySelectorAll(".field-subclass")[0];
const brewSelect = brewWrap && brewWrap.querySelectorAll("select")[0];
if (!brewSelect) {
    throw new Error("Expected homebrew subclass field to render as a <select>");
}
const brewOptions = brewSelect.querySelectorAll("option").map((o) => o.value);
if (!brewOptions.includes("Way of the Mystic")) {
    throw new Error(`Expected homebrew subclass to be preserved as an option, got ${JSON.stringify(brewOptions)}`);
}
if (brewSelect.value !== "Way of the Mystic") {
    throw new Error(`Expected homebrew subclass to be preselected, got ${JSON.stringify(brewSelect.value)}`);
}

// 9. Test ImportExport.openMythWeaversURLModal (1-click local fetch, CORS static fallback, and Escape abort)
MockElement.prototype.focus = function () {
    globalThis.document.activeElement = this;
};

const importExportCode = fs.readFileSync(path.join(jsDir, "import-export.js"), "utf8");
vm.runInThisContext(importExportCode, { filename: "import-export.js" });

// 9a. Test 1-click fetch via local /api/mythweavers/2530223 endpoint
let modalImportedChar = null;
globalThis.fetch = async (url) => {
    if (url === "api/mythweavers/2530223") {
        return {
            ok: true,
            status: 200,
            headers: { get: () => "application/json; charset=utf-8" },
            text: async () => monkMW,
        };
    }
    throw new TypeError("NetworkError");
};

globalThis.ImportExport.openMythWeaversURLModal((ch) => {
    modalImportedChar = ch;
});
let urlInput = globalThis.document.getElementById("mw-url-input");
let submitBtn = globalThis.document.getElementById("mw-url-submit-btn");
if (!urlInput || !submitBtn) {
    throw new Error("Myth-Weavers URL modal did not render input and submit button");
}
urlInput.value = "https://www.myth-weavers.com/sheets/?id=2530223";
submitBtn.click();
await new Promise((resolve) => setTimeout(resolve, 25));

if (!modalImportedChar || modalImportedChar.name !== "Ohm" || modalImportedChar.subclass !== "Way of Shadow") {
    throw new Error(`Expected 1-click URL modal import to yield Ohm (Way of Shadow), got ${JSON.stringify(modalImportedChar)}`);
}
if (globalThis.document.getElementById("mw-url-modal-backdrop") !== null) {
    throw new Error("Expected URL modal to close automatically after successful import");
}

// 9b. Test static-host CORS fallback + raw /api/sheets/<id>/data envelope paste import
let fallbackImportedChar = null;
globalThis.fetch = async (url) => {
    if (url.startsWith("api/mythweavers/")) {
        // Simulate static GitHub Pages 404 HTML response
        return {
            ok: false,
            status: 404,
            headers: { get: () => "text/html" },
            text: async () => "<!DOCTYPE html><title>404</title>",
        };
    }
    // Simulate cross-origin TypeError from Myth-Weavers CORS block
    throw new TypeError("Failed to fetch");
};

globalThis.ImportExport.openMythWeaversURLModal((ch) => {
    fallbackImportedChar = ch;
});
urlInput = globalThis.document.getElementById("mw-url-input");
submitBtn = globalThis.document.getElementById("mw-url-submit-btn");
urlInput.value = "https://www.myth-weavers.com/sheets/?id=2530223";
submitBtn.click();
await new Promise((resolve) => setTimeout(resolve, 25));

const modalEl = globalThis.document.getElementById("mw-url-modal-backdrop");
const pasteTextarea = modalEl && modalEl.querySelector(".fallback-paste-textarea");
if (!pasteTextarea) {
    throw new Error("Expected static-host CORS fallback panel & paste textarea to appear");
}
const apiEnvelopePayload = JSON.stringify({
    data: {
        id: "23c7ad1d-98ab-4983-b173-68582f853fe6",
        legacy_id: 2530223,
        name: "Ohm",
        sheet_template: { name: "Dungeons & Dragons 5e", path: "dnd5e" },
        sheet_data: JSON.parse(monkMW),
    },
    can_view: true,
});
for (const fn of pasteTextarea.listeners["paste"] || []) {
    fn({
        clipboardData: { getData: () => apiEnvelopePayload },
        preventDefault: () => {},
    });
}
if (!fallbackImportedChar || fallbackImportedChar.name !== "Ohm") {
    throw new Error("Expected pasting /api/sheets/2530223/data envelope in fallback panel to import Ohm");
}

// 9c. Test interleaved Escape while fetch is in flight
let lateImportTriggered = false;
globalThis.fetch = (_url, opts) =>
    new Promise((resolve, reject) => {
        if (opts && opts.signal) {
            opts.signal.addEventListener("abort", () => reject(new Error("Aborted")));
        }
        setTimeout(() => {
            resolve({
                ok: true,
                status: 200,
                headers: { get: () => "application/json" },
                text: async () => monkMW,
            });
        }, 40);
    });

globalThis.ImportExport.openMythWeaversURLModal(() => {
    lateImportTriggered = true;
});
urlInput = globalThis.document.getElementById("mw-url-input");
submitBtn = globalThis.document.getElementById("mw-url-submit-btn");
urlInput.value = "2530223";
submitBtn.click();
for (const fn of docListeners["keydown"] || []) {
    fn({ key: "Escape" });
}
await new Promise((resolve) => setTimeout(resolve, 60));
if (lateImportTriggered) {
    throw new Error("Expected closing modal with Escape to abort in-flight fetch without importing");
}

// 10. Verify all 4 saved character JSON files render and interact cleanly in CharacterUI,
// including TCE optional feature toggle and player-choice selectors.
let tceFlag = false;
globalThis.TceOptions = {
    isEnabled: () => tceFlag,
    set: (v) => { tceFlag = !!v; },
    toggle: () => { tceFlag = !tceFlag; },
};

for (const savedFile of [
    "Dima_Brokovich.wyrmsheet.json",
    "Frederick.wyrmsheet.json",
    "Kriegar.wyrmsheet.json",
    "Ohm.wyrmsheet.json",
]) {
    const rawSaved = fs.readFileSync(path.join(rootDir, "testdata", savedFile), "utf8");
    const envSaved = JSON.parse(globalThis.updateCharacter(rawSaved));
    if (envSaved.error) {
        throw new Error(`${savedFile} updateCharacter failed: ${envSaved.error}`);
    }
    const ch = JSON.parse(envSaved.character);
    globalThis.characters[ch.id] = ch;
    const savedContainer = new MockElement("div");

    // 10a. Render with TCE Options OFF: verify TCE GM optional features (e.g. Martial Versatility, Cantrip Versatility, Focused Aim) are hidden
    tceFlag = false;
    globalThis.CharacterUI.renderCharacterSheetInto(ch, savedContainer, envSaved);
    const renderedFeatsOff = savedContainer.querySelectorAll(".class-feature-card");
    if (renderedFeatsOff.length < 5) {
        throw new Error(`Expected ${savedFile} to render at least 5 feature cards, got ${renderedFeatsOff.length}`);
    }
    for (const card of renderedFeatsOff) {
        const titleBtn = card.querySelector(".feature-toggle-btn");
        const titleText = titleBtn ? titleBtn.children.map((c) => c.textContent).join("") : "";
        if (titleText.includes("Versatility") || titleText.includes("Harness Divine Power") || titleText.includes("Focused Aim")) {
            throw new Error(`Expected TCE optional feature "${titleText}" to be hidden when TCE Options are Off in ${savedFile}`);
        }
    }

    // 10b. Render with TCE Options ON: verify TCE optional features appear on Frederick, Kriegar, and Ohm
    tceFlag = true;
    globalThis.CharacterUI.renderCharacterSheetInto(ch, savedContainer, envSaved);
    const renderedFeatsOn = savedContainer.querySelectorAll(".class-feature-card");
    if (savedFile !== "Dima_Brokovich.wyrmsheet.json" && renderedFeatsOn.length <= renderedFeatsOff.length) {
        throw new Error(`Expected ${savedFile} to show additional TCE optional features when TCE Options are On (${renderedFeatsOff.length} -> ${renderedFeatsOn.length})`);
    }

    // 10c. Verify Kriegar's Arcane Archer Lore choice selector records Prestidigitation and can switch to Druidcraft without putting both on the sheet
    if (savedFile === "Kriegar.wyrmsheet.json") {
        const hasDruidcraft = ch.classFeatures.some((f) => f.name.toLowerCase().includes("druidcraft"));
        const hasPrestidigitation = ch.classFeatures.some((f) => f.name.toLowerCase().includes("prestidigitation"));
        if (hasDruidcraft || !hasPrestidigitation) {
            throw new Error(`Expected Kriegar to have Prestidigitation and NOT Druidcraft, got druidcraft=${hasDruidcraft} prest=${hasPrestidigitation}`);
        }
        const choiceSelects = savedContainer.querySelectorAll(".feature-choice-select");
        if (choiceSelects.length < 4) {
            throw new Error(`Expected Kriegar to render choice selects for Fighting Style, Arcane Archer Lore, Arcane Shot, and Magic Initiate, got ${choiceSelects.length}`);
        }
        const miFeat = ch.classFeatures.find((f) => f.name === "Magic Initiate");
        if (!miFeat || !miFeat.selectedChoices || miFeat.selectedChoices.length !== 3) {
            throw new Error(`Expected Kriegar's Magic Initiate feat to surface 3 selected spells, got ${JSON.stringify(miFeat)}`);
        }
    }

    // 10d. Verify Human (Variant) characters (Dima, Frederick, Ohm) have "Variant Human: Feat" selected and feat sub-choices surfaced
    if (savedFile !== "Kriegar.wyrmsheet.json") {
        const vhFeat = ch.classFeatures.find((f) => f.name === "Variant Human: Feat");
        if (!vhFeat || !vhFeat.selectedChoices || vhFeat.selectedChoices.length === 0) {
            throw new Error(`Expected ${savedFile} to have 'Variant Human: Feat' with a recorded feat selection, got ${JSON.stringify(vhFeat)}`);
        }
    }
    if (savedFile === "Dima_Brokovich.wyrmsheet.json") {
        const ftFeat = ch.classFeatures.find((f) => f.name === "Fey Touched");
        if (!ftFeat || !ftFeat.selectedChoices || ftFeat.selectedChoices[0] !== "Hex") {
            throw new Error(`Expected Dima's Fey Touched feat to record selected spell 'Hex', got ${JSON.stringify(ftFeat)}`);
        }
        const hasDevilsSightCard = ch.classFeatures.some((f) => f.name === "Invocation: Devil's Sight");
        if (!hasDevilsSightCard) {
            throw new Error("Expected Dima's Eldritch Adept feat choice to surface 'Invocation: Devil's Sight' card");
        }
    }
    if (savedFile === "Ohm.wyrmsheet.json") {
        const hasDevilsSightCard = ch.classFeatures.some((f) => f.name === "Invocation: Devil's Sight");
        if (!hasDevilsSightCard) {
            throw new Error("Expected Ohm's Eldritch Adept feat choice to surface 'Invocation: Devil's Sight' card");
        }
    }
}

// 8d. Test Additional Inventories UI: add inventory, add items, toggle encumbrance, live weight badges
const invUiChar = JSON.parse(createdEnv.character);
invUiChar.equipment = [{ name: "Longsword", weight: "3" }];
globalThis.characters[invUiChar.id] = invUiChar;
const invContainer = new MockElement("div");
bodyEl.appendChild(invContainer);
globalThis.CharacterUI.renderCharacterSheetInto(invUiChar, invContainer);

function clickButtonIn(scope, text) {
    const btn = scope.querySelectorAll("button").find((b) => b.textContent === text);
    if (!btn) {
        throw new Error(`Could not find button '${text}' in scope`);
    }
    btn.click();
}

clickButtonIn(invContainer, "+ Add Inventory"); // full re-render with one empty inventory
if (!invUiChar.inventories || invUiChar.inventories.length !== 1) {
    throw new Error("Expected 1 inventory after clicking '+ Add Inventory'");
}

// Fill in the title via the input listener
let invTitle = invContainer.querySelectorAll(".extra-inventory-title")[0];
if (!invTitle) {
    throw new Error("Expected extra inventory title input to render");
}
invTitle.value = "Backpack";
for (const fn of invTitle.listeners["input"] || []) {
    fn();
}
if (invUiChar.inventories[0].title !== "Backpack") {
    throw new Error(`Expected inventory title to persist, got ${invUiChar.inventories[0].title}`);
}

// Add two item rows inside the inventory
const invWrap = () => invContainer.querySelectorAll(".extra-inventory")[0];
clickButtonIn(invWrap(), "+ Add Item");
clickButtonIn(invWrap(), "+ Add Item");
if (!invUiChar.inventories[0].items || invUiChar.inventories[0].items.length !== 2) {
    throw new Error(`Expected 2 inventory items, got ${invUiChar.inventories[0].items?.length}`);
}

// Set weights (5 and 1) on the inventory item rows and check the live badges
let invWeightInputs = invWrap().querySelectorAll(".tabular-list")[0].querySelectorAll("input")
    .filter((i) => i.placeholder === "0");
if (invWeightInputs.length !== 2) {
    throw new Error(`Expected 2 weight inputs inside the inventory item table, got ${invWeightInputs.length}`);
}
for (const [n, w] of invWeightInputs.entries()) {
    w.value = n === 0 ? "5" : "1";
    for (const fn of w.listeners["input"] || []) {
        fn();
    }
}
let invBadge = invWrap().querySelector('[data-inv-weight="0"]');
if (!invBadge || invBadge.textContent !== "6 lbs") {
    throw new Error(`Expected per-inventory weight badge to read '6 lbs', got ${invBadge && invBadge.textContent}`);
}
let totalBadge = invContainer.querySelector('[data-computed="total-weight"]');
if (!totalBadge || !totalBadge.textContent.startsWith("9 /")) {
    throw new Error(`Expected total-weight badge to include backpack (3 worn + 6), got ${totalBadge && totalBadge.textContent}`);
}

// Untoggling encumbrance must remove the weight from the total but keep the raw badge
const encWrap = invWrap().querySelectorAll(".encumber-toggle")[0];
if (!encWrap) {
    throw new Error("Expected encumbrance checkbox to render");
}
const encCb = encWrap.querySelectorAll("input")[0];
if (!encCb) {
    throw new Error("Expected encumbrance checkbox input element");
}
encCb.checked = false;
for (const fn of encCb.listeners["change"] || []) {
    fn();
}
totalBadge = invContainer.querySelector('[data-computed="total-weight"]');
if (!totalBadge || !totalBadge.textContent.startsWith("3 /")) {
    throw new Error(`Expected total-weight badge to drop back to worn-only (3), got ${totalBadge && totalBadge.textContent}`);
}
invBadge = invWrap().querySelector('[data-inv-weight="0"]');
if (!invBadge || invBadge.textContent !== "6 lbs") {
    throw new Error(`Expected per-inventory weight badge to keep raw weight, got ${invBadge && invBadge.textContent}`);
}

// Remove one inventory item row (2 -> 1), then the whole inventory (1 -> 0)
clickButtonIn(invWrap().querySelectorAll(".tabular-list")[0], "\u00d7");
if (invUiChar.inventories[0].items.length !== 1) {
    throw new Error(`Expected 1 inventory item after row removal, got ${invUiChar.inventories[0].items.length}`);
}
invBadge = invWrap().querySelector('[data-inv-weight="0"]');
if (!invBadge || invBadge.textContent !== "1 lbs") {
    throw new Error(`Expected badge to show 1 lbs after row removal, got ${invBadge && invBadge.textContent}`);
}
clickButtonIn(invWrap(), "\u00d7"); // removes the whole inventory
if (invUiChar.inventories.length !== 0) {
    throw new Error(`Expected 0 inventories after removal, got ${invUiChar.inventories.length}`);
}
totalBadge = invContainer.querySelector('[data-computed="total-weight"]');
if (!totalBadge || !totalBadge.textContent.startsWith("3 /")) {
    throw new Error(`Expected total-weight badge to return to 3 after inventory removal, got ${totalBadge && totalBadge.textContent}`);
}

console.log("WASM runtime, JS syntax, URL modal & CharacterUI DOM integration test passed");
process.exit(0);
