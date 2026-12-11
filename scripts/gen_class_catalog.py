#!/usr/bin/env python3
"""Generate web/js/class-catalog.js from the local 5e.tools instance at localhost:8080."""

import json
import re
import urllib.request

BASE_URL = "http://localhost:8080/data"

VALID_SOURCES = {"PHB", "XGE", "TCE", "SCAG", "DMG", "FTD", "VRGR", "ERLW", "EGW", "MTF", "VGM", "MPMM"}

SCHOOL_NAMES = {
    "A": "Abjuration",
    "C": "Conjuration",
    "D": "Divination",
    "E": "Enchantment",
    "V": "Evocation",
    "I": "Illusion",
    "N": "Necromancy",
    "T": "Transmutation",
}

OPTIONAL_POOL_META = {
    "ED": {
        "label": "Elemental Disciplines (Way of the Four Elements)",
        "className": "Monk",
        "subclassName": "Way of the Four Elements",
        "resourceName": "Ki Points",
    },
    "MV:B": {
        "label": "Combat Superiority Maneuvers (Battle Master)",
        "className": "Fighter",
        "subclassName": "Battle Master",
        "resourceName": "Superiority Dice",
    },
    "AS": {
        "label": "Arcane Shot Options (Arcane Archer)",
        "className": "Fighter",
        "subclassName": "Arcane Archer",
        "resourceName": "Arcane Shot",
    },
    "RN": {
        "label": "Rune Magic Runes (Rune Knight)",
        "className": "Fighter",
        "subclassName": "Rune Knight",
        "resourceName": "Rune",
    },
    "MM": {
        "label": "Metamagic Options (Sorcerer)",
        "className": "Sorcerer",
        "subclassName": "",
        "resourceName": "Sorcery Points",
    },
    "EI": {
        "label": "Eldritch Invocations (Warlock)",
        "className": "Warlock",
        "subclassName": "",
        "resourceName": "",
    },
    "PB": {
        "label": "Pact Boons (Warlock)",
        "className": "Warlock",
        "subclassName": "",
        "resourceName": "",
    },
    "AI": {
        "label": "Artificer Infusions",
        "className": "Artificer",
        "subclassName": "",
        "resourceName": "Infused Items",
    },
    "FS:F": {
        "label": "Fighting Styles (Fighter)",
        "className": "Fighter",
        "subclassName": "",
        "resourceName": "",
    },
    "FS:P": {
        "label": "Fighting Styles (Paladin)",
        "className": "Paladin",
        "subclassName": "",
        "resourceName": "",
    },
    "FS:R": {
        "label": "Fighting Styles (Ranger)",
        "className": "Ranger",
        "subclassName": "",
        "resourceName": "",
    },
    "FS:B": {
        "label": "Fighting Styles (College of Swords Bard)",
        "className": "Bard",
        "subclassName": "College of Swords",
        "resourceName": "",
    },
}


def fetch_json(path):
    with urllib.request.urlopen(f"{BASE_URL}/{path}") as resp:
        return json.loads(resp.read().decode("utf-8"))


def clean_tag(text):
    if not isinstance(text, str):
        return ""

    def repl(m):
        tag, body = m.group(1), m.group(2)
        parts = body.split("|")
        if tag == "dc":
            return "DC " + parts[0]
        if tag == "hit":
            val = parts[0]
            return f"+{val}" if not val.startswith(("+", "-")) else val
        if tag == "filter":
            return parts[0]
        if tag == "recharge":
            return f"(Recharge {parts[0]}–6)" if parts[0] else "(Recharge 6)"
        if len(parts) >= 3 and parts[2]:
            return parts[2]
        return parts[0]

    prev = None
    while prev != text:
        prev = text
        text = re.sub(r"\{@([a-zA-Z0-9_]+)\s+([^{}]+)\}", repl, text)
    return text


def extract_text(entries):
    out = []
    for e in entries or []:
        if isinstance(e, str):
            s = clean_tag(e).strip()
            if s and not s.endswith("optional feature"):
                out.append(s)
        elif isinstance(e, dict):
            t = e.get("type", "")
            if t in ("entries", "inset", "section", "item"):
                nm = clean_tag(e.get("name", "")).strip()
                sub = extract_text(e.get("entries", []) or ([e.get("entry")] if e.get("entry") else []))
                if nm and sub:
                    out.append(f"{nm}: {sub}")
                elif sub:
                    out.append(sub)
            elif t == "options":
                sub = extract_text(e.get("entries", []))
                if sub:
                    out.append(sub)
            elif t == "list":
                for it in e.get("items", []):
                    if isinstance(it, str):
                        out.append("• " + clean_tag(it).strip())
                    elif isinstance(it, dict):
                        nm = clean_tag(it.get("name", "")).strip()
                        sub = extract_text(it.get("entries", []) or ([it.get("entry")] if it.get("entry") else []))
                        out.append(f"• {nm}: {sub}" if nm else f"• {sub}")
            elif t == "abilityDc":
                attr = "/".join(a.upper() for a in e.get("attributes", []))
                out.append(f"{e.get('name', 'Save')} save DC = 8 + your proficiency bonus + your {attr} modifier")
            elif t == "abilityAttackMod":
                attr = "/".join(a.upper() for a in e.get("attributes", []))
                out.append(f"{e.get('name', 'Spell')} attack modifier = your proficiency bonus + your {attr} modifier")
    return "\n\n".join(filter(None, out))


def format_spell_time(times):
    if not times:
        return "Action"
    t = times[0]
    num = t.get("number", 1)
    unit = t.get("unit", "action")
    if unit == "action":
        return "Action" if num == 1 else f"{num} Actions"
    if unit == "bonus":
        return "Bonus Action"
    if unit == "reaction":
        return "Reaction"
    return f"{num} {unit}" + ("s" if num != 1 else "")


