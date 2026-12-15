"use strict";

var Theme = (function () {
    var STORAGE_KEY = "wyrmsheet_theme";
    var MEDIA = "(prefers-color-scheme: light)";
    var THEMES = [
        { id: "dark", label: "Dark", scheme: "dark" },
        { id: "light", label: "Light", scheme: "light" },
        { id: "forest", label: "Forest", scheme: "dark" },
        { id: "arcane", label: "Arcane", scheme: "dark" },
        { id: "bloodmoon", label: "Blood Moon", scheme: "dark" },
        { id: "ocean", label: "Ocean", scheme: "dark" },
        { id: "ember", label: "Ember", scheme: "dark" },
        { id: "verdigris", label: "Verdigris", scheme: "dark" },
        { id: "moonsteel", label: "Moonsteel", scheme: "dark" },
        { id: "twilight", label: "Twilight", scheme: "dark" },
        { id: "dragongold", label: "Dragon Gold", scheme: "dark" },
        { id: "glacier", label: "Glacier", scheme: "light" },
        { id: "sunlit", label: "Sunlit", scheme: "light" },
        { id: "sage", label: "Sage", scheme: "light" },
        { id: "roseglass", label: "Roseglass", scheme: "light" },
        { id: "sandstone", label: "Sandstone", scheme: "light" }
    ];
    var appMode = readMode();
    var media = typeof window !== "undefined" && window.matchMedia ? window.matchMedia(MEDIA) : null;
    var initialized = false;

    function palette(id) {
        return THEMES.find(function (t) { return t.id === id; });
    }

    function readMode() {
        var saved;
        try {
            saved = localStorage.getItem(STORAGE_KEY);
        } catch (_) {}
        if (saved === "system" || saved === "light" || saved === "dark") return saved;
        // Old releases could apply a character palette to the whole page.
        // Adopt its light/dark family without changing any character's theme.
        var legacy = palette(saved);
        return legacy ? legacy.scheme : "system";
    }

    function effectivePageTheme() {
        return appMode === "system" ? (media && media.matches ? "light" : "dark") : appMode;
    }

    function applyPageTheme() {
        if (!document.documentElement) return;
        document.documentElement.setAttribute("data-theme", effectivePageTheme());
        var select = document.getElementById("app-theme-select");
        if (select) select.value = appMode;
    }

    function setAppMode(mode) {
        if (mode !== "system" && mode !== "light" && mode !== "dark") return;
        appMode = mode;
        try { localStorage.setItem(STORAGE_KEY, appMode); } catch (_) {}
        applyPageTheme();
    }

    function sheetChoice(char) {
        return char && palette(char.theme) ? char.theme : "";
    }

    function applySheetTheme(root, char) {
        var value = sheetChoice(char);
        if (value) root.setAttribute("data-theme", value);
        else root.removeAttribute("data-theme");
    }

    function updateCharacterSheets(char) {
        var roots = document.querySelectorAll("[data-char-root]");
        for (var root of roots) {
            if (root.getAttribute("data-char-root") !== char.id) continue;
            applySheetTheme(root, char);
            var picker = root.querySelector(".field-theme select");
            if (picker) picker.value = sheetChoice(char);
        }
    }

    function sheetOptions() {
        return [{ value: "", label: "Use app theme" }].concat(THEMES.map(function (t) {
            return { value: t.id, label: t.label, group: t.scheme === "light" ? "Light palettes" : "Dark palettes" };
        }));
    }

    function init() {
        if (initialized) return;
        initialized = true;
        var select = document.getElementById("app-theme-select");
        if (select) select.addEventListener("change", function () { setAppMode(select.value); });
        var systemChanged = function () { if (appMode === "system") applyPageTheme(); };
        if (media && media.addEventListener) media.addEventListener("change", systemChanged);
        else if (media && media.addListener) media.addListener(systemChanged);
        if (typeof window !== "undefined" && window.addEventListener) {
            window.addEventListener("storage", function (event) {
                if (event.key !== STORAGE_KEY && event.key !== null) return;
                appMode = readMode();
                applyPageTheme();
            });
        }
        applyPageTheme();
    }

    // This file is loaded from the document head to set the app palette before first paint.
    return {
        init: init,
        applyPageTheme: applyPageTheme,
        effectivePageTheme: effectivePageTheme,
        sheetChoice: sheetChoice,
        sheetOptions: sheetOptions,
        applySheetTheme: applySheetTheme,
        updateCharacterSheets: updateCharacterSheets
    };
})();
