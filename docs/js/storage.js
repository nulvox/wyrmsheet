"use strict";

var Storage = (function () {
    var PREFIX = "wyrmsheet_character_";
    var MANIFEST_KEY = "wyrmsheet_manifest";

    function showStorageWarning(msg) {
        var existing = document.getElementById("storage-warning");
        if (existing) existing.remove();

        var banner = document.createElement("div");
        banner.id = "storage-warning";
        banner.className = "banner-error";
        banner.textContent = msg;

        var closeBtn = document.createElement("button");
        closeBtn.textContent = "\u00d7";
        closeBtn.className = "banner-close";
        closeBtn.addEventListener("click", function () { banner.remove(); });
        banner.appendChild(closeBtn);

        var app = document.getElementById("app");
        if (app && app.firstChild) {
            app.insertBefore(banner, app.firstChild);
        }
    }

    function getManifest() {
        try {
            var data = localStorage.getItem(MANIFEST_KEY);
            if (!data) return [];
            return JSON.parse(data);
        } catch (e) {
            return [];
        }
    }

    function setManifest(manifest) {
        try {
            localStorage.setItem(MANIFEST_KEY, JSON.stringify(manifest));
        } catch (e) {
            showStorageWarning("Could not save character list: storage full or unavailable.");
        }
    }

    function saveCharacter(char) {
        try {
            localStorage.setItem(PREFIX + char.id, JSON.stringify(char));
        } catch (e) {
            showStorageWarning("Could not save character: storage full or unavailable.");
            return;
        }
        var manifest = getManifest();
        var found = false;
        for (var i = 0; i < manifest.length; i++) {
            if (manifest[i].id === char.id) {
                manifest[i].name = char.name || "Unnamed";
                manifest[i].lastModified = new Date().toISOString();
                found = true;
                break;
            }
        }
        if (!found) {
            manifest.push({
                id: char.id,
                name: char.name || "Unnamed",
                lastModified: new Date().toISOString()
            });
        }
        setManifest(manifest);
    }

    function loadCharacter(id) {
        try {
            var data = localStorage.getItem(PREFIX + id);
            if (!data) return null;
            return JSON.parse(data);
        } catch (e) {
            return null;
        }
    }

    function listCharacters() {
        return getManifest();
    }

    function deleteCharacter(id) {
        try {
            localStorage.removeItem(PREFIX + id);
        } catch (e) {}
        var manifest = getManifest();
        var filtered = manifest.filter(function (entry) {
            return entry.id !== id;
        });
        setManifest(filtered);
    }

    return {
        saveCharacter: saveCharacter,
        loadCharacter: loadCharacter,
        listCharacters: listCharacters,
        deleteCharacter: deleteCharacter
    };
})();
