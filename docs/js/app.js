"use strict";

var characters = {};
var splitMode = false;
var splitSelections = { left: null, right: null };

var TceOptions = (function () {
    var STORAGE_KEY = "wyrmsheet_tce_optional_features";
    var enabled = false;

    function init() {
        try {
            var saved = localStorage.getItem(STORAGE_KEY);
            if (saved !== null) {
                enabled = saved === "true";
            }
        } catch (e) {}
        applyToButton();
        var btn = document.getElementById("tce-optional-toggle");
        if (btn) {
            btn.addEventListener("click", toggle);
        }
    }

    function applyToButton() {
        var btn = document.getElementById("tce-optional-toggle");
        if (!btn) return;
        btn.textContent = enabled ? "TCE Options: On" : "TCE Options: Off";
        btn.setAttribute("aria-pressed", enabled ? "true" : "false");
        if (enabled) {
            btn.className = "btn btn-small btn-primary";
        } else {
            btn.className = "btn btn-small";
        }
    }

    function set(val) {
        enabled = !!val;
        try {
            localStorage.setItem(STORAGE_KEY, enabled ? "true" : "false");
        } catch (e) {}
        applyToButton();
    }

    function toggle() {
        set(!enabled);
        refreshActiveView();
        if (typeof Share !== "undefined" && Share.showToast) {
            Share.showToast("TCE Optional Class Features: " + (enabled ? "Enabled" : "Disabled"));
        }
    }

    function isEnabled() {
        return enabled;
    }

    return {
        init: init,
        isEnabled: isEnabled,
        set: set,
        toggle: toggle
    };
})();

function refreshActiveView() {
    var id = TabManager.getActiveTabId();
    if (!id || !characters[id]) return;
    if (splitMode) {
        renderSplitPanes();
    } else {
        CharacterUI.renderCharacterSheet(characters[id]);
    }
}

async function initWasm() {
    var go = new Go();
    var result = await WebAssembly.instantiateStreaming(
        fetch("main.wasm"),
        go.importObject
    );
    go.run(result.instance);

    document.getElementById("loading").style.display = "none";
    document.getElementById("app").style.display = "";

    document.getElementById("new-tab-btn").addEventListener("click", function () {
        newCharacterTab();
    });

    document.getElementById("print-btn").addEventListener("click", function () {
        window.print();
    });

    document.getElementById("split-btn").addEventListener("click", function () {
        toggleSplitView();
    });

    document.getElementById("export-btn").addEventListener("click", function () {
        var id = TabManager.getActiveTabId();
        if (id && characters[id]) {
            ImportExport.exportJSON(characters[id], "wyrmsheet");
        }
    });

    document.getElementById("export-mw-btn").addEventListener("click", function () {
        var id = TabManager.getActiveTabId();
        if (id && characters[id]) {
            ImportExport.exportJSON(characters[id], "mythweavers");
        }
    });

    document.getElementById("export-foundry-btn").addEventListener("click", function () {
        var id = TabManager.getActiveTabId();
        if (id && characters[id]) ImportExport.exportJSON(characters[id], "foundry");
    });

    function handleImportedCharacter(char, envelope, quiet) {
        characters[char.id] = char;
        Storage.saveCharacter(char);
        TabManager.createTab(char.id, char.name || "Unnamed");
        if (!quiet && envelope && envelope.sourceFormat === "foundry") {
            Share.showToast("Imported Foundry Actor: " + (char.name || "Actor"));
        } else if (!quiet && envelope && envelope.sourceFormat === "mythweavers") {
            Share.showToast("Imported Myth-Weavers 5e sheet: " + (char.name || "Character"));
        }
    }

    document.getElementById("foundry-sync-btn").addEventListener("click", function () {
        FoundrySync.open({
            active: function () { return characters[TabManager.getActiveTabId()]; },
            accept: handleImportedCharacter
        });
    });

    document.getElementById("import-btn").addEventListener("click", function () {
        ImportExport.importJSON(handleImportedCharacter);
    });

    document.getElementById("import-mw-url-btn").addEventListener("click", function () {
        ImportExport.openMythWeaversURLModal(handleImportedCharacter);
    });

    document.getElementById("share-btn").addEventListener("click", function () {
        var id = TabManager.getActiveTabId();
        if (id && characters[id]) {
            Share.shareCharacter(characters[id]);
        }
    });

    document.getElementById("delete-btn").addEventListener("click", function () {
        var id = TabManager.getActiveTabId();
        if (id && characters[id]) {
            var name = characters[id].name || "Unnamed";
            if (confirm("Permanently delete \"" + name + "\" from local browser storage? This cannot be undone.")) {
                Storage.deleteCharacter(id);
                FoundrySync.removeLink(id);
                delete characters[id];
                TabManager.closeTab(id, true);
            }
        }
    });

    Theme.init();
    TceOptions.init();

    TabManager.onRename = function (id, newName) {
        if (characters[id]) {
            characters[id].name = newName;
            CharacterUI.saveCharacter(characters[id]);
        }
    };

    TabManager.onEmpty = function () {
        showEmptyState();
    };

    restoreCharacters();

    Share.loadFromHash().then(function (sharedChar) {
        if (sharedChar) {
            var imported = JSON.parse(importCharacter(JSON.stringify(sharedChar)));
            if (!imported.error) {
                var char = JSON.parse(imported.character);
                characters[char.id] = char;
                Storage.saveCharacter(char);
                TabManager.createTab(char.id, char.name || "Unnamed");
            }
            history.replaceState(null, "", window.location.pathname);
        }

        if (TabManager.getAllTabs().length === 0) {
            showEmptyState();
        }
    });
}

