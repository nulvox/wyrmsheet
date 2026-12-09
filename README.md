# Wyrmsheet

A static, local-first D&D 5e character sheet manager. Core rules, calculations, validation, and format conversions are written in Go and compiled to WebAssembly, paired with a vanilla HTML/CSS/JS frontend. No server or account required — everything runs in your browser and persists to `localStorage`.

**Live site:** [https://nulvox.github.io/wyrmsheet](https://nulvox.github.io/wyrmsheet)

## Features

- **Local-first & static**: Zero backend, deployable directly to GitHub Pages (`docs/`).
- **Myth-Weavers & Native JSON import/export**:
  - Directly imports Myth-Weavers D&D 5e JSON exports (`_meta_sheet_data_version: "1"`) as well as native `.wyrmsheet.json` files.
  - Exports to both native Wyrmsheet JSON and Myth-Weavers-compatible JSON.
- **Conditional class-specific & optional sections**:
  - Extraneous fields and sections used only by certain classes or playstyles (Deity/Patron, XP, Death Saves, Class Resources like Ki/Rage/Sorcery Points, Spellcasting, unused Spell Levels 0–9, Grimoire/Tome notes, Companion/Mount/Cart inventories, Personality, Quests, Campaign Notes, Private Notes) are **only visible when used and expanded**.
  - Unused sections stay tucked away as compact activation pills and are omitted from print output.
- **Multi-character tabs & split view**: Compare or manage two characters side by side.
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
