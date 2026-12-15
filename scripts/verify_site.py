#!/usr/bin/env python3
"""Verify the built static site in docs/ before deployment."""

import filecmp
import html.parser
import json
import os
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS_DIR = os.path.join(ROOT, "docs")
WEB_DIR = os.path.join(ROOT, "web")

EXPECTED_CLASSES = {
    "Artificer",
    "Barbarian",
    "Bard",
    "Cleric",
    "Druid",
    "Fighter",
    "Monk",
    "Paladin",
    "Ranger",
    "Rogue",
    "Sorcerer",
    "Warlock",
    "Wizard",
}

EXPECTED_POOLS = {
    "ED",
    "MV:B",
    "AS",
    "RN",
    "MM",
    "EI",
    "PB",
    "AI",
    "FS:F",
    "FS:P",
    "FS:R",
    "FS:B",
}


class AssetParser(html.parser.HTMLParser):
    def __init__(self):
        super().__init__()
        self.scripts = []
        self.stylesheets = []

    def handle_starttag(self, tag, attrs):
        attr_dict = dict(attrs)
        if tag == "script" and "src" in attr_dict:
            self.scripts.append(attr_dict["src"])
        elif tag == "link" and attr_dict.get("rel") == "stylesheet" and "href" in attr_dict:
            self.stylesheets.append(attr_dict["href"])


def fail(msg):
    print(f"VERIFY FAILED: {msg}", file=sys.stderr)
    sys.exit(1)