def format_spell_range(rng):
    if not rng:
        return ""
    rtype = rng.get("type", "")
    dist = rng.get("distance", {})
    dtype = dist.get("type", "")
    amt = dist.get("amount", "")
    if rtype == "point":
        if dtype in ("self", "touch", "sight", "unlimited"):
            return dtype.capitalize()
        return f"{amt} {dtype}"
    if rtype in ("radius", "cone", "line", "hemisphere", "sphere", "cube"):
        return f"Self ({amt}-{dtype} {rtype})"
    return str(dtype)


def format_spell_duration(durs):
    if not durs:
        return ""
    d = durs[0]
    dtype = d.get("type", "")
    if dtype == "instant":
        return "Instantaneous"
    if dtype == "permanent":
        return "Permanent"
    if dtype == "special":
        return "Special"
    if dtype == "timed":
        dur = d.get("duration", {})
        amt = dur.get("amount", 1)
        unit = dur.get("type", "minute")
        unit_str = unit + ("s" if amt != 1 else "")
        conc = "Conc, up to " if d.get("concentration") else ""
        return f"{conc}{amt} {unit_str}"
    return dtype


def format_spell_components(comp):
    if not comp:
        return ""
    parts = []
    if comp.get("v"):
        parts.append("V")
    if comp.get("s"):
        parts.append("S")
    if comp.get("m"):
        m = comp["m"]
        if isinstance(m, dict):
            parts.append(f"M ({clean_tag(m.get('text', ''))})")
        elif isinstance(m, str):
            parts.append(f"M ({clean_tag(m)})")
        else:
            parts.append("M")
    return ", ".join(parts)


def format_spell_full_description(sp, extra_note=""):
    lvl = sp.get("level", 0)
    school = SCHOOL_NAMES.get(sp.get("school", ""), "").lower()
    if lvl == 0:
        header = f"{school.capitalize()} cantrip"
    else:
        ord_map = {1: "1st", 2: "2nd", 3: "3rd"}
        lvl_str = ord_map.get(lvl, f"{lvl}th")
        ritual = " (ritual)" if sp.get("meta", {}).get("ritual") else ""
        header = f"{lvl_str}-level {school}{ritual}"

    t_str = format_spell_time(sp.get("time"))
    r_str = format_spell_range(sp.get("range"))
    c_str = format_spell_components(sp.get("components"))
    d_str = format_spell_duration(sp.get("duration"))

    meta_lines = [
        header,
        f"Casting Time: {t_str}",
        f"Range: {r_str}",
        f"Components: {c_str}",
        f"Duration: {d_str}",
    ]
    body = extract_text(sp.get("entries", []))
    higher = extract_text(sp.get("entriesHigherLevel", []))
    blocks = ["\n".join(meta_lines), body]
    if higher:
        blocks.append(higher)
    if extra_note:
        blocks.append(extra_note)
    return "\n\n".join(filter(None, blocks))


def infer_feature_meta(name, text, class_name="", subclass_name=""):
    low = text.lower()
    nlow = name.lower()

    action = "Passive"
    if (
        "as a bonus action" in low
        or "bonus action on your turn" in low
        or "use your bonus action" in low
        or "use a bonus action" in low
        or "immediately after you take the attack action" in low
    ):
        action = "Bonus Action"
    elif "use your reaction" in low or "as a reaction" in low:
        action = "Reaction"
    elif "as an action" in low or "use your action" in low:
        action = "Action"
    elif "when you hit" in low or "when you miss" in low or "when you roll" in low or "when you fail" in low:
        action = "On Hit / Trigger"
    elif "you can spend" in low or "you can expend" in low:
        action = "Special"

    if nlow == "martial arts":
        return "Bonus Action / Passive", "", "", 0, 0
    if nlow in ("ki", "ki points"):
        return "Passive", "Ki Points", "", 0, 0
    if nlow in ("ki-fueled attack", "ki fueled attack"):
        return "Bonus Action", "Ki Points", "Trigger (≥1 Ki spent)", 0, 0
    if nlow == "deflect missiles":
        return "Reaction", "Ki Points", "0–1 Ki", 1, 1
    if nlow == "empty body":
        return "Action", "Ki Points", "4–8 Ki", 4, 8
    if nlow == "shadow arts":
        return "Action", "Ki Points", "2 Ki", 2, 2
    if nlow == "hand of healing":
        return "Action / Flurry", "Ki Points", "1 Ki", 1, 1
    if nlow == "hand of harm":
        return "On Hit", "Ki Points", "1 Ki", 1, 1
    if nlow == "wholeness of body":
        return "Action", "Wholeness of Body", "1/Long Rest", 1, 1
    if nlow == "quivering palm":
        return "On Hit / Action", "Ki Points", "3 Ki", 3, 3
    if nlow == "sharpen the blade":
        return "Bonus Action", "Ki Points", "1–3 Ki", 1, 3
    if nlow == "deft strike":
        return "On Hit", "Ki Points", "1 Ki", 1, 1
    if nlow == "searing arc strike":
        return "Bonus Action", "Ki Points", "2+ Ki", 2, 6
    if nlow == "rage":
        return "Bonus Action", "Rage", "1 Rage", 1, 1
    if nlow == "second wind":
        return "Bonus Action", "Second Wind", "1 Use", 1, 1
    if nlow.startswith("action surge"):
        return "Special (Free)", "Action Surge", "1 Use", 1, 1
    if nlow.startswith("indomitable"):
        return "On Failed Save", "Indomitable", "1 Use", 1, 1
    if nlow.startswith("bardic inspiration"):
        return "Bonus Action", "Bardic Inspiration", "1 Die", 1, 1
    if nlow.startswith("channel divinity"):
        return action if action != "Passive" else "Action", "Channel Divinity", "1 Use", 1, 1
    if nlow == "wild shape":
        return "Action / Bonus Action", "Wild Shape", "1 Use", 1, 1
    if nlow == "lay on hands":
        return "Action", "Lay on Hands", "1+ HP", 5, 25
    if nlow == "divine sense":
        return "Action", "Divine Sense", "1 Use", 1, 1
    if nlow == "flash of genius":
        return "Reaction", "Flash of Genius", "1 Use", 1, 1
    if nlow == "arcane recovery":
        return "Short Rest", "Arcane Recovery", "1 Use", 1, 1

    if "if you spend 1 ki point or more" not in low:
        m = re.search(r"spend (\d+) to (\d+) ki points?", low)
        if m:
            c1, c2 = int(m.group(1)), int(m.group(2))
            return action, "Ki Points", f"{c1}–{c2} Ki", c1, c2
        m = re.search(r"spend (\d+) ki points?", low)
        if m:
            c1 = int(m.group(1))
            return action, "Ki Points", f"{c1} Ki", c1, c1

    m = re.search(r"spend (\d+) to (\d+) sorcery points?", low)
    if m:
        c1, c2 = int(m.group(1)), int(m.group(2))
        return action, "Sorcery Points", f"{c1}–{c2} SP", c1, c2
    m = re.search(r"spend (\d+) sorcery points?", low)
    if m:
        c1 = int(m.group(1))
        return action, "Sorcery Points", f"{c1} SP", c1, c1

    if "expend one superiority die" in low or "spend one superiority die" in low:
        return action, "Superiority Dice", "1 Die", 1, 1
    if "expend one use of your bardic inspiration" in low or "expending one of your uses of bardic inspiration" in low:
        return action, "Bardic Inspiration", "1 Die", 1, 1
    if "use your channel divinity" in low:
        return action if action != "Passive" else "Action", "Channel Divinity", "1 Use", 1, 1
    if "expend a use of your wild shape" in low or "expend one use of your wild shape" in low or "expending a use of your wild shape" in low:
        return action, "Wild Shape", "1 Use", 1, 1
    if "expend one psionic energy die" in low:
        return action, "Psionic Energy Dice", "1 Die", 1, 1

    return action, "", "", 0, 0


