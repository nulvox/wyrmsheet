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
            showImportError(parsed.error);
            return;
        }

        var name = (char.name || "character").replace(/[^a-zA-Z0-9_-]/g, "_");
        var suffix = fmt === "mythweavers" ? ".mythweavers.json" : fmt === "foundry" ? ".foundry.json" : ".wyrmsheet.json";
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

    function importRawText(text, callback, errorHandler) {
        var onErr = errorHandler || showImportError;
        var result = importCharacter(text);
        var parsed;
        try {
            parsed = JSON.parse(result);
        } catch (err) {
            onErr("Could not parse JSON payload.");
            return false;
        }
        if (parsed.error) {
            onErr(parsed.error);
            return false;
        }
        var char = JSON.parse(parsed.character);
        callback(char, parsed);
        return true;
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
                importRawText(e.target.result, callback, showImportError);
            };
            reader.onerror = function () {
                showImportError("Could not read file.");
            };
            reader.readAsText(file);
        });
        input.click();
    }

    function parseSheetUrlOrId(rawInput) {
        if (typeof parseMythWeaversURL === "function") {
            return JSON.parse(parseMythWeaversURL(rawInput));
        }
        var trimmed = (rawInput || "").trim();
        if (/^[0-9]+$/.test(trimmed)) {
            return {
                sheetId: trimmed,
                apiUrl: "https://www.myth-weavers.com/api/sheets/" + trimmed + "/data"
            };
        }
        return { error: "Myth-Weavers URL parser is unavailable." };
    }

    function openMythWeaversURLModal(callback) {
        var existing = document.getElementById("mw-url-modal-backdrop");
        if (existing) existing.remove();

        var closed = false;
        var inFlight = false;
        var abortCtrl = null;

        var backdrop = document.createElement("div");
        backdrop.id = "mw-url-modal-backdrop";
        backdrop.className = "modal-backdrop";
        backdrop.setAttribute("role", "dialog");
        backdrop.setAttribute("aria-modal", "true");
        backdrop.setAttribute("aria-labelledby", "mw-url-modal-title");

        var modal = document.createElement("div");
        modal.className = "modal-card";

        var header = document.createElement("div");
        header.className = "modal-header";

        var title = document.createElement("h2");
        title.id = "mw-url-modal-title";
        title.textContent = "Import Myth-Weavers 5e Sheet from URL";
        header.appendChild(title);

        var closeX = document.createElement("button");
        closeX.type = "button";
        closeX.className = "modal-close-btn";
        closeX.textContent = "\u00d7";
        closeX.title = "Close";
        header.appendChild(closeX);
        modal.appendChild(header);

        var body = document.createElement("div");
        body.className = "modal-body";

        var hint = document.createElement("p");
        hint.className = "muted-hint";
        hint.textContent = "Enter a public Myth-Weavers D&D 5e sheet URL (even if the export button isn't shown to you) or numeric/UUID sheet ID:";
        body.appendChild(hint);

        var urlRow = document.createElement("div");
        urlRow.className = "modal-input-row";

        var urlInput = document.createElement("input");
        urlInput.type = "text";
        urlInput.id = "mw-url-input";
        urlInput.placeholder = "https://www.myth-weavers.com/sheets/?id=2530223";
        urlRow.appendChild(urlInput);

        var fetchBtn = document.createElement("button");
        fetchBtn.type = "button";
        fetchBtn.id = "mw-url-submit-btn";
        fetchBtn.className = "btn btn-primary";
        fetchBtn.textContent = "Fetch & Import";
        urlRow.appendChild(fetchBtn);

        body.appendChild(urlRow);

        var statusBox = document.createElement("div");
        statusBox.className = "modal-status";
        statusBox.style.display = "none";
        body.appendChild(statusBox);

        // Static-host direct-tab fallback panel (shown automatically if browser CORS blocks direct cross-origin fetch)
        var fallbackPanel = document.createElement("div");
        fallbackPanel.className = "modal-fallback-panel";
        fallbackPanel.style.display = "none";
        body.appendChild(fallbackPanel);

        modal.appendChild(body);
        backdrop.appendChild(modal);
        document.body.appendChild(backdrop);

        function closeModal() {
            if (closed) return;
            closed = true;
            if (abortCtrl) {
                try { abortCtrl.abort(); } catch (e) {}
            }
            document.removeEventListener("keydown", onKeyDown);
            if (backdrop.parentNode) backdrop.remove();
        }

        function onKeyDown(e) {
            if (e.key === "Escape") {
                closeModal();
            }
        }
        document.addEventListener("keydown", onKeyDown);

        closeX.addEventListener("click", closeModal);
        backdrop.addEventListener("click", function (e) {
            if (e.target === backdrop) closeModal();
        });

        function setStatus(msg, isError) {
            if (!msg) {
                statusBox.style.display = "none";
                statusBox.textContent = "";
                return;
            }
            statusBox.style.display = "";
            statusBox.className = "modal-status " + (isError ? "is-error" : "is-info");
            statusBox.textContent = msg;
        }

        function tryImportJSONAndClose(rawJsonText) {
            var ok = importRawText(rawJsonText, function (char, envelope) {
                closeModal();
                callback(char, envelope);
            }, function (errMsg) {
                setStatus(errMsg, true);
            });
            return ok;
        }

        function renderStaticCorsFallback(sheetId, apiUrl, originalUrl) {
            fallbackPanel.innerHTML = "";
            fallbackPanel.style.display = "";

            var explain = document.createElement("p");
            explain.className = "fallback-explain";
            explain.textContent = "Myth-Weavers blocks cross-origin browser requests from static hosts. Grab sheet #" + sheetId + " directly in 2 clicks (also works for sheets visible to your logged-in Myth-Weavers session):";
            fallbackPanel.appendChild(explain);

            var stepActions = document.createElement("div");
            stepActions.className = "fallback-step-actions";

            var openTabLink = document.createElement("a");
            openTabLink.href = apiUrl;
            openTabLink.target = "_blank";
            openTabLink.rel = "noopener noreferrer";
            openTabLink.className = "btn btn-primary";
            openTabLink.textContent = "1. Open Sheet #" + sheetId + " JSON \u2197";
            stepActions.appendChild(openTabLink);

            var pasteClipBtn = document.createElement("button");
            pasteClipBtn.type = "button";
            pasteClipBtn.className = "btn";
            pasteClipBtn.textContent = "2. Paste Clipboard & Import";
            pasteClipBtn.addEventListener("click", function () {
                if (!navigator.clipboard || !navigator.clipboard.readText) {
                    setStatus("Clipboard read permission unavailable — press Ctrl+V / Cmd+V in the box below.", true);
                    pasteArea.focus();
                    return;
                }
                navigator.clipboard.readText().then(function (clipText) {
                    if (!clipText || !clipText.trim()) {
                        setStatus("Clipboard is empty. Copy all JSON (Ctrl+A, Ctrl+C) from the opened Myth-Weavers tab first.", true);
                        return;
                    }
                    tryImportJSONAndClose(clipText);
                }).catch(function () {
                    setStatus("Browser prompted or blocked clipboard access — press Ctrl+V / Cmd+V in the box below.", true);
                    pasteArea.focus();
                });
            });
            stepActions.appendChild(pasteClipBtn);
            fallbackPanel.appendChild(stepActions);

            var pasteArea = document.createElement("textarea");
            pasteArea.className = "fallback-paste-textarea";
            pasteArea.rows = 4;
            pasteArea.placeholder = "Or copy all text (Ctrl+A, Ctrl+C) from the opened JSON tab and paste (Ctrl+V) right here…";
            pasteArea.addEventListener("paste", function (e) {
                var pasted = e.clipboardData && e.clipboardData.getData("text");
                if (pasted && pasted.trim().charAt(0) === "{") {
                    e.preventDefault();
                    pasteArea.value = pasted;
                    tryImportJSONAndClose(pasted);
                }
            });
            fallbackPanel.appendChild(pasteArea);

            var pasteFooter = document.createElement("div");
            pasteFooter.className = "fallback-footer-row";

            var cliHint = document.createElement("code");
            cliHint.className = "fallback-cli-code";
            cliHint.textContent = "python3 scripts/fetch_mythweavers_sheet.py \"" + (originalUrl || sheetId) + "\"";
            pasteFooter.appendChild(cliHint);

            var manualImportBtn = document.createElement("button");
            manualImportBtn.type = "button";
            manualImportBtn.className = "btn btn-small";
            manualImportBtn.textContent = "Import Pasted JSON";
            manualImportBtn.addEventListener("click", function () {
                if (!pasteArea.value.trim()) {
                    setStatus("Paste the JSON from the Myth-Weavers data tab first.", true);
                    return;
                }
                tryImportJSONAndClose(pasteArea.value);
            });
            pasteFooter.appendChild(manualImportBtn);

            fallbackPanel.appendChild(pasteFooter);
        }

        async function handleSubmit() {
            if (inFlight || closed) return;
            var rawVal = urlInput.value.trim();
            if (!rawVal) {
                setStatus("Please enter a Myth-Weavers sheet URL or sheet ID.", true);
                return;
            }

            // If user pasted raw JSON directly into the input box, import immediately
            if (rawVal.charAt(0) === "{") {
                tryImportJSONAndClose(rawVal);
                return;
            }

            var parsedUrl = parseSheetUrlOrId(rawVal);
            if (parsedUrl.error) {
                setStatus(parsedUrl.error, true);
                return;
            }

            var sheetId = parsedUrl.sheetId;
            var apiUrl = parsedUrl.apiUrl;

            inFlight = true;
            fetchBtn.disabled = true;
            fetchBtn.textContent = "Fetching…";
            fallbackPanel.style.display = "none";
            setStatus("Fetching Myth-Weavers sheet #" + sheetId + "…", false);

            abortCtrl = typeof AbortController !== "undefined" ? new AbortController() : null;
            var fetchOpts = abortCtrl ? { signal: abortCtrl.signal } : {};

            try {
                // 1. Try local server helper endpoint (`make serve` / scripts/serve.py)
                var localHandled = false;
                try {
                    var localResp = await fetch("api/mythweavers/" + encodeURIComponent(sheetId), fetchOpts);
                    var contentType = (localResp.headers && localResp.headers.get("content-type")) || "";
                    if (contentType.indexOf("application/json") !== -1) {
                        localHandled = true;
                        var localBodyText = await localResp.text();
                        if (closed) return;
                        if (!localResp.ok) {
                            var errObj = {};
                            try { errObj = JSON.parse(localBodyText); } catch (e) {}
                            setStatus(errObj.error || ("HTTP " + localResp.status + " fetching sheet."), true);
                        } else {
                            tryImportJSONAndClose(localBodyText);
                        }
                    }
                } catch (localErr) {
                    if (closed) return;
                }

                if (localHandled || closed) return;

                // 2. Try direct cross-origin fetch against Myth-Weavers API
                try {
                    var directOpts = Object.assign({
                        credentials: "omit",
                        headers: { "Accept": "application/json" }
                    }, fetchOpts);
                    var directResp = await fetch(apiUrl, directOpts);
                    if (closed) return;
                    if (!directResp.ok) {
                        if (directResp.status === 403) {
                            setStatus("Sheet #" + sheetId + " is marked private on Myth-Weavers (HTTP 403).", true);
                        } else if (directResp.status === 404) {
                            setStatus("Sheet #" + sheetId + " was not found on Myth-Weavers (HTTP 404).", true);
                        } else {
                            setStatus("Myth-Weavers returned HTTP " + directResp.status + ".", true);
                        }
                        return;
                    }
                    var directText = await directResp.text();
                    if (closed) return;
                    tryImportJSONAndClose(directText);
                } catch (corsErr) {
                    if (closed) return;
                    setStatus("", false);
                    renderStaticCorsFallback(sheetId, apiUrl, rawVal);
                }
            } finally {
                inFlight = false;
                if (!closed) {
                    fetchBtn.disabled = false;
                    fetchBtn.textContent = "Fetch & Import";
                }
            }
        }

        fetchBtn.addEventListener("click", handleSubmit);
        urlInput.addEventListener("keydown", function (e) {
            if (e.key === "Enter") {
                e.preventDefault();
                handleSubmit();
            }
        });

        urlInput.focus();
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
        importJSON: importJSON,
        importRawText: importRawText,
        openMythWeaversURLModal: openMythWeaversURLModal
    };
})();
