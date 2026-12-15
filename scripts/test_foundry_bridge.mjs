import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const origin = "https://sheets.example.test";
const foundryOrigin = "https://table.example.test";
const hooks = new Map();
const handlers = new Map();
const requests = [];
const responses = [];
let permission = true;
let createPermission = true;
let lastCreated;
const actorId = "ValidActor000001";
const state = {
    _id: actorId, name: "Ranger", type: "character", ownership: { default: 0 },
    system: { attributes: { hp: { value: 15, max: 20 } }, private: "kept" },
    effects: [{ _id: "UnknownEffect001" }],
    items: [{ _id: "KnownItem0000001", type: "loot", name: "Rope", flags: { keep: 1 }, system: { weight: { value: 1, units: "lb" } } }]
};
const copy = x => JSON.parse(JSON.stringify(x));
function set(o, p, v) {
    const keys = p.split(".");
    for (const k of keys.slice(0, -1)) o = o[k] ||= {};
    o[keys.at(-1)] = copy(v);
}
const actor = {
    id: actorId,
    get name() { return state.name; },
    type: "character",
    toObject: () => copy(state),
    testUserPermission: (_, level) => permission && level === "OWNER",
    async update(fields) { requests.push(["update", copy(fields)]); for (const [k, v] of Object.entries(fields)) set(state, k, v); },
    async updateEmbeddedDocuments(_, updates) {
        requests.push(["items", copy(updates)]);
        for (const update of updates) {
            const target = state.items.find(i => i._id === update._id);
            for (const [k, v] of Object.entries(update)) if (k !== "_id") set(target, k, v);
        }
    },
    async createEmbeddedDocuments(_, additions) { requests.push(["add", copy(additions)]); state.items.push(...copy(additions)); }
};
const worldWindow = {};
const opener = { postMessage(message, target) { responses.push([copy(message), target]); } };
const moduleContext = vm.createContext({
    console, crypto: crypto.webcrypto, URL, TextEncoder,
    Hooks: { once: (k, fn) => hooks.set(k,fn) },
    window: { opener, addEventListener: (k,fn) => handlers.set(k,fn) },
    game: {
        system: { id: "dnd5e" }, world: { id: "my-world", title: "My world" },
        user: { can: () => createPermission },
        settings: { register() {}, get: () => origin },
        actors: { contents: [actor], get: id => id === actorId ? actor : undefined }
    },
    CONFIG: { Actor: { documentClass: {
        async create(data) { lastCreated = copy(data); return { id: "NewActor00000001", toObject: () => copy(data) }; }
    } } }
});
vm.runInContext(fs.readFileSync(path.join(root, "foundry-module/bridge.js"), "utf8"), moduleContext);
hooks.get("init")();
hooks.get("ready")();
const receive = handlers.get("message");
const session = "0123456789abcdef0123456789abcdef";
function event(kind, fields = {}, eventOrigin = origin, source = opener) {
    const raw = JSON.stringify({ protocol: "wyrmsheet-foundry/1", session, kind, ...fields });
    // Match the browser's structured clone: payload belongs to the receiving realm.
    return { data: vm.runInContext("JSON.parse(" + JSON.stringify(raw) + ")", moduleContext), source, origin: eventOrigin };
}
await receive(event("hello", {}, "https://untrusted.example"));
await receive(event("hello", {}, origin, worldWindow));
assert.equal(responses.length, 0);
await receive(event("hello"));
assert.equal(responses.at(-1)[0].kind, "ready");
assert.equal(responses.at(-1)[1], origin);