def main():
    # 1. Load all classic spells
    sidx = fetch_json("spells/index.json")
    spells_by_name = {}
    for src, fname in sidx.items():
        if src == "XPHB":
            continue
        sdata = fetch_json(f"spells/{fname}")
        for sp in sdata.get("spell", []):
            key = sp["name"].lower()
            if key not in spells_by_name or sp.get("source") == "PHB":
                spells_by_name[key] = sp

    # 2. Load classes and subclasses
    cidx = fetch_json("class/index.json")
    classes_out = {}
    referenced_spells = set()

    for k, fname in sorted(cidx.items()):
        if k in ("mystic", "sidekick"):
            continue
        cdata = fetch_json(f"class/{fname}")
        cls = [c for c in cdata["class"] if c.get("edition") == "classic" or c["source"] in ("PHB", "TCE", "ERLW")][0]
        cname = cls["name"]
        csource = cls["source"]
        hd = cls.get("hd", {}).get("faces", 8)
        sub_title = cls.get("subclassTitle", "Subclass")
        is_caster = bool(cls.get("casterProgression"))

        sub_placeholders = set()
        subclass_level = 3
        for cf in cls.get("classFeatures", []):
            if isinstance(cf, dict) and cf.get("gainSubclassFeature"):
                parts = cf["classFeature"].split("|")
                sub_placeholders.add(parts[0])
                if len(parts) >= 4 and parts[3].isdigit():
                    lvl = int(parts[3])
                    if lvl < subclass_level or subclass_level == 3:
                        if len(sub_placeholders) == 1:
                            subclass_level = lvl

        # Extract mechanical class features
        cfs_out = []
        seen_cf = set()
        for f in cdata.get("classFeature", []):
            if f.get("classSource") != csource or f.get("source") not in VALID_SOURCES:
                continue
            fname_feat = f["name"]
            flvl = f.get("level", 1)
            fsrc = f.get("source", "PHB")
            if fname_feat in sub_placeholders or fname_feat.startswith("Ability Score Improvement"):
                continue
            if fname_feat.startswith("Optional Rule:"):
                continue
            dedup_key = (fname_feat.lower(), flvl)
            if dedup_key in seen_cf:
                continue
            seen_cf.add(dedup_key)

            desc = extract_text(f.get("entries", []))
            act, rname, rcost, cmin, cmax = infer_feature_meta(fname_feat, desc, cname)
            is_tce_opt = fsrc == "TCE" and csource != "TCE"
            choice_pool = ""
            choice_count = 0
            choice_options = []
            fn_low = fname_feat.lower()
            if fn_low == "fighting style":
                choice_pool = f"FS:{cname[0]}"
                choice_count = 1
            elif fn_low == "eldritch invocations":
                choice_pool = "EI"
                choice_count = 2
            elif fn_low == "pact boon":
                choice_pool = "PB"
                choice_count = 1
            elif fn_low == "metamagic":
                choice_pool = "MM"
                choice_count = 2 if flvl == 3 else 1
            elif fn_low == "metamagic options":
                choice_pool = "MM"
                choice_count = 0
            elif fn_low in ("infuse item", "infusions known"):
                choice_pool = "AI"
                choice_count = 4 if fn_low == "infusions known" else 0

            feat_dict = {
                "name": fname_feat,
                "level": flvl,
                "source": f"{cname} {flvl}" + (f" ({fsrc})" if fsrc != "PHB" else ""),
                "category": "optional" if is_tce_opt else "class",
                "isTceOptional": is_tce_opt,
                "actionType": act,
                "resourceName": rname,
                "resourceCost": rcost,
                "costAmount": cmin,
                "costMax": cmax,
                "description": desc,
            }
            if choice_pool:
                feat_dict["choicePool"] = choice_pool
                feat_dict["choiceCount"] = choice_count
            if choice_options:
                feat_dict["choiceOptions"] = choice_options
            cfs_out.append(feat_dict)
        cfs_out.sort(key=lambda x: (x["level"], 0 if x["category"] == "class" else 1, x["name"]))

        # Extract subclasses
        subclasses_out = []
        seen_sub = set()
        for sc in cdata.get("subclass", []):
            if sc.get("classSource") != csource or sc.get("source") not in VALID_SOURCES:
                continue
            if sc.get("edition") == "one":
                continue
            sc_name = sc["name"]
            sc_short = sc.get("shortName", sc_name)
            sc_src = sc.get("source", "PHB")
            if sc_name.lower() in seen_sub:
                continue
            seen_sub.add(sc_name.lower())

            # First pass on subclass features: collect all subclassFeature objects for this subclass
            raw_scfs = []
            option_child_keys = set()
            scf_by_name_lvl = {}
            for scf in cdata.get("subclassFeature", []):
                if scf.get("classSource") != csource or scf.get("subclassShortName") != sc_short:
                    continue
                if scf.get("source") not in VALID_SOURCES:
                    continue
                raw_scfs.append(scf)
                scf_by_name_lvl[(scf["name"], scf.get("level", subclass_level))] = scf
                for e in scf.get("entries", []):
                    if isinstance(e, dict) and e.get("type") == "options":
                        refs = [
                            r.get("subclassFeature", "").split("|")[0]
                            for r in e.get("entries", [])
                            if isinstance(r, dict) and r.get("type") == "refSubclassFeature"
                        ]
                        # If count == 1 or mutual-exclusive sub-options (Totem Spirit, Storm Aura, Hunter's Prey, etc.), mark children
                        if e.get("count") == 1 or sc_short in ("Totem Warrior", "Storm Herald", "Hunter"):
                            for rname_child in refs:
                                option_child_keys.add((rname_child.lower(), scf.get("level", subclass_level)))

            # Check if additionalSpells has multiple mutually-exclusive cantrip choice blocks (e.g. Arcane Archer Prestidigitation vs Druidcraft, Path of the Giant)
            cantrip_choices_by_lvl = {}
            if not is_caster and not sc.get("casterProgression"):
                for asp in sc.get("additionalSpells", []):
                    for key_type in ("known", "innate"):
                        for lvl_str, sp_list in (asp.get(key_type) or {}).items():
                            if not isinstance(sp_list, list):
                                continue
                            lvl_num = int(lvl_str) if str(lvl_str).isdigit() else subclass_level
                            for sp_raw in sp_list:
                                if isinstance(sp_raw, str) and ("#c" in sp_raw or key_type == "known"):
                                    sp_clean = sp_raw.split("#")[0].split("|")[0].strip().lower()
                                    sp_obj = spells_by_name.get(sp_clean)
                                    if sp_obj:
                                        cantrip_choices_by_lvl.setdefault(lvl_num, []).append(sp_obj)

            sc_features = []
            seen_scf = set()
            for scf in raw_scfs:
                scf_name = scf["name"]
                scf_lvl = scf.get("level", subclass_level)
                # Skip top-level subclass lore wrapper if it has refSubclassFeature children
                has_refs = any(isinstance(e, dict) and e.get("type") == "refSubclassFeature" for e in scf.get("entries", []))
                if scf_name == sc_name and has_refs:
                    continue
                if (scf_name.lower(), scf_lvl) in option_child_keys:
                    continue
                dedup_scf = (scf_name.lower(), scf_lvl)
                if dedup_scf in seen_scf:
                    continue
                seen_scf.add(dedup_scf)

                desc = extract_text(scf.get("entries", []))
                act, rname, rcost, cmin, cmax = infer_feature_meta(scf_name, desc, cname, sc_name)
                choice_pool = ""
                choice_count = 0
                choice_options = []

                scf_low = scf_name.lower()
                if scf_low in ("arcane shot", "arcane shot options", "additional arcane shot option"):
                    choice_pool = "AS"
                    choice_count = 2 if scf_low in ("arcane shot", "arcane shot options") else 1
                elif scf_low in ("maneuvers", "maneuver options", "additional maneuvers"):
                    choice_pool = "MV:B"
                    choice_count = 3 if scf_low in ("maneuvers", "maneuver options") else 2
                elif scf_low in ("elemental disciplines", "disciple of the elements", "extra elemental discipline"):
                    choice_pool = "ED"
                    choice_count = 2 if scf_lvl == 3 else 1
                elif scf_low in ("rune carver", "additional rune known"):
                    choice_pool = "RN"
                    choice_count = 2 if scf_lvl == 3 else 1
                elif scf_low == "fighting style" and sc_short == "Swords":
                    choice_pool = "FS:B"
                    choice_count = 1

                # Check inline refSubclassFeature choice options (e.g. Totem Spirit, Hunter's Prey, Storm Aura)
                for e in scf.get("entries", []):
                    if isinstance(e, dict) and e.get("type") == "options":
                        for r in e.get("entries", []):
                            if isinstance(r, dict) and r.get("type") == "refSubclassFeature":
                                child_nm = r.get("subclassFeature", "").split("|")[0]
                                if (child_nm.lower(), scf_lvl) in option_child_keys:
                                    child_scf = scf_by_name_lvl.get((child_nm, scf_lvl))
                                    if child_scf:
                                        cdesc = extract_text(child_scf.get("entries", []))
                                        cact, crname, crcost, ccmin, ccmax = infer_feature_meta(child_nm, cdesc, cname, sc_name)
                                        choice_options.append({
                                            "name": f"{scf_name}: {child_nm}",
                                            "label": child_nm,
                                            "level": scf_lvl,
                                            "source": f"{sc_name} {scf_lvl}",
                                            "category": "subclass",
                                            "actionType": cact,
                                            "resourceName": crname,
                                            "resourceCost": crcost,
                                            "costAmount": ccmin,
                                            "costMax": ccmax,
                                            "description": cdesc,
                                        })
                                        choice_count = e.get("count") or 1

                # Check mutually-exclusive cantrip choices (e.g. Arcane Archer Lore: Prestidigitation or Druidcraft)
                if scf_lvl in cantrip_choices_by_lvl and len(cantrip_choices_by_lvl[scf_lvl]) > 1 and (
                    "cantrip" in desc.lower() or "prestidigitation" in desc.lower() or "druidcraft" in desc.lower()
                ):
                    for sp_obj in cantrip_choices_by_lvl[scf_lvl]:
                        referenced_spells.add(sp_obj["name"].lower())
                        choice_options.append({
                            "name": f"{scf_name}: {sp_obj['name']}",
                            "label": sp_obj["name"],
                            "level": scf_lvl,
                            "source": f"{sc_name} {scf_lvl}",
                            "category": "feature_spell",
                            "actionType": format_spell_time(sp_obj.get("time")),
                            "resourceName": "",
                            "resourceCost": "Cantrip",
                            "costAmount": 0,
                            "costMax": 0,
                            "range": format_spell_range(sp_obj.get("range")),
                            "duration": format_spell_duration(sp_obj.get("duration")),
                            "description": format_spell_full_description(sp_obj),
                        })
                    choice_count = 1

                scf_dict = {
                    "name": scf_name,
                    "level": scf_lvl,
                    "source": f"{sc_name} {scf_lvl}" + (f" ({sc_src})" if sc_src != "PHB" else ""),
                    "category": "subclass",
                    "actionType": act,
                    "resourceName": rname,
                    "resourceCost": rcost,
                    "costAmount": cmin,
                    "costMax": cmax,
                    "description": desc,
                }
                if choice_pool:
                    scf_dict["choicePool"] = choice_pool
                    scf_dict["choiceCount"] = choice_count
                if choice_options:
                    scf_dict["choiceOptions"] = choice_options
                    scf_dict["choiceCount"] = choice_count or 1
                sc_features.append(scf_dict)

            # Extract innate / resource-cast feature spells from additionalSpells (excluding mutually-exclusive cantrip choice blocks)
            for asp in sc.get("additionalSpells", []):
                res_label = asp.get("resourceName", "")
                res_pool = "Ki Points" if res_label.lower() == "ki" else res_label
                # 1. Known cantrips on non-casters (like Way of Shadow's Minor Illusion) — skip if part of a multi-option cantrip choice
                if not is_caster and not sc.get("casterProgression"):
                    for lvl_str, sp_list in (asp.get("known") or {}).items():
                        lvl_num = int(lvl_str) if str(lvl_str).isdigit() else subclass_level
                        if len(cantrip_choices_by_lvl.get(lvl_num, [])) > 1:
                            continue
                        for sp_raw in sp_list:
                            if not isinstance(sp_raw, str):
                                continue
                            sp_clean = sp_raw.split("#")[0].split("|")[0].strip().lower()
                            sp_obj = spells_by_name.get(sp_clean)
                            if not sp_obj:
                                continue
                            referenced_spells.add(sp_clean)
                            prefix = "Shadow Arts: " if sc_short == "Shadow" and cname == "Monk" else ""
                            sc_features.append({
                                "name": f"{prefix}{sp_obj['name']}",
                                "level": lvl_num,
                                "source": f"{sc_name} {lvl_num}",
                                "category": "feature_spell",
                                "actionType": format_spell_time(sp_obj.get("time")),
                                "resourceName": res_pool,
                                "resourceCost": "0 Ki (Cantrip)" if res_pool == "Ki Points" else "Cantrip",
                                "costAmount": 0,
                                "costMax": 0,
                                "range": format_spell_range(sp_obj.get("range")),
                                "duration": format_spell_duration(sp_obj.get("duration")),
                                "description": format_spell_full_description(sp_obj),
                            })

                # 2. Innate spells (resource-powered, ritual, daily, or at-will)
                for lvl_str, innate_block in (asp.get("innate") or {}).items():
                    lvl_num = int(lvl_str) if str(lvl_str).isdigit() else subclass_level
                    if isinstance(innate_block, list):
                        if len(cantrip_choices_by_lvl.get(lvl_num, [])) > 1 and any(
                            isinstance(s, str) and "#c" in s for s in innate_block
                        ):
                            continue
                        for sp_raw in innate_block:
                            if not isinstance(sp_raw, str):
                                continue
                            sp_clean = sp_raw.split("#")[0].split("|")[0].strip().lower()
                            sp_obj = spells_by_name.get(sp_clean)
                            if not sp_obj:
                                continue
                            referenced_spells.add(sp_clean)
                            sc_features.append({
                                "name": f"{sc_short}: {sp_obj['name']}",
                                "level": lvl_num,
                                "source": f"{sc_name} {lvl_num}",
                                "category": "feature_spell",
                                "actionType": format_spell_time(sp_obj.get("time")),
                                "resourceName": res_pool,
                                "resourceCost": "Innate",
                                "costAmount": 0,
                                "costMax": 0,
                                "range": format_spell_range(sp_obj.get("range")),
                                "duration": format_spell_duration(sp_obj.get("duration")),
                                "description": format_spell_full_description(sp_obj),
                            })
                    elif isinstance(innate_block, dict):
                        # Resource-powered (e.g. Way of Shadow 2 Ki spells, Sun Soul 2 Ki Burning Hands)
                        for cost_key, sp_list in (innate_block.get("resource") or {}).items():
                            cost_val = int(cost_key) if str(cost_key).isdigit() else 1
                            for sp_raw in sp_list:
                                if not isinstance(sp_raw, str):
                                    continue
                                sp_clean = sp_raw.split("#")[0].split("|")[0].strip().lower()
                                sp_obj = spells_by_name.get(sp_clean)
                                if not sp_obj:
                                    continue
                                referenced_spells.add(sp_clean)
                                prefix = (
                                    "Shadow Arts: "
                                    if sc_short == "Shadow" and cname == "Monk"
                                    else ("Searing Arc Strike: " if sc_short == "Sun Soul" else f"{sc_short}: ")
                                )
                                extra = (
                                    f"Cast via {prefix.rstrip(': ')} by spending {cost_val} {res_label or 'resource'} point(s) without material components."
                                    if res_label
                                    else ""
                                )
                                act_type = "Bonus Action" if sc_short == "Sun Soul" else format_spell_time(sp_obj.get("time"))
                                sc_features.append({
                                    "name": f"{prefix}{sp_obj['name']}",
                                    "level": lvl_num,
                                    "source": f"{sc_name} {lvl_num}",
                                    "category": "feature_spell",
                                    "actionType": act_type,
                                    "resourceName": res_pool or "Ki Points",
                                    "resourceCost": f"{cost_val} {res_label or 'Ki'}",
                                    "costAmount": cost_val,
                                    "costMax": cost_val,
                                    "range": format_spell_range(sp_obj.get("range")),
                                    "duration": format_spell_duration(sp_obj.get("duration")),
                                    "description": format_spell_full_description(sp_obj, extra),
                                })
                        # Ritual spells (e.g. Totem Warrior Beast Sense / Speak with Animals)
                        for sp_raw in (innate_block.get("ritual") or []):
                            if not isinstance(sp_raw, str):
                                continue
                            sp_clean = sp_raw.split("#")[0].split("|")[0].strip().lower()
                            sp_obj = spells_by_name.get(sp_clean)
                            if not sp_obj:
                                continue
                            referenced_spells.add(sp_clean)
                            sc_features.append({
                                "name": f"{sc_short}: {sp_obj['name']} (Ritual)",
                                "level": lvl_num,
                                "source": f"{sc_name} {lvl_num}",
                                "category": "feature_spell",
                                "actionType": "Ritual",
                                "resourceName": "",
                                "resourceCost": "Ritual only",
                                "costAmount": 0,
                                "costMax": 0,
                                "range": format_spell_range(sp_obj.get("range")),
                                "duration": format_spell_duration(sp_obj.get("duration")),
                                "description": format_spell_full_description(sp_obj),
                            })
                        # Daily spells (e.g. Open Hand Sanctuary, Psi Warrior Telekinesis)
                        for per_day, sp_list in (innate_block.get("daily") or {}).items():
                            uses = str(per_day).rstrip("e")
                            for sp_raw in sp_list:
                                if not isinstance(sp_raw, str):
                                    continue
                                sp_clean = sp_raw.split("#")[0].split("|")[0].strip().lower()
                                sp_obj = spells_by_name.get(sp_clean)
                                if not sp_obj:
                                    continue
                                referenced_spells.add(sp_clean)
                                sc_features.append({
                                    "name": f"{sc_short}: {sp_obj['name']}",
                                    "level": lvl_num,
                                    "source": f"{sc_name} {lvl_num}",
                                    "category": "feature_spell",
                                    "actionType": format_spell_time(sp_obj.get("time")),
                                    "resourceName": "",
                                    "resourceCost": f"{uses}/Long Rest",
                                    "costAmount": 0,
                                    "costMax": 0,
                                    "range": format_spell_range(sp_obj.get("range")),
                                    "duration": format_spell_duration(sp_obj.get("duration")),
                                    "description": format_spell_full_description(sp_obj),
                                })

            sc_features.sort(key=lambda x: (x["level"], 0 if x["category"] == "subclass" else 1, x["name"]))
            subclasses_out.append({
                "name": sc_name,
                "shortName": sc_short,
                "source": sc_src,
                "isSpellcaster": bool(sc.get("casterProgression")),
                "features": sc_features,
            })

        classes_out[cname] = {
            "name": cname,
            "source": csource,
            "hd": hd,
            "subclassTitle": sub_title,
            "subclassLevel": subclass_level,
            "isSpellcaster": is_caster,
            "saveProficiencies": cls.get("proficiency", []),
            "features": cfs_out,
            "subclasses": subclasses_out,
        }

    # 3. Extract optional feature pools (Elemental Disciplines, Battle Master Maneuvers, Metamagic, Invocations, etc.)
    opt_data = fetch_json("optionalfeatures.json")
    pools_out = {}
    for code, meta in OPTIONAL_POOL_META.items():
        pools_out[code] = {
            "code": code,
            "label": meta["label"],
            "className": meta["className"],
            "subclassName": meta["subclassName"],
            "resourceName": meta["resourceName"],
            "items": [],
        }

    for f in opt_data.get("optionalfeature", []):
        if f.get("source") not in VALID_SOURCES:
            continue
        ftypes = [ft for ft in f.get("featureType", []) if ft in pools_out]
        if not ftypes:
            continue
        fname_opt = f["name"]
        fsrc = f.get("source", "PHB")
        desc = extract_text(f.get("entries", []))

        # Check level prerequisite
        lvl_req = 1
        for pr in f.get("prerequisite", []):
            if isinstance(pr, dict) and isinstance(pr.get("level"), dict):
                lvl_req = pr["level"].get("level", 1)

        for ft in ftypes:
            pool = pools_out[ft]
            act, rname, rcost, cmin, cmax = infer_feature_meta(fname_opt, desc, pool["className"], pool["subclassName"])
            if not rname and pool["resourceName"]:
                rname = pool["resourceName"]

            # Check explicit consumes field or innate spell Ki cost
            cons = f.get("consumes")
            if isinstance(cons, dict):
                amt = cons.get("amount", cons.get("amountMin", 1))
                amt_max = cons.get("amountMax", amt)
                cmin = amt
                cmax = amt_max
                if ft == "MV:B":
                    rname = "Superiority Dice"
                    rcost = "1 Die"
                elif ft == "MM":
                    rname = "Sorcery Points"
                    rcost = f"{cmin}–{cmax} SP" if cmax > cmin else f"{cmin} SP"
                elif ft == "AS":
                    rname = "Arcane Shot"
                    rcost = "1 Shot"

            # Check Elemental Discipline spell Ki cost
            rng_str = ""
            dur_str = ""
            for asp in f.get("additionalSpells", []):
                for _, blk in (asp.get("innate") or {}).items():
                    if isinstance(blk, dict):
                        for cost_k, sp_list in (blk.get("resource") or {}).items():
                            if str(cost_k).isdigit():
                                cmin = int(cost_k)
                                cmax = cmin
                                rname = "Ki Points"
                                rcost = f"{cmin} Ki"
                            for sp_raw in sp_list:
                                if isinstance(sp_raw, str):
                                    sp_clean = sp_raw.split("#")[0].split("|")[0].strip().lower()
                                    sp_obj = spells_by_name.get(sp_clean)
                                    if sp_obj:
                                        referenced_spells.add(sp_clean)
                                        rng_str = format_spell_range(sp_obj.get("range"))
                                        dur_str = format_spell_duration(sp_obj.get("duration"))
                                        desc = desc + "\n\n" + format_spell_full_description(sp_obj)

            pool["items"].append({
                "name": fname_opt,
                "level": lvl_req,
                "source": f"{pool['label'].split(' (')[0]} ({fsrc})",
                "category": "optional",
                "actionType": act,
                "resourceName": rname,
                "resourceCost": rcost,
                "costAmount": cmin,
                "costMax": cmax,
                "range": rng_str,
                "duration": dur_str,
                "description": desc,
            })

    for pool in pools_out.values():
        pool["items"].sort(key=lambda x: (x["level"], x["name"]))

    # 4. Extract Feats from feats.json
    feats_data = fetch_json("feats.json")
    feats_out = {}
    for ft in feats_data.get("feat", []):
        if ft.get("source") not in VALID_SOURCES or ft.get("edition") == "one":
            continue
        ft_name = ft["name"]
        ft_src = ft.get("source", "PHB")
        desc = extract_text(ft.get("entries", []))
        act, rname, rcost, cmin, cmax = infer_feature_meta(ft_name, desc)
        if ft_name == "Fey Touched":
            act = "Bonus Action / Action"
            rname = "Fey Touched"
            rcost = "1/Long Rest each"
        elif ft_name == "Shadow Touched":
            act = "Action"
            rname = "Shadow Touched"
            rcost = "1/Long Rest each"
        elif ft_name == "Magic Initiate":
            act = "Action"
            rname = "Magic Initiate (1st-Lvl Spell)"
            rcost = "1/Long Rest"
            cmin = 1
            cmax = 1
        elif ft_name == "Lucky":
            act = "Special (Trigger)"
            rname = "Luck Points"
            rcost = "1 Luck"
            cmin = 1
            cmax = 1
        elif ft_name == "Heavy Armor Master":
            act = "Passive (DR 3)"
        elif ft_name == "Shield Master":
            act = "Bonus Action / Reaction / Passive"
        elif ft_name == "Telekinetic":
            act = "Bonus Action"
        elif ft_name == "Telepathic":
            act = "Action / Passive"
            rname = "Telepathic: Detect Thoughts"
            rcost = "1/Long Rest"
            cmin = 1
            cmax = 1
        elif ft_name == "Fey Teleportation":
            act = "Bonus Action"
            rname = "Fey Teleportation: Misty Step"
            rcost = "1/Short Rest"
            cmin = 1
            cmax = 1

        choice_pool = ""
        choice_count = 0
        if ft_name == "Eldritch Adept":
            choice_pool = "EI"
            choice_count = 1
        elif ft_name == "Fighting Initiate":
            choice_pool = "FS:F"
            choice_count = 1
        elif ft_name == "Martial Adept":
            choice_pool = "MV:B"
            choice_count = 2
        elif ft_name == "Metamagic Adept":
            choice_pool = "MM"
            choice_count = 2
        elif ft_name == "Fey Touched":
            choice_pool = "SPELL:FEY_TOUCHED"
            choice_count = 1
        elif ft_name == "Shadow Touched":
            choice_pool = "SPELL:SHADOW_TOUCHED"
            choice_count = 1
        elif ft_name == "Magic Initiate":
            choice_pool = "SPELL:MAGIC_INITIATE"
            choice_count = 3
        elif ft_name == "Ritual Caster":
            choice_pool = "SPELL:RITUAL_1"
            choice_count = 2
        elif ft_name == "Spell Sniper":
            choice_pool = "SPELL:CANTRIP"
            choice_count = 1
        elif ft_name == "Artificer Initiate":
            choice_pool = "SPELL:MAGIC_INITIATE"
            choice_count = 2
        elif ft_name == "Aberrant Dragonmark":
            choice_pool = "SPELL:MAGIC_INITIATE"
            choice_count = 2
        elif ft_name == "Wood Elf Magic":
            choice_pool = "SPELL:CANTRIP"
            choice_count = 1

        feat_entry = {
            "name": ft_name,
            "level": 1,
            "source": f"Feat ({ft_src})",
            "category": "feat",
            "actionType": act,
            "resourceName": rname,
            "resourceCost": rcost,
            "costAmount": cmin,
            "costMax": cmax,
            "description": desc,
        }
        if choice_pool:
            feat_entry["choicePool"] = choice_pool
            feat_entry["choiceCount"] = choice_count
        feats_out[ft_name] = feat_entry

    # 5. Extract Races & Subraces from races.json
    races_data = fetch_json("races.json")
    base_races = {}
    for r in races_data.get("race", []):
        if r.get("source") not in VALID_SOURCES or r.get("edition") == "one":
            continue
        base_races[(r["name"], r["source"])] = r

    races_out = {}
    SKIP_RACE_TRAITS = {"age", "size", "speed", "alignment", "languages", "language", "creature type"}

    def extract_race_traits(entries, label_src):
        traits = []
        for e in entries or []:
            if not isinstance(e, dict) or not e.get("name"):
                continue
            tname = clean_tag(e["name"]).strip()
            if tname.lower() in SKIP_RACE_TRAITS:
                continue
            tdesc = extract_text(e.get("entries", []))
            if not tdesc:
                continue
            act, rname, rcost, cmin, cmax = infer_feature_meta(tname, tdesc)
            if tname == "Fey Step":
                act = "Bonus Action"
                rname = "Fey Step"
                rcost = "1 Use"
                cmin = 1
                cmax = 1
            elif tname == "Breath Weapon":
                act = "Action"
                rname = "Breath Weapon"
                rcost = "1 Use"
                cmin = 1
                cmax = 1
            elif tname == "Relentless Endurance":
                act = "On 0 HP (Trigger)"
                rname = "Relentless Endurance"
                rcost = "1/Long Rest"
                cmin = 1
                cmax = 1
            elif tname == "Stone's Endurance":
                act = "Reaction"
                rname = "Stone's Endurance"
                rcost = "1 Use"
                cmin = 1
                cmax = 1
            elif tname == "Healing Hands":
                act = "Action"
                rname = "Healing Hands"
                rcost = "1/Long Rest"
                cmin = 1
                cmax = 1
            elif tname == "Hidden Step":
                act = "Bonus Action"
                rname = "Hidden Step"
                rcost = "1 Use"
                cmin = 1
                cmax = 1
            elif tname == "Blessing of the Raven Queen":
                act = "Bonus Action"
                rname = "Blessing of the Raven Queen"
                rcost = "1 Use"
                cmin = 1
                cmax = 1
            if tname.lower() == "feat" and "human" in label_src.lower():
                tname = "Variant Human: Feat"
            elif tname.lower() == "feat" and "custom lineage" in label_src.lower():
                tname = "Custom Lineage: Feat"
            trait_dict = {
                "name": tname,
                "level": 1,
                "source": label_src,
                "category": "racial",
                "actionType": act,
                "resourceName": rname,
                "resourceCost": rcost,
                "costAmount": cmin,
                "costMax": cmax,
                "description": tdesc,
            }
            if "feat" in tname.lower():
                trait_dict["choicePool"] = "FEAT"
                trait_dict["choiceCount"] = 1
            elif tname.lower() == "cantrip":
                trait_dict["choicePool"] = "SPELL:CANTRIP"
                trait_dict["choiceCount"] = 1
            traits.append(trait_dict)
        return traits

    for (rname, rsrc), r in sorted(base_races.items()):
        label = rname if rsrc == "PHB" else f"{rname} ({rsrc})"
        traits = extract_race_traits(r.get("entries", []), f"{rname} ({rsrc})")
        if traits or rname == "Human":
            races_out[label] = {
                "name": label,
                "raceName": rname,
                "subraceName": "",
                "source": rsrc,
                "speed": r.get("speed", 30) if isinstance(r.get("speed"), int) else (r.get("speed", {}).get("walk", 30) if isinstance(r.get("speed"), dict) else 30),
                "traits": traits,
            }

    for sr in races_data.get("subrace", []):
        sr_src = sr.get("source", "")
        r_name = sr.get("raceName", "")
        r_src = sr.get("raceSource", "PHB")
        sr_name = sr.get("name", "")
        if sr_src not in VALID_SOURCES or not sr_name or sr.get("edition") == "one":
            continue
        base_r = base_races.get((r_name, r_src))
        base_traits = extract_race_traits(base_r.get("entries", []), f"{r_name} ({r_src})") if base_r else []
        sub_label = f"{r_name} ({sr_name})" if sr_src in ("PHB", "DMG") else f"{r_name} ({sr_name}, {sr_src})"
        sub_traits = extract_race_traits(sr.get("entries", []), f"{r_name} ({sr_name}, {sr_src})")
        merged = list(base_traits)
        seen_t = {t["name"].lower() for t in merged}
        for st in sub_traits:
            if st["name"].lower() in seen_t:
                merged = [st if t["name"].lower() == st["name"].lower() else t for t in merged]
            else:
                merged.append(st)
                seen_t.add(st["name"].lower())
        races_out[sub_label] = {
            "name": sub_label,
            "raceName": r_name,
            "subraceName": sr_name,
            "source": sr_src,
            "speed": sr.get("speed", 30) if isinstance(sr.get("speed"), int) else 30,
            "traits": merged,
        }

    # 6. Extract Backgrounds from backgrounds.json
    bg_data = fetch_json("backgrounds.json")
    backgrounds_out = {}
    for bg in bg_data.get("background", []):
        if bg.get("source") not in VALID_SOURCES or bg.get("edition") == "one" or bg.get("_copy"):
            continue
        bg_name = bg["name"]
        bg_src = bg.get("source", "PHB")
        bg_feats = []
        for e in bg.get("entries", []):
            if isinstance(e, dict) and (e.get("data", {}).get("isFeature") or (e.get("name") or "").startswith("Feature:")):
                fnm = clean_tag(e.get("name", "")).replace("Feature:", "").strip()
                fdesc = extract_text(e.get("entries", []))
                if fnm and fdesc:
                    bg_feats.append({
                        "name": fnm,
                        "level": 1,
                        "source": f"{bg_name} ({bg_src})",
                        "category": "background",
                        "actionType": "Passive",
                        "resourceName": "",
                        "resourceCost": "",
                        "costAmount": 0,
                        "costMax": 0,
                        "description": fdesc,
                    })
        if bg_feats:
            backgrounds_out[bg_name] = {
                "name": bg_name,
                "source": bg_src,
                "features": bg_feats,
            }

    # 7. Build compact spell lookup for all spells (for converting spells to class features & feat spell choices)
    spell_lookup = {}
    for k, sp in sorted(spells_by_name.items()):
        spell_lookup[k] = {
            "name": sp["name"],
            "level": sp.get("level", 0),
            "school": sp.get("school", ""),
            "ritual": bool(sp.get("meta", {}).get("ritual")),
            "actionType": format_spell_time(sp.get("time")),
            "range": format_spell_range(sp.get("range")),
            "duration": format_spell_duration(sp.get("duration")),
            "description": format_spell_full_description(sp),
        }

    catalog_obj = {
        "classes": classes_out,
        "optionalPools": pools_out,
        "feats": feats_out,
        "races": races_out,
        "backgrounds": backgrounds_out,
        "spells": spell_lookup,
    }

    js_code = (
        '"use strict";\n\n'
        "// Generated from local 5e.tools instance (localhost:8080) via scripts/gen_class_catalog.py\n"
        "var ClassCatalogData = "
        + json.dumps(catalog_obj, ensure_ascii=False, separators=(",", ":"))
        + ";\n"
    )

    with open("web/js/class-catalog.js", "w", encoding="utf-8") as fp:
        fp.write(js_code)

    print(f"Wrote web/js/class-catalog.js ({len(js_code) // 1024} KB)")
    print(
        f"Classes: {len(classes_out)}, Optional Pools: {len(pools_out)}, "
        f"Feats: {len(feats_out)}, Races: {len(races_out)}, Backgrounds: {len(backgrounds_out)}, Spells: {len(spell_lookup)}"
    )


if __name__ == "__main__":
    main()
