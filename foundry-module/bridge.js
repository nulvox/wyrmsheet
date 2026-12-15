// Foundry VTT client module. It deliberately does not expose a server endpoint.
(function () {
    "use strict";
    const MODULE = "wyrmsheet-bridge";
    const protocol = "wyrmsheet-foundry/1";
    const ownedType = new Set(["character", "npc", "vehicle", "group"]);
    const itemTypes = new Set(["class", "subclass", "race", "background", "spell", "feat", "loot", "equipment", "consumable", "container", "tool", "weapon", "backpack"]);
    const own = (o, key) => o != null && Object.prototype.hasOwnProperty.call(o, key);
    const read = (o, path) => path.split(".").reduce((v, key) => own(v, key) ? v[key] : undefined, o);
    const origin = (v) => {
        try {
            const u = new URL(v.trim());
            return ["https:", "http:"].includes(u.protocol) && !u.username && !u.password ? u.origin : null;
        } catch (_) { return null; }
    };

    const actorPaths = [
        "name", "img", "system.details.alignment", "system.details.faith", "system.details.xp.value",
        "system.details.biography.value", "system.details.trait", "system.details.ideal",
        "system.details.bond", "system.details.flaw", "system.attributes.hp.value", "system.attributes.hp.max",
        "system.attributes.hp.temp", "system.attributes.ac.override", "system.attributes.movement.speeds.walk",
        "system.attributes.death.success", "system.attributes.death.failure", "system.attributes.spellcasting",
        "system.traits.languages.value", "system.traits.languages.custom"
    ];
    for (const ability of ["str", "dex", "con", "int", "wis", "cha"]) {
        actorPaths.push("system.abilities." + ability + ".value", "system.abilities." + ability + ".proficient");
    }
    for (const skill of ["acr", "ani", "arc", "ath", "dec", "his", "ins", "itm", "inv", "med", "nat", "prc", "prf", "per", "rel", "slt", "ste", "sur"]) {
        actorPaths.push("system.skills." + skill + ".value");
    }
    for (const k of ["primary", "secondary", "tertiary"]) {
        for (const f of ["label", "value", "max"]) actorPaths.push("system.resources." + k + "." + f);
    }
    for (const coin of ["cp", "sp", "ep", "gp", "pp"]) actorPaths.push("system.currency." + coin);
    for (let i = 1; i <= 9; i++) actorPaths.push("system.spells.spell" + i + ".value", "system.spells.spell" + i + ".override");

    const itemPaths = [
        "name", "system.identifier", "system.classIdentifier", "system.levels", "system.hd.denomination",
        "system.hd.spent", "system.hitDiceUsed", "system.container", "system.weight", "system.quantity", "system.level", "system.method", "system.description.value",
        "system.damage.base.custom.enabled", "system.damage.base.custom.formula"
    ];

    function pathsForItem(type) {
        if (type !== "container" && type !== "backpack") return itemPaths;
        return itemPaths.concat(["system.properties", ...["cp", "sp", "ep", "gp", "pp"].map(coin => "system.currency." + coin)]);
    }

    function detachContainerLinks(items) {
        const updates = [];
        for (const item of items) {
            if (!item.system || !item.system.container || !item._id) continue;
            updates.push({ _id: item._id, "system.container": item.system.container });
            delete item.system.container;
        }
        return updates;
    }

    function set(object, path, value) {
        const keys = path.split(".");
        let pos = object;
        for (const key of keys.slice(0, -1)) pos = pos[key] || (pos[key] = {});
        pos[keys[keys.length - 1]] = value;
    }

    function safe(path, value) {
        if (value === undefined) return false;
        if (path === "name") return typeof value === "string" && !!value.trim() && value.length <= 250;
        if (path === "img") return typeof value === "string" && value.length <= 3_000_000 &&
            /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z\d+/=]+$/i.test(value);
        if (path.endsWith(".biography.value") || path.endsWith(".description.value")) {
            // Wyrmsheet sends escaped text with only these inert formatting tags.
            return typeof value === "string" && value.length <= 100_000 && !/[<>]/.test(value.replace(/<\/?p>|<br>/g, ""));
        }
        if (path.endsWith(".languages.value")) return Array.isArray(value) && value.length <= 100 &&
            value.every(v => typeof v === "string" && v.length <= 100);
        if (path === "system.container") return value === null || typeof value === "string" && /^[a-zA-Z0-9]{16}$/.test(value);
        if (path === "system.properties") return Array.isArray(value) && value.length <= 100 &&
            value.every(v => typeof v === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(v));
        if (path.startsWith("system.currency.")) return Number.isSafeInteger(value) && value >= 0;
        if (path === "system.weight") return value === null || (typeof value === "number" && Number.isFinite(value)) ||
            (value && Object.getPrototypeOf(value) === Object.prototype && Object.keys(value).every(k => ["value","units"].includes(k)) &&
                (value.value === null || Number.isFinite(value.value)) && (value.units === undefined || ["lb", "kg"].includes(value.units)));
        return value === null || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value)) ||
            (typeof value === "string" && value.length <= 2_000);
    }

    function canonical(value) {
        return JSON.stringify(value, (_, v) => {
            if (!v || typeof v !== "object" || Array.isArray(v)) return v;
            const ordered = Object.create(null);
            for (const k of Object.keys(v).sort()) ordered[k] = v[k];
            return ordered;
        });
    }

    function patch(before, incoming, paths, flattened = true) {
        const out = {};
        for (const path of paths) {
            const proposed = read(incoming, path);
            const previous = read(before, path);
            if (canonical(proposed) === canonical(previous) || !safe(path, proposed)) continue;
            if (flattened) out[path] = proposed;
            else set(out, path, proposed);
        }
        return out;
    }

    function ownActor(actor) {
        return actor && ownedType.has(actor.type) && actor.testUserPermission(game.user, "OWNER");
    }

    function ownedActor(id) {
        if (typeof id !== "string" || !/^[a-zA-Z0-9]{16}$/.test(id)) throw new Error("Invalid Actor ID.");
        const actor = game.actors.get(id);
        if (!ownActor(actor)) throw new Error("This Foundry user does not own that Actor.");
        return actor;
    }

    // Includes all source fields and embedded documents, including ones Wyrmsheet does not
    // edit. The revision is only for stale-write detection, not authentication.
    async function revision(data) {
        const raw = canonical(data);
        if (globalThis.crypto && crypto.subtle) {
            const result = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
            return Array.from(new Uint8Array(result), b => b.toString(16).padStart(2, "0")).join("");
        }
        let h = 14695981039346656037n; // Same-origin HTTP LAN installations may not expose SubtleCrypto.
        for (let i = 0; i < raw.length; i++) h = BigInt.asUintN(64, (h ^ BigInt(raw.charCodeAt(i))) * 1099511628211n);
        return h.toString(16) + ":" + raw.length;
    }

    async function snapshot(actor) {
        const data = actor.toObject();
        return { id: actor.id, revision: await revision(data), actor: data };
    }

    function validIncoming(actor) {
        if (!actor || !ownedType.has(actor.type) || !safe("name", actor.name) ||
            !actor.system || !Array.isArray(actor.items) || actor.items.length > 2000) {
            throw new Error("Invalid or unsupported D&D 5e Actor document.");
        }
        if (JSON.stringify(actor).length > 8_000_000) throw new Error("Actor exceeds the 8 MB bridge limit.");
        return actor;
    }

    function newItem(item) {
        if (!item || !itemTypes.has(item.type) || !safe("name", item.name)) return null;
        const out = patch({}, item, pathsForItem(item.type), false);
        out.type = item.type;
        if (typeof item._id === "string" && /^[a-zA-Z0-9]{16}$/.test(item._id)) out._id = item._id;
        return out;
    }

    const writing = new Set();

    async function dispatch(op, args) {
        if (game.system.id !== "dnd5e") throw new Error("Wyrmsheet Bridge supports D&D 5e worlds only.");
        if (op === "list") {
            return game.actors.contents.filter(ownActor).map(a => ({ id: a.id, name: a.name, type: a.type }));
        }
        if (op === "pull") return snapshot(ownedActor(args.id));

        if (op === "create") {
            if (!game.user.can("ACTOR_CREATE")) throw new Error("Your Foundry role cannot create Actors.");
            const actor = validIncoming(args.actor);
            const data = patch({}, actor, actorPaths, false);
            data.type = actor.type;
            data.items = actor.items.map(newItem).filter(Boolean);
            const links = detachContainerLinks(data.items);
            // Create the embedded items before assigning native container references.
            const created = await CONFIG.Actor.documentClass.create(data, { keepEmbeddedIds: true });
            if (links.length) await created.updateEmbeddedDocuments("Item", links);
            return snapshot(created);
        }

        if (op !== "push") throw new Error("Unknown bridge operation.");
        const actor = ownedActor(args.id);
        const incoming = validIncoming(args.actor);
        if (incoming.type !== actor.type) throw new Error("The linked Actor type has changed. Pull it again first.");
        if (writing.has(actor.id)) throw new Error("That Actor already has a write in progress.");
        writing.add(actor.id);
        try {
            const source = actor.toObject();
            if ((await revision(source)) !== args.revision) throw new Error("Foundry changed since the last pull. Import a fresh copy before pushing; nothing was overwritten.");
            const fields = patch(source, incoming, actorPaths);
            const current = new Map((source.items || []).map(i => [i._id, i]));
            const updates = [], create = [], ids = new Set();
            for (const item of incoming.items) {
                if (!item || !itemTypes.has(item.type)) continue;
                if (item._id && ids.has(item._id)) throw new Error("Duplicate embedded item ID in incoming Actor.");
                if (item._id) ids.add(item._id);
                const old = item._id && current.get(item._id);
                if (!old) {
                    const addition = newItem(item);
                    if (addition) create.push(addition);
                    continue;
                }
                if (old.type !== item.type) continue;
                const diff = patch(old, item, pathsForItem(item.type));
                if (Object.keys(diff).length) updates.push({ _id: item._id, ...diff });
            }
            if (Object.keys(fields).length) await actor.update(fields);
            if (create.length) {
                const newLinks = detachContainerLinks(create);
                await actor.createEmbeddedDocuments("Item", create, { keepId: true });
                updates.push(...newLinks);
            }
            if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
            return snapshot(actor);
        } finally {
            writing.delete(actor.id);
        }
    }

    Hooks.once("init", () => {
        game.settings.register(MODULE, "allowedOrigins", {
            name: "Allowed Wyrmsheet origins",
            hint: "Comma-separated origins, e.g. https://nulvox.github.io, http://localhost:8080. Blank disables the bridge. Use only origins whose code you trust.",
            scope: "world", config: true, default: "", type: String
        });
    });

    Hooks.once("ready", () => {
        if (!window.opener || game.system.id !== "dnd5e") return;
        let session = null;
        let peerOrigin = null;
        window.addEventListener("message", async ev => {
            const msg = ev.data;
            if (ev.source !== window.opener || !msg || msg.protocol !== protocol ||
                typeof msg.session !== "string" || !/^[a-f0-9]{32}$/.test(msg.session)) return;
            const allowed = game.settings.get(MODULE, "allowedOrigins").split(",").map(origin).filter(Boolean);
            if (!allowed.includes(ev.origin)) return;
            const reply = payload => ev.source.postMessage({ protocol, session: msg.session, ...payload }, ev.origin);
            if (msg.kind === "hello") {
                if (session && (session !== msg.session || peerOrigin !== ev.origin)) return;
                session = msg.session;
                peerOrigin = ev.origin;
                reply({ kind: "ready", world: { id: game.world.id, title: game.world.title, inventoryContainers: true } });
                return;
            }
            if (session !== msg.session || peerOrigin !== ev.origin) return;
            if (msg.kind === "disconnect") {
                session = null;
                peerOrigin = null;
                return;
            }
            if (msg.kind !== "request" || typeof msg.id !== "string" || !/^\d{1,12}$/.test(msg.id)) return;
            try {
                const value = await dispatch(msg.op, msg.payload || {});
                reply({ kind: "response", id: msg.id, ok: true, value });
            } catch (error) {
                reply({ kind: "response", id: msg.id, ok: false, error: String(error.message || error).slice(0, 500) });
            }
        });
    });
})();
