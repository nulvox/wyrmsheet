"use strict";

var FoundrySync = (function () {
    var protocol = "wyrmsheet-foundry/1";
    var urlKey = "wyrmsheet_foundry_url";
    var linkPrefix = "wyrmsheet_foundry_link_";

    function read(key) {
        try { return localStorage.getItem(key); } catch (_) { return null; }
    }

    function write(key, value) {
        try { localStorage.setItem(key, value); } catch (_) {}
    }

    function removeLink(id) {
        try { localStorage.removeItem(linkPrefix + id); } catch (_) {}
    }

    function getLink(id) {
        try { return JSON.parse(read(linkPrefix + id)); } catch (_) { return null; }
    }

    function foundryURL(input) {
        var url;
        try { url = new URL(input.trim()); } catch (_) { throw new Error("Enter a full Foundry URL, including https:// or http://."); }
        if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) {
            throw new Error("Use an HTTP(S) Foundry URL without credentials.");
        }
        url.search = "";
        url.hash = "";
        url.pathname = url.pathname.replace(/\/+$/, "").replace(/\/(game|join|setup|players|auth)$/i, "") + "/game";
        return url;
    }

    function sessionToken() {
        return Array.from(crypto.getRandomValues(new Uint8Array(16)), function (x) { return x.toString(16).padStart(2, "0"); }).join("");
    }

    function connect(url, onState) {
        var popup = window.open(url.href, "_blank");
        if (!popup) throw new Error("Allow pop-ups for Wyrmsheet, then try again.");
        var token = sessionToken();
        var pending = new Map();
        var closed = false;
        var ready = false;
        var seq = 0;
        var started = Date.now();

        function post(message) {
            popup.postMessage(Object.assign({ protocol: protocol, session: token }, message), url.origin);
        }

        function listen(ev) {
            var msg = ev.data;
            if (closed || ev.source !== popup || ev.origin !== url.origin ||
                !msg || msg.protocol !== protocol || msg.session !== token) return;
            if (msg.kind === "ready" && !ready) {
                ready = true;
                onState(null, msg.world);
                return;
            }
            if (msg.kind !== "response" || !pending.has(msg.id)) return;
            var req = pending.get(msg.id);
            pending.delete(msg.id);
            clearTimeout(req.timer);
            if (msg.ok) req.resolve(msg.value);
            else req.reject(new Error(msg.error || "Foundry could not complete the request."));
        }

        function close() {
            if (closed) return;
            closed = true;
            clearInterval(ticker);
            window.removeEventListener("message", listen);
            pending.forEach(function (req) {
                clearTimeout(req.timer);
                req.reject(new Error("Foundry disconnected."));
            });
            pending.clear();
            try { post({ kind: "disconnect" }); } catch (_) {}
            // Leave Foundry signed in and usable as an ordinary browser tab.
        }

        window.addEventListener("message", listen);
        var ticker = setInterval(function () {
            if (popup.closed || (!ready && Date.now() - started > 180000)) {
                close();
                onState(new Error("No bridge response. Join the world, enable the Wyrmsheet Bridge module, and allow this site's origin in its settings."));
            } else if (!ready) {
                post({ kind: "hello" });
            }
        }, 800);
        post({ kind: "hello" });
        return {
            close: close,
            request: function (op, payload) {
                if (closed || !ready || popup.closed) return Promise.reject(new Error("Connect to Foundry first."));
                return new Promise(function (resolve, reject) {
                    var id = String(++seq);
                    var timer = setTimeout(function () {
                        pending.delete(id);
                        reject(new Error("Foundry did not respond. For a timed-out write, pull the actor before retrying."));
                    }, 20000);
                    pending.set(id, { resolve: resolve, reject: reject, timer: timer });
                    try { post({ kind: "request", id: id, op: op, payload: payload || {} }); }
                    catch (err) { clearTimeout(timer); pending.delete(id); reject(err); }
                });
            }
        };
    }

    function element(tag, className, text) {
        var e = document.createElement(tag);
        if (className) e.className = className;
        if (text) e.textContent = text;
        return e;
    }

    function button(label, primary) {
        var b = element("button", "btn" + (primary ? " btn-primary" : ""), label);
        b.type = "button";
        return b;
    }

    function inventoryChanges(candidate, before) {
        function stable(value) {
            return JSON.stringify(value, function (_, v) {
                if (!v || typeof v !== "object" || Array.isArray(v)) return v;
                var obj = Object.create(null);
                Object.keys(v).sort().forEach(function (key) { obj[key] = v[key]; });
                return obj;
            });
        }
        var prior = new Map(((before && before.items) || []).map(function (item) { return [item._id, item]; }));
        return (candidate.items || []).some(function (item) {
            var old = prior.get(item._id);
            var nextSystem = item.system || {};
            var oldSystem = old && old.system || {};
            if ((nextSystem.container || null) !== (oldSystem.container || null)) return true;
            if (item.type !== "container" && item.type !== "backpack") return false;
            return !old || item.name !== old.name || ["currency", "properties", "weight"].some(function (field) {
                return stable(nextSystem[field]) !== stable(oldSystem[field]);
            });
        });
    }

    function open(ctx) {
        var dialog = element("dialog", "modal-card foundry-sync-dialog");
        dialog.setAttribute("aria-labelledby", "foundry-sync-heading");
        var header = element("div", "modal-header");
        var heading = element("h2", "", "Foundry VTT Sync");
        heading.id = "foundry-sync-heading";
        var close = button("Close");
        header.append(heading, close);
        var body = element("div", "modal-body");
        body.append(element("p", "muted-hint", "Connect to a Foundry world with Wyrmsheet Bridge enabled. Sign in in the Foundry tab. Nothing moves until you choose Pull or Push."));
        var endpoint = element("input");
        endpoint.type = "url";
        endpoint.placeholder = "https://foundry.example.com";
        endpoint.setAttribute("aria-label", "Foundry world URL");
        endpoint.value = read(urlKey) || "";
        var connectBtn = button("Open Foundry", true);
        var row = element("div", "modal-input-row");
        row.append(endpoint, connectBtn);
        body.append(row);
        var select = element("select");
        select.setAttribute("aria-label", "Foundry Actor");
        var refresh = button("Refresh actors");
        var pull = button("Pull into Wyrmsheet");
        var push = button("Push linked sheet");
        var create = button("Create new Actor");
        var actions = element("div", "foundry-sync-actions");
        actions.append(select, refresh, pull, push, create);
        body.append(actions);
        var status = element("p", "modal-status is-info", "Enter the Foundry URL to connect.");
        status.setAttribute("role", "status");
        body.append(status);
        dialog.append(header, body);
        document.body.append(dialog);
        var connection;
        var world;
        var endpointURL;
        var busy = false;
        var disposed = false;

        function message(text, error) {
            status.textContent = text;
            status.className = "modal-status " + (error ? "is-error" : "is-info");
        }

        function updateControls() {
            var local = ctx.active();
            var linked = local && getLink(local.id);
            var connected = connection && world && !busy;
            select.disabled = !connected;
            refresh.disabled = !connected;
            pull.disabled = !connected || !select.value;
            push.disabled = !connected || !linked || linked.endpoint !== endpointURL.href ||
                linked.worldId !== world.id || linked.actorId !== select.value;
            create.disabled = !connected || !local;
            connectBtn.disabled = busy;
        }

        function destroy() {
            disposed = true;
            if (connection) connection.close();
            dialog.remove();
        }

        close.addEventListener("click", function () { dialog.close(); });
        dialog.addEventListener("close", destroy, { once: true });
        select.addEventListener("change", updateControls);

        async function doWork(fn) {
            if (busy || disposed) return;
            busy = true;
            updateControls();
            try { await fn(); }
            catch (err) { if (!disposed) message(err.message, true); }
            finally { busy = false; if (!disposed) updateControls(); }
        }

        async function list(preferred) {
            var actors = await connection.request("list");
            if (disposed) return;
            var selected = preferred || select.value;
            select.replaceChildren();
            for (var actor of actors) {
                var opt = element("option", "", actor.name + " · " + actor.type);
                opt.value = actor.id;
                select.append(opt);
            }
            if (actors.some(function (a) { return a.id === selected; })) select.value = selected;
            message(actors.length ? "Connected to " + world.title + ". Select an Actor to pull or sync." : "Connected to " + world.title + ". No Actors owned by this Foundry user.");
        }

        connectBtn.addEventListener("click", function () {
            if (connection) connection.close();
            connection = null;
            world = null;
            select.replaceChildren();
            try {
                endpointURL = foundryURL(endpoint.value);
                if (endpointURL.protocol === "http:" && !window.confirm("This Foundry URL uses unencrypted HTTP. Continue on a network you trust?")) {
                    updateControls();
                    return;
                }
                connection = connect(endpointURL, function (err, info) {
                    if (disposed) return;
                    if (err) {
                        connection = null;
                        world = null;
                        message(err.message, true);
                        updateControls();
                        return;
                    }
                    world = info;
                    write(urlKey, endpointURL.href);
                    var c = ctx.active();
                    var link = c && getLink(c.id);
                    doWork(function () { return list(link && link.worldId === world.id && link.endpoint === endpointURL.href ? link.actorId : ""); });
                });
                message("Join the world in the Foundry tab. Waiting for Wyrmsheet Bridge…");
            } catch (err) { message(err.message, true); }
            updateControls();
        });

        refresh.addEventListener("click", function () { doWork(function () { return list(); }); });

        function bind(char, snapshot) {
            write(linkPrefix + char.id, JSON.stringify({
                endpoint: endpointURL.href, worldId: world.id, actorId: snapshot.id, revision: snapshot.revision
            }));
        }

        function imported(snapshot) {
            var env = JSON.parse(importCharacter(JSON.stringify(snapshot.actor)));
            if (env.error || env.sourceFormat !== "foundry") throw new Error(env.error || "Expected a Foundry Actor.");
            return { char: JSON.parse(env.character), env: env };
        }

        function bindRows(prior, fresh, key, fallback) {
            var available = new Set(fresh.filter(row => row.foundryId).map(row => row.foundryId));
            var seen = new Set(prior.filter(row => available.has(row.foundryId)).map(row => row.foundryId));
            for (var row of prior) {
                if (available.has(row.foundryId)) continue;
                var name = (row[key] || "").trim() || fallback;
                var match = fresh.find(other => other.foundryId && !seen.has(other.foundryId) && other[key] === name);
                if (match) {
                    row.foundryId = match.foundryId;
                    seen.add(match.foundryId);
                }
            }
        }

        function applySnapshot(snapshot, prior, preserveLocalEdits) {
            var parsed = imported(snapshot);
            if (prior && preserveLocalEdits) {
                prior.rawFoundry = parsed.char.rawFoundry;
                // Rebind IDs after a write so a second push edits the same native
                // containers and items instead of creating another copy.
                prior.foundryInventoryVersion = parsed.char.foundryInventoryVersion;
                for (var key of ["classLevels", "weapons", "equipment"]) {
                    bindRows(prior[key] || [], parsed.char[key] || [], "name");
                }
                var oldInventories = prior.inventories || [];
                var freshInventories = parsed.char.inventories || [];
                bindRows(oldInventories, freshInventories, "title", "Inventory");
                for (var inv of oldInventories) {
                    var fresh = freshInventories.find(other => other.foundryId && other.foundryId === inv.foundryId);
                    if (fresh) {
                        inv.foundryParentId = fresh.foundryParentId;
                        bindRows(inv.items || [], fresh.items || [], "name");
                    }
                }
                bind(prior, snapshot);
                ctx.accept(prior, parsed.env, true);
            } else {
                if (prior) {
                    parsed.char.id = prior.id;
                    for (var localKey of ["theme", "player", "campaign", "privateNotes", "companionInventory", "questsStatblock", "expandedSections", "rawMythWeavers"]) {
                        if (prior[localKey] !== undefined) parsed.char[localKey] = prior[localKey];
                    }
                    if (prior.portrait && !parsed.char.portrait) parsed.char.portrait = prior.portrait;
                }
                bind(parsed.char, snapshot);
                ctx.accept(parsed.char, parsed.env, true);
            }
        }

        pull.addEventListener("click", function () {
            doWork(async function () {
                var selected = select.value;
                var prior = ctx.active();
                var old = prior && getLink(prior.id);
                if (!(old && old.endpoint === endpointURL.href && old.worldId === world.id && old.actorId === selected)) prior = null;
                if (prior && !window.confirm("Replace the linked sheet's Foundry fields with the current Actor? Unpushed edits to those fields will be lost.")) return;
                var snapshot = await connection.request("pull", { id: selected });
                if (disposed) return;
                applySnapshot(snapshot, prior, false);
                message("Pulled " + snapshot.actor.name + " from Foundry.");
            });
        });

        function actorFrom(char) {
            var result = JSON.parse(exportCharacter(JSON.stringify(char), "foundry"));
            if (result.error) throw new Error(result.error);
            return result;
        }

        push.addEventListener("click", function () {
            doWork(async function () {
                var char = ctx.active();
                var link = char && getLink(char.id);
                if (!link || link.endpoint !== endpointURL.href || link.worldId !== world.id || link.actorId !== select.value) throw new Error("Pull the selected Actor to link it before pushing.");
                if (!window.confirm("Push supported edits to the linked Foundry Actor? Unmapped Foundry data and existing embedded documents will be kept.")) return;
                var outgoing = actorFrom(char);
                if (!world.inventoryContainers && inventoryChanges(outgoing, char.rawFoundry)) {
                    throw new Error("Update the existing Wyrmsheet Bridge to 0.2 or use Actor JSON export/import for inventory edits.");
                }
                var result = await connection.request("push", { id: link.actorId, revision: link.revision, actor: outgoing });
                if (disposed) return;
                applySnapshot(result, char, true);
                message("Pushed supported edits to " + result.actor.name + ".");
            });
        });

        create.addEventListener("click", function () {
            doWork(async function () {
                var char = ctx.active();
                if (!char || !window.confirm("Create a new Actor in " + world.title + " from the active sheet? It won't overwrite an existing Actor.")) return;
                var outgoing = actorFrom(char);
                if (!world.inventoryContainers && inventoryChanges(outgoing, null)) {
                    throw new Error("Update the existing Wyrmsheet Bridge to 0.2 or use Actor JSON export/import to create inventories.");
                }
                var result = await connection.request("create", { actor: outgoing });
                if (disposed) return;
                applySnapshot(result, char, true);
                await list(result.id);
                message("Created and linked " + result.actor.name + ".");
            });
        });

        updateControls();
        dialog.showModal();
        endpoint.focus();
    }

    return { open: open, removeLink: removeLink, foundryURL: foundryURL, connect: connect, inventoryChanges: inventoryChanges };
})();
