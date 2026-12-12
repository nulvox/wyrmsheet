"use strict";

var Theme = (function () {
    var STORAGE_KEY = "wyrmsheet_theme";

    // Available color themes. "dark" and "light" are the historical defaults;
    // the rest are flavor palettes layered on the same CSS variables.
    var THEMES = [
        { id: "dark", label: "Dark" },
        { id: "light", label: "Light" },
        { id: "forest", label: "Forest" },
        { id: "arcane", label: "Arcane" },
        { id: "bloodmoon", label: "Blood Moon" },
        { id: "ocean", label: "Ocean" }
    ];

    function isKnownTheme(id) {
        for (var i = 0; i < THEMES.length; i++) {
            if (THEMES[i].id === id) return true;
        }
        return false;
    }

    function get() {
        try {
            var saved = localStorage.getItem(STORAGE_KEY);
            return isKnownTheme(saved) ? saved : null;
        } catch (e) {
            return null;
        }
    }

    function set(theme) {
        try {
            localStorage.setItem(STORAGE_KEY, theme);
        } catch (e) {}
    }

    function apply(theme) {
        if (!isKnownTheme(theme)) {
            theme = "dark";
        }
        document.documentElement.setAttribute("data-theme", theme);
        var sel = document.getElementById("theme-select");
        if (sel && sel.value !== theme) {
            sel.value = theme;
        }
    }

    function init() {
        var saved = get();
        if (!saved) {
            saved = (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches)
                ? "light"
                : "dark";
        }
        apply(saved);

        var sel = document.getElementById("theme-select");
        if (sel) {
            THEMES.forEach(function (t) {
                var opt = document.createElement("option");
                opt.value = t.id;
                opt.textContent = t.label;
                sel.appendChild(opt);
            });
            sel.value = saved;
            sel.addEventListener("change", function () {
                apply(sel.value);
                set(sel.value);
            });
        }
    }

    return {
        init: init,
        apply: apply,
        get: get
    };
})();