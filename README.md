# Wyrmsheet

A static, local-first D&D 5e character sheet manager. Core rules, calculations, validation, and format conversions are written in Go and compiled to WebAssembly, paired with a vanilla HTML/CSS/JS frontend. No server or account required — everything runs in your browser and persists to `localStorage`.

**Live site:** [https://nulvox.github.io/wyrmsheet](https://nulvox.github.io/wyrmsheet)

## Features

- **Local-first & static**: Zero backend, deployable directly to GitHub Pages (`docs/`).
- **Myth-Weavers URL, CLI & JSON import/export**:
  - **Import from Myth-Weavers URL**: Click **Import MW URL** in the header (or on the welcome screen) and paste any public Myth-Weavers D&D 5e sheet URL (e.g. `https://www.myth-weavers.com/sheets/?id=2530223`) — even when Myth-Weavers hides the export button on sheets you don't own. Fetching is 1-click when running locally via `make serve`, with an integrated 2-click direct-tab + clipboard fallback on static hosts like GitHub Pages.
  - **CLI extraction script**: Extract any public Myth-Weavers sheet directly from the terminal with `python3 scripts/fetch_mythweavers_sheet.py "https://www.myth-weavers.com/sheets/?id=2530223"`.
  - Directly imports Myth-Weavers D&D 5e JSON exports (`_meta_sheet_data_version: "1"` or `/api/sheets/<id>/data` responses) as well as native `.wyrmsheet.json` files.
  - Exports to both native Wyrmsheet JSON and Myth-Weavers-compatible JSON.
- **Foundry VTT Actor interchange and sync**: Import and export D&D 5e Actor JSON, or pull and push through the optional Wyrmsheet Bridge. See [Foundry VTT](#foundry-vtt).
- **5e Class & Subclass Feature Catalog & Interactive Resource Tracking**:
  - Built-in catalog of all 13 D&D 5e classes, 116 official subclasses, optional feature pools (Elemental Disciplines, Battle Master Maneuvers, Metamagic, Eldritch Invocations, Artificer Infusions, Runes, Arcane Shots, Fighting Styles), and 527 spells generated from 5e.tools (`scripts/gen_class_catalog.py`).
  - The identity **Subclass** field renders as a dropdown of the detected class's official subclasses (custom/homebrew values are preserved as selectable options) instead of a free-form write-in.
  - Live-computed class progression metrics (Martial Arts die, Ki Pool, Ki Save DC, Unarmored AC & Movement, Deflect Missiles, Slow Fall, Rage Damage, Sneak Attack dice, Bardic Inspiration, Channel Divinity, Lay on Hands, Pact Slots, Sorcery Points, etc.).
  - Interactive resource trackers with clickable pips, `-1`/`+1`/`Full` controls, level-progression sync alerts, and one-click **Short Rest** / **Long Rest** recharge buttons.
  - Structured **Class Features, Techniques & Feature Spells** cards with action badges, collapsible full rules text, and direct **`Spend X Ki/Resource`** buttons that deduct from the linked resource pool.
  - Automatic migration of non-caster specialization spells (such as a Way of Shadow Monk's *Shadow Arts* spells stored in Myth-Weavers spell slots) into resource-linked class features so non-slot classes don't have to keep a Vancian spellbook section open.
- **Multiclass class-level tracking**:
  - A **Class Levels** bar above the hit dice tracker lets players mark per-class levels (e.g. Fighter 3 + Rogue 2) with class-name suggestions from the 13-class catalog, `-1`/`+1` steppers, per-row removal, and a live total badge.
  - When any class row is tracked, the character's total level and proficiency bonus are derived from the sum of the rows (the identity Level field becomes read-only); with no rows, the legacy free-form Class/Level fields remain the source of truth.
  - Naming a class row after a known class auto-syncs its hit dice pool: every level of a tracked class contributes one hit die of that class's die size (e.g. Fighter 3 → three d10s), with spent dice preserved across level changes. Pools for die sizes not covered by any tracked row stay fully manual.
- **Structured hit dice tracking**:
  - Hit dice are tracked as per-die-size pools, so multiclass characters can mix pools (e.g. Fighter d10 + Ranger d8) with independent current/max counts, `-1`/`+1` steppers, and pool add/remove controls.
  - Per-pool **Spend** buttons consume a hit die as a short-rest resource: the die is rolled, the Constitution modifier is added, and HP is topped up automatically when the sheet tracks HP as a plain integer.
  - Long rest (either the vitals card button or the resources-section toolbar) refills every hit dice pool to full. Legacy free-form `hitDice` strings (e.g. `5/5d8`, `5 d10`) are migrated to structured pools on load, and validation warns when total hit dice diverges from character level.
- **Conditional class-specific & optional sections**:
  - Extraneous fields and sections used only by certain classes or playstyles (Deity/Patron, XP, Death Saves, Class Resources like Ki/Rage/Sorcery Points, Spellcasting, unused Spell Levels 0–9, Grimoire/Tome notes, Companion/Mount/Cart inventories, Personality, Quests, Campaign Notes, Private Notes) are **only visible when used and expanded**.
  - Unused sections stay tucked away as compact activation pills and are omitted from print output.
- **Independent app and sheet themes**: **App theme** selects System, Light, or Dark for the surrounding interface. A character sheet can **Use app theme** or choose one of 16 palettes, including Glacier, Sage, Sandstone, Ember, and Dragon Gold. Explicit sheet choices travel with native Wyrmsheet JSON and render independently side-by-side in split view. Printing stays light.
- **Character portraits**: Attach a portrait image from the identity section — it is embedded directly in the sheet JSON as a base64 data URL (downscaled to 256px), so it travels with exports, imports, and share links without any external image files.
- **Multi-character tabs & split view**: Compare or manage two characters side by side. In split view each pane scrolls independently (with a sticky character selector per pane) so the same section can be lined up across sheets.
- **Share links & print layout**: Generate compressed `#char=` URLs or print clean sheets via `@media print`.

## Foundry VTT

### Actor JSON files (no module required)

1. In Foundry, export an Actor from the Actors sidebar.
2. In Wyrmsheet, use **Import JSON**. **Export Foundry** downloads that sheet as Actor JSON again. You can also use **Export Foundry** to create a basic Foundry Actor from a native Wyrmsheet.
3. In Foundry, import the JSON into an Actor of the corresponding type. Try an imported copy first if you want to compare against the original.

The converter targets **Foundry VTT 14 / D&D 5e 6.x**. A file imported from Foundry keeps the original Actor document in the local sheet, so unchanged embedded items, effects, activities, token settings, module flags, and other unmapped fields survive file export. Wyrmsheet exposes a subset of the data: ability and skill proficiency, vitals, class levels, hit dice, coins, inventory and basic weapons, spell names and regular slot counts, feats, biography, and common details. Derived stats, formula-driven activities, pact slots and effects remain Foundry data; editing an existing spell's preparation or deleting a sheet row does not rewrite or delete the embedded Foundry item. A native export creates basic entries, not compendium automation. Image paths remain in exported JSON but aren't fetched into the web sheet. Keep native sheet JSON containing the retained Actor private; the retained document and Foundry item IDs are stripped from Wyrmsheet share links.

### Separate inventories
Foundry's native **container** items import as **Additional Inventories**. Membership follows the embedded container ID, not its display name, so likewise-named packs remain separate. Nested containers, each container's own coins and empty weight, and weightless contents are preserved. Use **Move…** beside an item to move it into or out of a container without recreating the item. The weight of a container itself belongs to its containing inventory; **Counts toward encumbrance** controls the contents. Existing Foundry imports made by older Wyrmsheet builds are grouped on the next load.

On export, an additional inventory becomes a standard Foundry container with native child references and per-container currency. No module, custom flag, or companion setup is needed for Actor JSON files. As with other Foundry data, removing a Wyrmsheet row doesn't delete an existing embedded item. For **live writes** involving containers, update the included **same** Wyrmsheet Bridge to version 0.2 or later; no additional Foundry module is required. Older bridge installs can still pull/import containers.

### Live sync to a Foundry world

Live sync requires installing the included companion module; an unmodified Foundry URL alone is not a sync endpoint. Neither Wyrmsheet nor the module needs a relay, API token, or Foundry password. Install the files from `foundry-module/` into a folder named `wyrmsheet-bridge` under Foundry's userdata `Data/modules/` (for a container, use its persistent userdata directory):

```sh
mkdir -p "$FOUNDRY_USERDATA/Data/modules/wyrmsheet-bridge"
cp -a foundry-module/. "$FOUNDRY_USERDATA/Data/modules/wyrmsheet-bridge/"
```

Restart Foundry if needed to discover the module, enable **Wyrmsheet Bridge** in the target world, and set **Module Settings → Wyrmsheet Bridge → Allowed Wyrmsheet origins** to the exact origin you trust, such as `https://nulvox.github.io` or `http://localhost:8080` for `make serve`. Add only origins whose code you trust; browser origins include scheme, hostname and port, not paths. Blank disables the bridge.

In Wyrmsheet, click **Foundry Sync**, enter the server URL (including its base path if proxied), and click **Open Foundry**. Allow the pop-up and sign in or join that world normally. Leave the opened tab connected while you sync:

- **Pull into Wyrmsheet** imports a selected Actor you own and links that browser sheet. Pulling again on the linked active sheet replaces the mapped fields; Wyrmsheet asks first.
- **Push linked sheet** updates the selected linked Actor's supported fields and can add new items. Pull again if the Actor changed on Foundry after the last sync. Push doesn't change ownership, overwrite Foundry-only fields, or delete embedded documents.
- **Create new Actor** creates a new world Actor from supported sheet fields if your account can create Actors. To retain the complete original Actor payload when creating a copy, use the downloadable Actor JSON instead.

This is on-demand sync, not background two-way synchronization. It uses the paired browser tab and Foundry's authenticated Actor APIs. If it can't connect, check the enabled module, the allowed origin, pop-up settings, and that redirects or a proxy's `Cross-Origin-Opener-Policy` do not sever the opener relationship. Prefer HTTPS outside a trusted LAN. No connection is made before you click **Open Foundry**.

To also test private local exports without putting them in Git:

```sh
WYRMSHEET_FOUNDRY_FIXTURES="$HOME/prj/wyrmsheet" make test
```

## Build & Test

```sh
make build    # Compile Go WASM and assemble docs/
make test     # Rebuild, test Go, WASM runtime, and Foundry bridge
make lint     # Run linter / go vet
make serve    # Build and serve locally at http://localhost:8080 (override PORT in Makefile.local)
```

## License

[MIT License](LICENSE)