let seq = 0;
async function request(op, payload) {
    const id = String(++seq);
    await receive(event("request", { id, op, payload }));
    const res = responses.at(-1)[0];
    assert.equal(res.id, id);
    return res;
}
const list = await request("list", {});
assert.deepEqual(list.value, [{ id: actorId, name: "Ranger", type: "character" }]);
permission = false;
assert.deepEqual((await request("list", {})).value, []);
assert.match((await request("pull", { id: actorId })).error, /does not own/i);
permission = true;
const first = (await request("pull", { id: actorId })).value;
const changes = copy(first.actor);
changes.system.attributes.hp.value = 17;
changes.system.private = "not writable";
changes.ownership.default = 3;
changes.effects = [];
changes.items[0].name = "Fine rope";
changes.items[0].system.weight.value = 2;
changes.items.push({ _id: "OtherItem0000001", type: "loot", name: "Torch", flags: { unsafe: true }, system: { quantity: 2 } });
assert.match((await request("push", { id: actorId, revision: "stale", actor: changes })).error, /changed since the last pull/);
assert.equal(requests.length, 0);
const pushed = await request("push", { id: actorId, revision: first.revision, actor: changes });
assert.equal(pushed.ok, true);
assert.equal(state.system.attributes.hp.value, 17);
assert.deepEqual(state.ownership, { default: 0 });
assert.equal(state.system.private, "kept");
assert.equal(state.effects.length, 1);
assert.equal(state.items[0].flags.keep, 1);
assert.equal(state.items[0].system.weight.value, 2);
assert.equal(state.items[1].name, "Torch");
assert.equal(state.items[1].flags, undefined);
const unchanged = copy(pushed.value.actor);
unchanged.items.pop();
const previousWrites = requests.length;
assert.equal((await request("push", { id: actorId, revision: pushed.value.revision, actor: unchanged })).ok, true);
assert.equal(requests.length, previousWrites, "removing a sheet item must not delete a live embedded document");
createPermission = false;
assert.match((await request("create", { actor: changes })).error, /cannot create/);
createPermission = true;
assert.equal((await request("create", { actor: changes })).ok, true);
assert.equal(lastCreated.ownership, undefined);
assert.equal(lastCreated.items[1].flags, undefined);
assert.equal(lastCreated.items[1]._id, "OtherItem0000001");

// Static-site client message correlation: only this exact popup, origin and session can answer.
const outgoing = [];
const callerListeners = new Map();
const popup = { closed: false, postMessage(message, target) { outgoing.push([copy(message), target]); } };
const caller = vm.createContext({
    window: {
        open: (url) => { assert.equal(url, foundryOrigin + "/prefix/game"); return popup; },
        addEventListener: (k, fn) => callerListeners.set(k,fn),
        removeEventListener: k => callerListeners.delete(k)
    }, crypto: crypto.webcrypto, URL, setInterval, clearInterval, setTimeout, clearTimeout
});
vm.runInContext(fs.readFileSync(path.join(root, "web/js/foundry-sync.js"), "utf8"),caller);
const client = caller.FoundrySync;
assert.throws(() => client.foundryURL("javascript:alert(1)"));
assert.throws(() => client.foundryURL("https://user:secret@table.example.test"));
const normalized = client.foundryURL(foundryOrigin + "/prefix/join?foo=bar#ignore");
let connected = null;
const channel = client.connect(normalized, (err, world) => { assert.ifError(err); connected = world; });
const token = outgoing[0][0].session;
const tell = (source, origin, data) => callerListeners.get("message")({ source, origin, data: { protocol:"wyrmsheet-foundry/1", session: token, ...data } });
tell({}, foundryOrigin, { kind: "ready", world: { id: "bad" } });
tell(popup, origin, { kind: "ready", world: { id: "bad" } });
assert.equal(connected, null);
tell(popup, foundryOrigin, { kind: "ready", world: { id: "world" } });
assert.equal(connected.id, "world");
const pull = channel.request("pull", { id: actorId });
const id = outgoing.at(-1)[0].id;
assert.equal(outgoing.at(-1)[1], foundryOrigin);
tell(popup, foundryOrigin, { kind: "response", id, ok: true, value: first });
assert.equal((await pull).id, actorId);
channel.close();
assert.equal(callerListeners.has("message"), false);
console.log("Foundry bridge request, permission, stale-write, and origin tests passed.");