function setCharacterButtonsVisible(visible) {
    var display = visible ? "" : "none";
    ["export-btn", "export-mw-btn", "export-foundry-btn", "print-btn", "share-btn", "delete-btn"].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.style.display = display;
    });
}

function showEmptyState() {
    var content = document.getElementById("content");
    content.innerHTML = "";

    var empty = document.createElement("div");
    empty.className = "empty-state";

    var heading = document.createElement("h2");
    heading.textContent = "Welcome to Wyrmsheet";

    var desc = document.createElement("p");
    desc.textContent = "Local-first D&D 5e character sheet storage. Supports native, Foundry VTT and Myth-Weavers 5e JSON import/export. Extraneous class-specific fields stay out of the way unless used and expanded.";

    var btnRow = document.createElement("div");
    btnRow.className = "empty-actions";

    var createBtn = document.createElement("button");
    createBtn.className = "btn btn-primary";
    createBtn.textContent = "Create Character";
    createBtn.addEventListener("click", function () {
        newCharacterTab();
    });

    var importUrlBtn = document.createElement("button");
    importUrlBtn.className = "btn";
    importUrlBtn.textContent = "Import from Myth-Weavers URL";
    importUrlBtn.addEventListener("click", function () {
        document.getElementById("import-mw-url-btn").click();
    });

    var importBtn = document.createElement("button");
    importBtn.className = "btn";
    importBtn.textContent = "Import Foundry / Myth-Weavers / Wyrmsheet JSON";
    importBtn.addEventListener("click", function () {
        document.getElementById("import-btn").click();
    });

    btnRow.appendChild(createBtn);
    btnRow.appendChild(importUrlBtn);
    btnRow.appendChild(importBtn);

    empty.appendChild(heading);
    empty.appendChild(desc);
    empty.appendChild(btnRow);
    content.appendChild(empty);

    setCharacterButtonsVisible(false);
}

function newCharacterTab() {
    var res = JSON.parse(createCharacter());
    var char = JSON.parse(res.character);
    characters[char.id] = char;
    Storage.saveCharacter(char);
    TabManager.createTab(char.id, char.name || "Unnamed");
}

function restoreCharacters() {
    var manifest = Storage.listCharacters();
    manifest.forEach(function (entry) {
        var char = Storage.loadCharacter(entry.id);
        if (char) {
            characters[char.id] = char;
            TabManager.createTab(char.id, char.name || "Unnamed");
        }
    });
}

function toggleSplitView() {
    splitMode = !splitMode;
    var splitContainer = document.getElementById("split-container");
    var content = document.getElementById("content");
    var splitBtn = document.getElementById("split-btn");

    if (splitMode) {
        // Constrain the page to the viewport so each pane becomes its own
        // scroll container instead of the whole document scrolling as one.
        document.body.classList.add("split-mode");
        splitContainer.className = "active";
        splitContainer.style.display = "flex";
        content.style.display = "none";
        splitBtn.textContent = "Single View";
        renderSplitPanes();
    } else {
        document.body.classList.remove("split-mode");
        splitContainer.className = "";
        splitContainer.style.display = "none";
        content.style.display = "";
        splitBtn.textContent = "Split View";
        var id = TabManager.getActiveTabId();
        if (id && characters[id]) {
            CharacterUI.renderCharacterSheet(characters[id]);
        } else {
            showEmptyState();
        }
    }
}

function buildCharacterSelector(pane, side) {
    var selectorDiv = document.createElement("div");
    selectorDiv.className = "split-selector";
    var select = document.createElement("select");

    var defaultOpt = document.createElement("option");
    defaultOpt.value = "";
    defaultOpt.textContent = "\u2014 Select character \u2014";
    select.appendChild(defaultOpt);

    var tabs = TabManager.getAllTabs();
    tabs.forEach(function (tab) {
        var opt = document.createElement("option");
        opt.value = tab.id;
        opt.textContent = tab.name;
        if (splitSelections[side] === tab.id) {
            opt.selected = true;
        }
        select.appendChild(opt);
    });

    select.addEventListener("change", function () {
        splitSelections[side] = select.value || null;
        renderSplitPaneContent(pane, splitSelections[side]);
    });

    selectorDiv.appendChild(select);
    return selectorDiv;
}

function renderSplitPaneContent(pane, charId) {
    // The sheet must be rendered into a dedicated content wrapper, never into
    // the pane itself: CharacterUI.renderCharacterSheetInto clears its target
    // container, which would otherwise destroy the pane's selector dropdown.
    var content = pane.querySelector(".split-pane-content");
    if (!content) {
        content = document.createElement("div");
        content.className = "split-pane-content";
        pane.appendChild(content);
    }
    content.innerHTML = "";
    if (charId && characters[charId]) {
        CharacterUI.renderCharacterSheetInto(characters[charId], content);
    }
}

function renderSplitPanes() {
    var left = document.getElementById("split-left");
    var right = document.getElementById("split-right");
    left.innerHTML = "";
    right.innerHTML = "";

    left.appendChild(buildCharacterSelector(left, "left"));
    right.appendChild(buildCharacterSelector(right, "right"));

    renderSplitPaneContent(left, splitSelections.left);
    renderSplitPaneContent(right, splitSelections.right);
}

TabManager.onActivate = function (id) {
    var char = characters[id];
    if (char) {
        setCharacterButtonsVisible(true);
        if (splitMode) {
            renderSplitPanes();
        } else {
            CharacterUI.renderCharacterSheet(char);
        }
    }
};

initWasm();
