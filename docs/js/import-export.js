"use strict";

var ImportExport = (function () {

    function exportJSON(char, format) {
        var fmt = format || "wyrmsheet";
        var result = exportCharacter(JSON.stringify(char), fmt);
        var parsed;
        try {
            parsed = JSON.parse(result);
        } catch (e) {
            console.error("Export error:", e);
            return;
        }
        if (parsed && parsed.error) {
            console.error("Export error:", parsed.error);
            return;
        }

        var name = (char.name || "character").replace(/[^a-zA-Z0-9_-]/g, "_");
        var suffix = fmt === "mythweavers" ? ".mythweavers.json" : ".wyrmsheet.json";
        var blob = new Blob([result], { type: "application/json" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = name + suffix;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    function importJSON(callback) {
        var input = document.createElement("input");
        input.type = "file";
        input.accept = ".json,.wyrmsheet.json,.mythweavers.json";
        input.addEventListener("change", function () {
            if (!input.files || input.files.length === 0) return;
            var file = input.files[0];
            var reader = new FileReader();
            reader.onload = function (e) {
                var text = e.target.result;
                var result = importCharacter(text);
                var parsed;
                try {
                    parsed = JSON.parse(result);
                } catch (err) {
                    showImportError("Could not parse JSON file.");
                    return;
                }
                if (parsed.error) {
                    showImportError(parsed.error);
                    return;
                }
                var char = JSON.parse(parsed.character);
                callback(char, parsed);
            };
            reader.onerror = function () {
                showImportError("Could not read file.");
            };
            reader.readAsText(file);
        });
        input.click();
    }

    function showImportError(msg) {
        var existing = document.getElementById("import-error");
        if (existing) existing.remove();

        var banner = document.createElement("div");
        banner.id = "import-error";
        banner.className = "banner-error";
        banner.textContent = "Import error: " + msg;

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

    return {
        exportJSON: exportJSON,
        importJSON: importJSON
    };
})();
