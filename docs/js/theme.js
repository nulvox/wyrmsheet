"use strict";

var Theme = (function () {
    var STORAGE_KEY = "wyrmsheet_theme";

    // Available color themes. "dark" and "light" are the historical defaults;
    // the rest are flavor palettes layered on the same CSS variables. Themes
    // are stored per character sheet (char.theme) and applied as a
    // data-theme attribute on that sheet's root element, so CSS custom
    // properties cascade only within the sheet.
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

    function themeIds() {
        return THEMES.map(function (t) { return t.id; });
    }

    // Page-level fallback theme (used for the page chrome and for sheets that
    // have no theme of their own). Persisted under the historical key so
    // pre-existing installations keep their choice.
    function get() {
        try {
            var saved = localStorage.getItem(STORAGE_KEY);
            return isKnownTheme(saved) ? saved : null;
        } catch (e) {
            return null;
        }
    }

    function systemDefault() {
        if (typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) {
            return "light";
        }
        return "dark";
    }

    // Resolve the theme a character sheet should render with: the sheet's own
    // theme when set, otherwise the page-level fallback, otherwise the system
    // default.
    function effectiveTheme(char) {
        if (char && isKnownTheme(char.theme)) {
            return char.theme;
        }
        return get() || systemDefault();
    }

    // Apply a theme to the page chrome (header, tab bar, body background).
    function applyPageTheme(theme) {
        if (!isKnownTheme(theme)) {
            theme = systemDefault();
        }
        document.documentElement.setAttribute("data-theme", theme);
    }

    function init() {
        applyPageTheme(get() || systemDefault());
    }

    return {
        init: init,
        applyPageTheme: applyPageTheme,
        effectiveTheme: effectiveTheme,
        themeIds: themeIds,
        isKnownTheme: isKnownTheme,
        get: get
    };
})();