def main():
    if not os.path.isdir(DOCS_DIR):
        fail("docs/ directory does not exist (run `make build` first)")

    index_path = os.path.join(DOCS_DIR, "index.html")
    if not os.path.isfile(index_path):
        fail("docs/index.html is missing")

    # 1. Parse docs/index.html and verify all referenced scripts and stylesheets exist & are non-empty
    parser = AssetParser()
    with open(index_path, "r", encoding="utf-8") as f:
        parser.feed(f.read())

    if "wasm_exec.js" not in parser.scripts:
        fail("docs/index.html does not reference wasm_exec.js")
    if "js/class-catalog.js" not in parser.scripts:
        fail("docs/index.html does not reference js/class-catalog.js")
    if "js/character-ui.js" not in parser.scripts:
        fail("docs/index.html does not reference js/character-ui.js")
    with open(index_path, "r", encoding="utf-8") as f:
        if 'id="import-mw-url-btn"' not in f.read():
            fail("docs/index.html is missing #import-mw-url-btn")

    for rel_path in parser.scripts + parser.stylesheets:
        full_path = os.path.join(DOCS_DIR, rel_path)
        if not os.path.isfile(full_path):
            fail(f"Asset referenced in docs/index.html is missing: {rel_path}")
        if os.path.getsize(full_path) == 0:
            fail(f"Asset referenced in docs/index.html is empty: {rel_path}")

    # 2. Verify docs/main.wasm binary header and size
    wasm_path = os.path.join(DOCS_DIR, "main.wasm")
    if not os.path.isfile(wasm_path):
        fail("docs/main.wasm is missing")
    wasm_size = os.path.getsize(wasm_path)
    if wasm_size < 500_000:
        fail(f"docs/main.wasm is unexpectedly small ({wasm_size} bytes)")
    with open(wasm_path, "rb") as f:
        magic = f.read(8)
    if magic != b"\x00asm\x01\x00\x00\x00":
        fail(f"docs/main.wasm has invalid WebAssembly header: {magic!r}")

    # 3. Verify web/ source files match docs/ built copies
    for subdir in ["", "css", "js"]:
        src_dir = os.path.join(WEB_DIR, subdir)
        dst_dir = os.path.join(DOCS_DIR, subdir)
        for entry in os.listdir(src_dir):
            src_file = os.path.join(src_dir, entry)
            if not os.path.isfile(src_file):
                continue
            dst_file = os.path.join(dst_dir, entry)
            if not os.path.isfile(dst_file):
                fail(f"web/{os.path.join(subdir, entry)} was not copied to docs/")
            if not filecmp.cmp(src_file, dst_file, shallow=False):
                fail(f"docs/{os.path.join(subdir, entry)} is out of sync with web/{os.path.join(subdir, entry)}")

    # 4. Validate docs/js/class-catalog.js structure and 5e.tools content
    catalog_path = os.path.join(DOCS_DIR, "js", "class-catalog.js")
    with open(catalog_path, "r", encoding="utf-8") as f:
        raw_catalog = f.read()
    prefix = "var ClassCatalogData = "
    idx = raw_catalog.find(prefix)
    if idx == -1 or not raw_catalog.strip().endswith(";"):
        fail("docs/js/class-catalog.js does not have expected ClassCatalogData assignment")
    json_payload = raw_catalog[idx + len(prefix) :].strip()[:-1]
    catalog = json.loads(json_payload)

    classes = catalog.get("classes", {})
    if set(classes.keys()) != EXPECTED_CLASSES:
        fail(f"ClassCatalogData classes mismatch: got { sorted(classes.keys()) }")

    for c_name, c_obj in classes.items():
        if not c_obj.get("features"):
            fail(f"Class {c_name} has no class features")
        if not c_obj.get("subclasses"):
            fail(f"Class {c_name} has no subclasses")

    # Verify Monk Way of Shadow features & Shadow Arts spells
    monk = classes["Monk"]
    shadow = next((sc for sc in monk["subclasses"] if sc["name"] == "Way of Shadow"), None)
    if not shadow:
        fail("Monk is missing Way of Shadow subclass in ClassCatalogData")
    shadow_feats = {f["name"]: f for f in shadow["features"]}
    for sp_name, want_cost in [
        ("Shadow Arts: Minor Illusion", 0),
        ("Shadow Arts: Darkness", 2),
        ("Shadow Arts: Darkvision", 2),
        ("Shadow Arts: Pass without Trace", 2),
        ("Shadow Arts: Silence", 2),
    ]:
        if sp_name not in shadow_feats:
            fail(f"Way of Shadow missing feature spell {sp_name}")
        sf = shadow_feats[sp_name]
        if sf.get("costAmount") != want_cost or not sf.get("range") or not sf.get("duration") or not sf.get("description"):
            fail(f"Way of Shadow feature spell {sp_name} has incomplete metadata: {sf}")

    # Verify Arcane Archer does NOT put both Prestidigitation and Druidcraft as top-level subclass features,
    # and instead attaches them as choiceOptions on Arcane Archer Lore
    fighter = classes["Fighter"]
    aa = next((sc for sc in fighter["subclasses"] if sc["name"] == "Arcane Archer"), None)
    if not aa:
        fail("Fighter is missing Arcane Archer subclass in ClassCatalogData")
    aa_feats = {f["name"]: f for f in aa["features"]}
    if "Druidcraft" in aa_feats or "Prestidigitation" in aa_feats:
        fail("Arcane Archer should not dump both Druidcraft and Prestidigitation as top-level features")
    aa_lore = aa_feats.get("Arcane Archer Lore")
    if not aa_lore or len(aa_lore.get("choiceOptions", [])) != 2:
        fail(f"Arcane Archer Lore missing 2 cantrip choiceOptions: {aa_lore}")

    # Verify Warlock Eldritch Invocations is cat=class (not TCE optional) with choicePool=EI, and Eldritch Versatility is isTceOptional=True
    warlock = classes["Warlock"]
    w_feats = {f["name"]: f for f in warlock["features"]}
    if w_feats["Eldritch Invocations"].get("isTceOptional") or w_feats["Eldritch Invocations"].get("choicePool") != "EI":
        fail(f"Warlock Eldritch Invocations metadata invalid: {w_feats['Eldritch Invocations']}")
    if not w_feats["Eldritch Versatility"].get("isTceOptional"):
        fail("Warlock Eldritch Versatility should have isTceOptional=True")

    pools = catalog.get("optionalPools", {})
    if set(pools.keys()) != EXPECTED_POOLS:
        fail(f"ClassCatalogData optionalPools mismatch: got {sorted(pools.keys())}")
    for p_code, p_obj in pools.items():
        if not p_obj.get("items"):
            fail(f"Optional pool {p_code} has no items")

    feats = catalog.get("feats", {})
    if len(feats) < 50 or "Eldritch Adept" not in feats or "Fey Touched" not in feats or "Heavy Armor Master" not in feats or "Shield Master" not in feats:
        fail(f"ClassCatalogData feats incomplete: {len(feats)} feats")

    races = catalog.get("races", {})
    if len(races) < 50 or "Elf (Eladrin)" not in races or "Human (Variant)" not in races:
        fail(f"ClassCatalogData races incomplete: {len(races)} races")

    backgrounds = catalog.get("backgrounds", {})
    if len(backgrounds) < 15 or "Entertainer" not in backgrounds or "Sailor" not in backgrounds or "Urchin" not in backgrounds or "Haunted One" not in backgrounds:
        fail(f"ClassCatalogData backgrounds incomplete: {len(backgrounds)} backgrounds")

    spells = catalog.get("spells", {})
    if len(spells) < 500:
        fail(f"ClassCatalogData spells count too low: {len(spells)}")

    # 5. Test exact tar command used by actions/upload-pages-artifact
    subprocess.run(
        [
            "tar",
            "--dereference",
            "--hard-dereference",
            "--directory",
            DOCS_DIR,
            "-cf",
            os.devnull,
            "--exclude=.git",
            "--exclude=.github",
            "--exclude=.[^/]*",
            ".",
        ],
        check=True,
    )

    # 6. Unit-test scripts/fetch_mythweavers_sheet.py URL parser & API envelope extractor
    sys.path.insert(0, os.path.join(ROOT, "scripts"))
    import fetch_mythweavers_sheet as mw_fetch

    if mw_fetch.parse_mythweavers_id("https://www.myth-weavers.com/sheets/?id=2530223") != "2530223":
        fail("fetch_mythweavers_sheet.parse_mythweavers_id failed on standard sheet URL")
    if mw_fetch.parse_mythweavers_id("https://www.myth-weavers.com/sheets/#id=2530223") != "2530223":
        fail("fetch_mythweavers_sheet.parse_mythweavers_id failed on hash sheet URL")
    sd_out, meta_out = mw_fetch.extract_sheet_data(
        {
            "data": {
                "id": "23c7ad1d-98ab-4983-b173-68582f853fe6",
                "legacy_id": 2530223,
                "name": "Ohm",
                "sheet_template": {"name": "Dungeons & Dragons 5e", "path": "dnd5e"},
                "sheet_data": {"class": "Monk", "level": "5"},
            },
            "can_view": True,
        }
    )
    if sd_out.get("name") != "Ohm" or sd_out.get("_meta_sheet_data_version") != "1" or meta_out.get("template_path") != "dnd5e":
        fail(f"fetch_mythweavers_sheet.extract_sheet_data returned unexpected data: {sd_out}, {meta_out}")

    # 7. Execute real compiled WASM binary & JS syntax verification
    wasm_test_script = os.path.join(ROOT, "scripts", "test_wasm_runtime.mjs")
    bridge_test_script = os.path.join(ROOT, "scripts", "test_foundry_bridge.mjs")
    theme_test_script = os.path.join(ROOT, "scripts", "test_themes.mjs")
    if shutil.which("node"):
        subprocess.run(["node", wasm_test_script], check=True)
        subprocess.run(["node", bridge_test_script], check=True)
        subprocess.run(["node", theme_test_script], check=True)
    elif shutil.which("nix-shell"):
        subprocess.run(["nix-shell", "-p", "nodejs", "--run", f"node {wasm_test_script} && node {bridge_test_script} && node {theme_test_script}"], check=True)
    else:
        fail("node is required to run WASM runtime integration tests")

    print(
        f"Static site verification passed: {len(parser.scripts)} scripts, "
        f"{len(classes)} classes, {len(pools)} optional pools, {len(feats)} feats, "
        f"{len(races)} races, {len(backgrounds)} backgrounds, {len(spells)} spells, "
        f"main.wasm ({wasm_size // 1024} KB)"
    )


if __name__ == "__main__":
    main()
