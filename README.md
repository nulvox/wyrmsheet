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
- **Six per-sheet color themes**: every character sheet carries its own theme (Dark, Light, Forest, Arcane, Blood Moon, or Ocean), chosen from the Theme field on the sheet itself. Themes are scoped to each sheet's DOM subtree, so sheets can even differ side-by-side in split view, and the choice travels with the sheet JSON.
- **Character portraits**: Attach a portrait image from the identity section — it is embedded directly in the sheet JSON as a base64 data URL (downscaled to 256px), so it travels with exports, imports, and share links without any external image files.
- **Multi-character tabs & split view**: Compare or manage two characters side by side. In split view each pane scrolls independently (with a sticky character selector per pane) so the same section can be lined up across sheets.
- **Share links & print layout**: Generate compressed `#char=` URLs or print clean sheets via `@media print`.

## Build & Test

```sh
make build    # Compile Go WASM and assemble docs/
make test     # Run pure Go unit tests
make lint     # Run linter / go vet
make serve    # Build and serve locally at http://localhost:8080 (override PORT in Makefile.local)
```

## License

[MIT License](LICENSE)
