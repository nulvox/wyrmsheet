package character

import (
	"bytes"
	"encoding/json"
	"fmt"
	"html"
	"reflect"
	"regexp"
	"strconv"
	"strings"
)

// FoundryActor is the original Actor document retained alongside the editable projection.
// It is intentionally kept out of share links: it can hold GM notes, effects, and module flags.
type FoundryActor = json.RawMessage

type foundryObject map[string]any

var foundryAbility = map[string]string{
	"strength": "str", "dexterity": "dex", "constitution": "con",
	"intelligence": "int", "wisdom": "wis", "charisma": "cha",
}
var foundrySkill = map[string]string{
	"acrobatics": "acr", "animal_handling": "ani", "arcana": "arc", "athletics": "ath",
	"deception": "dec", "history": "his", "insight": "ins", "intimidation": "itm",
	"investigation": "inv", "medicine": "med", "nature": "nat", "perception": "prc",
	"performance": "prf", "persuasion": "per", "religion": "rel", "sleight_of_hand": "slt",
	"stealth": "ste", "survival": "sur",
}

func asFoundryObject(v any) foundryObject {
	m, _ := v.(map[string]any)
	return m
}

func foundryGet(m foundryObject, path ...string) any {
	var v any = map[string]any(m)
	for _, key := range path {
		v = asFoundryObject(v)[key]
	}
	return v
}

func foundrySet(m foundryObject, v any, path ...string) {
	for _, key := range path[:len(path)-1] {
		child := asFoundryObject(m[key])
		if child == nil {
			child = make(map[string]any)
			m[key] = map[string]any(child)
		}
		m = child
	}
	m[path[len(path)-1]] = v
}

func foundryText(v any) string {
	switch x := v.(type) {
	case string:
		return x
	case json.Number:
		return x.String()
	case float64:
		return strconv.FormatFloat(x, 'f', -1, 64)
	case int:
		return strconv.Itoa(x)
	default:
		return ""
	}
}

func foundryInt(v any) int {
	n, _ := strconv.Atoi(foundryText(v))
	return n
}

func foundryInteger(s string) (int, bool) {
	n, err := strconv.Atoi(strings.TrimSpace(s))
	return n, err == nil
}

func foundryNumeric(s string) (any, bool) {
	if n, ok := foundryInteger(s); ok {
		return n, true
	}
	s = strings.TrimSpace(s)
	if v, err := strconv.ParseFloat(s, 64); err == nil && json.Valid([]byte(s)) {
		return v, true
	}
	return nil, false
}

func foundryArray(v any) []any {
	a, _ := v.([]any)
	return a
}

func readFoundryObject(data []byte) (foundryObject, error) {
	if !json.Valid(data) {
		return nil, fmt.Errorf("invalid Actor JSON")
	}
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.UseNumber()
	var m map[string]any
	if err := dec.Decode(&m); err != nil || m == nil {
		return nil, fmt.Errorf("expected a single Foundry Actor object")
	}
	return m, nil
}

// IsFoundryJSON detects Actor-shaped JSON before native character defaults are applied.
func IsFoundryJSON(data []byte) bool {
	var m struct {
		Type   string          `json:"type"`
		System json.RawMessage `json:"system"`
		Items  json.RawMessage `json:"items"`
		Stats  json.RawMessage `json:"_stats"`
	}
	return json.Unmarshal(data, &m) == nil && m.Type != "" && len(m.System) > 0 &&
		(len(m.Items) > 0 || len(m.Stats) > 0 || m.Type == "character" || m.Type == "npc" || m.Type == "vehicle" || m.Type == "group")
}

var foundryTag = regexp.MustCompile(`(?is)<[^>]*>`)
var foundryBreak = regexp.MustCompile(`(?is)</(?:p|div|li|h[1-6])\s*>|<br\s*/?>`)

func foundryPlain(s string) string {
	return strings.TrimSpace(html.UnescapeString(foundryTag.ReplaceAllString(foundryBreak.ReplaceAllString(s, "\n"), "")))
}

func foundryHTML(s string) string {
	if s == "" {
		return ""
	}
	return "<p>" + strings.ReplaceAll(html.EscapeString(s), "\n", "<br>") + "</p>"
}

func foundryItemID(item foundryObject) string {
	return foundryText(item["_id"])
}

func foundryStringList(v any) []string {
	l := []string{}
	for _, x := range foundryArray(v) {
		if s := foundryText(x); s != "" {
			l = append(l, s)
		}
	}
	return l
}

// FromFoundryJSON projects dnd5e Actor data into the normal Wyrmsheet form.
// Fields without a model counterpart remain intact in the Actor document.
func FromFoundryJSON(data []byte) (*Character, error) {
	m, err := readFoundryObject(data)
	if err != nil {
		return nil, err
	}
	kind := foundryText(m["type"])
	switch kind {
	case "character", "npc", "vehicle", "group":
	default:
		return nil, fmt.Errorf("unsupported Foundry Actor type %q", kind)
	}
	if id := foundryText(foundryGet(m, "_stats", "systemId")); id != "" && id != "dnd5e" {
		return nil, fmt.Errorf("unsupported Foundry system %q: expected D&D 5e", id)
	}
	system := asFoundryObject(m["system"])
	if system == nil || strings.TrimSpace(foundryText(m["name"])) == "" {
		return nil, fmt.Errorf("invalid Foundry Actor: expected a name and a system object")
	}
	if data := m["items"]; data != nil && foundryArray(data) == nil {
		return nil, fmt.Errorf("invalid Foundry Actor: items must be an array")
	}
	c := NewCharacter()
	c.RawFoundry = append(FoundryActor(nil), data...)
	c.Name = foundryText(m["name"])
	// Don't turn file paths or arbitrary external hosts into browser requests.
	if s := foundryText(m["img"]); safeFoundryPortrait(s) {
		c.Portrait = s
	}
	c.Speed = ""
	c.Languages = []string{}
	info := func(path ...string) string { return foundryText(foundryGet(system, path...)) }
	c.Alignment = info("details", "alignment")
	c.Deity = info("details", "faith")
	c.ExperiencePoints = info("details", "xp", "value")
	c.CampaignNotes = foundryPlain(info("details", "biography", "value"))
	c.Personality = Personality{Traits: info("details", "trait"), Ideals: info("details", "ideal"), Bonds: info("details", "bond"), Flaws: info("details", "flaw")}
	c.HP, c.MaxHP, c.TempHP = info("attributes", "hp", "value"), info("attributes", "hp", "max"), info("attributes", "hp", "temp")
	c.ArmorClass = info("attributes", "ac", "override")
	if c.ArmorClass == "" {
		c.ArmorClass = info("attributes", "ac", "flat")
	}
	c.Speed = info("attributes", "movement", "speeds", "walk")
	if c.Speed == "" {
		c.Speed = info("attributes", "movement", "walk")
	}
	c.DeathSaves = DeathSaves{Successes: foundryInt(foundryGet(system, "attributes", "death", "success")), Failures: foundryInt(foundryGet(system, "attributes", "death", "failure"))}
	for i := range c.Abilities {
		a := &c.Abilities[i]
		key := foundryAbility[a.Key]
		if n, ok := foundryInteger(info("abilities", key, "value")); ok {
			a.Score = n
		}
		a.SaveProficient = foundryInt(foundryGet(system, "abilities", key, "proficient")) > 0
	}
	for i := range c.Skills {
		sk := &c.Skills[i]
		path := []string{"skills", foundrySkill[sk.Key], "value"}
		n, _ := strconv.ParseFloat(info(path...), 64)
		sk.Proficient, sk.Expertise = n >= 1, n >= 2
	}
	c.Currency = Currency{CP: info("currency", "cp"), SP: info("currency", "sp"), EP: info("currency", "ep"), GP: info("currency", "gp"), PP: info("currency", "pp")}
	c.Languages = append(c.Languages, foundryStringList(foundryGet(system, "traits", "languages", "value"))...)
	if custom := info("traits", "languages", "custom"); custom != "" {
		c.Languages = append(c.Languages, strings.Split(custom, ";")...)
	}
	for _, key := range []string{"weaponProf", "armorProf"} {
		c.Proficiencies = append(c.Proficiencies, foundryStringList(foundryGet(system, "traits", key, "value"))...)
		if custom := info("traits", key, "custom"); custom != "" {
			c.Proficiencies = append(c.Proficiencies, strings.Split(custom, ";")...)
		}
	}
	for _, key := range []string{"primary", "secondary", "tertiary"} {
		if label := info("resources", key, "label"); label != "" {
			c.ClassResources = append(c.ClassResources, ClassResource{Name: label, Current: info("resources", key, "value"), Max: info("resources", key, "max")})
		}
	}
	for full, key := range foundryAbility {
		if info("attributes", "spellcasting") == key {
			c.Spellcasting.CastingAbility = full
		}
	}
	for k := 1; k <= 9; k++ {
		key := fmt.Sprintf("spell%d", k)
		lvl := &c.Spellcasting.Levels[k]
		if val := info("spells", key, "value"); val != "" && val != "0" {
			lvl.SlotsRemaining = val
		}
		lvl.SlotsTotal = info("spells", key, "override")
		if lvl.SlotsTotal == "" {
			lvl.SlotsTotal = info("spells", key, "max")
		}
	}
	items := foundryArray(m["items"])
	containers := make(map[string]string)
	for _, raw := range items {
		item := asFoundryObject(raw)
		if item["type"] == "container" {
			containers[foundryItemID(item)] = foundryText(item["name"])
		}
	}
	for _, raw := range items {
		item := asFoundryObject(raw)
		n, id := foundryText(item["name"]), foundryItemID(item)
		s := asFoundryObject(item["system"])
		switch k := foundryText(item["type"]); k {
		case "class":
			levels := foundryInt(s["levels"])
			c.ClassLevels = append(c.ClassLevels, ClassLevel{Name: n, Levels: levels, FoundryID: id})
			if c.Class != "" {
				c.Class += " / "
			}
			c.Class += n
			die := foundryText(foundryGet(s, "hd", "denomination"))
			if die == "" {
				die = foundryText(s["hitDice"])
			}
			if levels > 0 && die != "" {
				spent := foundryInt(foundryGet(s, "hd", "spent"))
				if s["hitDiceUsed"] != nil {
					spent = foundryInt(s["hitDiceUsed"])
				}
				addFoundryDice(c, die, levels, spent)
			}
		case "subclass":
			if c.Subclass != "" {
				c.Subclass += " / "
			}
			c.Subclass += n
		case "race":
			c.Race = n
			if c.Speed == "" {
				c.Speed = foundryText(foundryGet(s, "movement", "speeds", "walk"))
			}
		case "background":
			c.Background = n
		case "spell":
			lvl := foundryInt(s["level"])
			if lvl < 0 || lvl > 9 {
				continue
			}
			c.Spellcasting.Levels[lvl].Spells = append(c.Spellcasting.Levels[lvl].Spells, n)
			if foundryInt(s["prepared"]) > 0 || foundryGet(s, "preparation", "prepared") == true {
				entry := &c.Spellcasting.Levels[lvl]
				entry.PreparedCount = strconv.Itoa(foundryInt(entry.PreparedCount) + 1)
			}
			c.Spellcasting.IsCaster = true
		case "feat":
			category := foundryText(foundryGet(s, "type", "value"))
			if category != "class" && category != "feat" && category != "racial" && category != "background" {
				category = "feat"
			}
			c.ClassFeatures = append(c.ClassFeatures, ClassFeature{Name: n, Category: category, Description: foundryPlain(foundryText(foundryGet(s, "description", "value")))})
		case "weapon":
			damage := foundryText(foundryGet(s, "damage", "base", "custom", "formula"))
			if damage == "" {
				base := asFoundryObject(foundryGet(s, "damage", "base"))
				n, d := foundryText(base["number"]), foundryText(base["denomination"])
				if n != "" && d != "" {
					damage = n + "d" + d
				}
			}
			c.Weapons = append(c.Weapons, Weapon{Name: n, Damage: damage, FoundryID: id})
			fallthrough
		case "equipment", "consumable", "container", "loot", "tool", "backpack":
			weight := foundryText(foundryGet(s, "weight", "value"))
			if weight == "" {
				weight = foundryText(s["weight"])
			}
			quantity := foundryInt(s["quantity"])
			if w, ok := foundryNumeric(weight); ok && quantity > 1 {
				weightNumber, _ := strconv.ParseFloat(foundryText(w), 64)
				weight = foundryText(weightNumber * float64(quantity))
			}
			c.Equipment = append(c.Equipment, EquipmentItem{Name: n, Weight: weight, Location: containers[foundryText(s["container"])], FoundryID: id})
		}
	}
	if c.Spellcasting.CastingAbility != "" {
		c.Spellcasting.IsCaster = true
	}
	c.SyncHitDice()
	c.SyncClassLevels()
	c.SyncExpandedSections()
	return c, nil
}

func safeFoundryPortrait(s string) bool {
	lower := strings.ToLower(s)
	for _, mime := range []string{"image/png", "image/jpeg", "image/gif", "image/webp"} {
		if strings.HasPrefix(lower, "data:"+mime+";base64,") {
			return true
		}
	}
	return false
}

func addFoundryDice(c *Character, die string, total, spent int) {
	die = NormalizeDieSize(die)
	if die == "" {
		return
	}
	for i := range c.HitDicePools {
		if c.HitDicePools[i].Die == die {
			c.HitDicePools[i].Max += total
			c.HitDicePools[i].Current += max(0, total-spent)
			return
		}
	}
	c.HitDicePools = append(c.HitDicePools, HitDicePool{Die: die, Max: total, Current: max(0, total-spent)})
}

// ToFoundryJSON applies supported sheet edits to the retained Actor. Starting with the
// original document (not a rebuilt Actor) preserves items, activities, effects and flags.
func (c *Character) ToFoundryJSON() ([]byte, error) {
	var m foundryObject
	var before *Character
	native := len(c.RawFoundry) == 0
	if native {
		m = foundryObject{"name": c.Name, "type": "character", "system": map[string]any{}, "items": []any{}, "effects": []any{}}
		before = &Character{}
	} else {
		var err error
		before, err = FromFoundryJSON(c.RawFoundry)
		if err != nil {
			return nil, err
		}
		m, err = readFoundryObject(c.RawFoundry)
		if err != nil {
			return nil, err
		}
	}
	sys := asFoundryObject(m["system"])
	setText := func(after, old string, path ...string) {
		if after != old {
			foundrySet(sys, after, path...)
		}
	}
	setNumber := func(after, old string, path ...string) {
		if after == old {
			return
		}
		if n, ok := foundryNumeric(after); ok {
			foundrySet(sys, n, path...)
		}
	}
	setInt := func(after, old int, path ...string) {
		if after != old {
			foundrySet(sys, after, path...)
		}
	}
	if c.Name != before.Name && strings.TrimSpace(c.Name) != "" {
		m["name"] = c.Name
	}
	if c.Portrait != before.Portrait && safeFoundryPortrait(c.Portrait) {
		m["img"] = c.Portrait
	}
	setText(c.Alignment, before.Alignment, "details", "alignment")
	setText(c.Deity, before.Deity, "details", "faith")
	setNumber(c.ExperiencePoints, before.ExperiencePoints, "details", "xp", "value")
	if c.CampaignNotes != before.CampaignNotes {
		foundrySet(sys, foundryHTML(c.CampaignNotes), "details", "biography", "value")
	}
	setText(c.Personality.Traits, before.Personality.Traits, "details", "trait")
	setText(c.Personality.Ideals, before.Personality.Ideals, "details", "ideal")
	setText(c.Personality.Bonds, before.Personality.Bonds, "details", "bond")
	setText(c.Personality.Flaws, before.Personality.Flaws, "details", "flaw")
	setNumber(c.HP, before.HP, "attributes", "hp", "value")
	setNumber(c.MaxHP, before.MaxHP, "attributes", "hp", "max")
	setNumber(c.TempHP, before.TempHP, "attributes", "hp", "temp")
	setNumber(c.ArmorClass, before.ArmorClass, "attributes", "ac", "override")
	if m["type"] != "group" && c.Speed != before.Speed {
		if value, ok := foundryNumeric(c.Speed); ok {
			// dnd5e 6 Actor movement entries are string formulas, even for flat speeds.
			foundrySet(sys, foundryText(value), "attributes", "movement", "speeds", "walk")
		}
	}
	if m["type"] == "character" {
		setInt(c.DeathSaves.Successes, before.DeathSaves.Successes, "attributes", "death", "success")
		setInt(c.DeathSaves.Failures, before.DeathSaves.Failures, "attributes", "death", "failure")
	}
	for _, a := range c.Abilities {
		k := foundryAbility[a.Key]
		if k == "" {
			continue
		}
		var prior AbilityScore
		for _, v := range before.Abilities {
			if v.Key == a.Key {
				prior = v
				break
			}
		}
		setInt(a.Score, prior.Score, "abilities", k, "value")
		if a.SaveProficient != prior.SaveProficient {
			p := 0
			if a.SaveProficient {
				p = 1
			}
			foundrySet(sys, p, "abilities", k, "proficient")
		}
	}
	for _, sk := range c.Skills {
		k := foundrySkill[sk.Key]
		if k == "" {
			continue
		}
		var prior Skill
		for _, v := range before.Skills {
			if v.Key == sk.Key {
				prior = v
				break
			}
		}
		if sk.Expertise != prior.Expertise || sk.Proficient != prior.Proficient {
			p := 0
			if sk.Expertise {
				p = 2
			} else if sk.Proficient {
				p = 1
			}
			foundrySet(sys, p, "skills", k, "value")
		}
	}
	for _, coin := range []struct{ key, val, old string }{
		{"cp", c.Currency.CP, before.Currency.CP}, {"sp", c.Currency.SP, before.Currency.SP},
		{"ep", c.Currency.EP, before.Currency.EP}, {"gp", c.Currency.GP, before.Currency.GP}, {"pp", c.Currency.PP, before.Currency.PP},
	} {
		if coin.val == "" && coin.old != "" {
			coin.val = "0"
		}
		setNumber(coin.val, coin.old, "currency", coin.key)
	}
	if !reflect.DeepEqual(c.Languages, before.Languages) {
		known := foundryStringList(foundryGet(sys, "traits", "languages", "value"))
		var retained, custom []string
		for _, s := range c.Languages {
			s = strings.TrimSpace(s)
			if s == "" {
				continue
			}
			match := ""
			for _, k := range known {
				if strings.EqualFold(k, s) {
					match = k
					break
				}
			}
			if match != "" {
				retained = append(retained, match)
			} else {
				custom = append(custom, s)
			}
		}
		if retained == nil {
			retained = []string{}
		}
		foundrySet(sys, retained, "traits", "languages", "value")
		foundrySet(sys, strings.Join(custom, "; "), "traits", "languages", "custom")
	}
	if m["type"] == "character" || m["type"] == "npc" {
		setText(foundryAbility[strings.ToLower(c.Spellcasting.CastingAbility)], foundryAbility[before.Spellcasting.CastingAbility], "attributes", "spellcasting")
		for i, lvl := range c.Spellcasting.Levels {
			if lvl.Level < 1 || lvl.Level > 9 {
				continue
			}
			var prev SpellLevel
			if i < len(before.Spellcasting.Levels) {
				prev = before.Spellcasting.Levels[i]
			}
			key := fmt.Sprintf("spell%d", lvl.Level)
			setNumber(lvl.SlotsRemaining, prev.SlotsRemaining, "spells", key, "value")
			setNumber(lvl.SlotsTotal, prev.SlotsTotal, "spells", key, "override")
		}
	}
	if m["type"] == "character" {
		// Use the original labels as stable keys; generic Wyrmsheet-only resources
		// must not replace an unrelated Foundry resource that occupies a slot.
		used := map[string]bool{}
		for _, key := range []string{"primary", "secondary", "tertiary"} {
			oldLabel := foundryText(foundryGet(sys, "resources", key, "label"))
			if oldLabel == "" && !native {
				continue
			}
			for _, res := range c.ClassResources {
				if res.Name == "" || used[res.Name] || (!native && res.Name != oldLabel) {
					continue
				}
				used[res.Name] = true
				if native {
					foundrySet(sys, res.Name, "resources", key, "label")
				}
				setNumber(res.Current, foundryText(foundryGet(sys, "resources", key, "value")), "resources", key, "value")
				setNumber(res.Max, foundryText(foundryGet(sys, "resources", key, "max")), "resources", key, "max")
				break
			}
		}
	}
	applyFoundryItems(c, before, m, native)
	return json.MarshalIndent(m, "", "  ")
}

func newFoundryItem(name, kind string, sys foundryObject) foundryObject {
	return foundryObject{"_id": strings.ReplaceAll(generateID(), "-", "")[:16], "name": name, "type": kind, "system": map[string]any(sys)}
}

func foundryIdentifier(s string) string {
	return strings.Join(strings.Fields(strings.ToLower(strings.TrimSpace(s))), "-")
}

func applyFoundryItems(c, before *Character, m foundryObject, native bool) {
	items := foundryArray(m["items"])
	if items == nil {
		items = []any{}
	}
	touched := native
	byID := make(map[string]foundryObject)
	for _, raw := range items {
		it := asFoundryObject(raw)
		if id := foundryItemID(it); id != "" {
			byID[id] = it
		}
	}
	appendItem := func(it foundryObject) { items = append(items, map[string]any(it)); touched = true }
	for _, row := range c.ClassLevels {
		if strings.TrimSpace(row.Name) == "" || row.Levels < 1 {
			continue
		}
		if it := byID[row.FoundryID]; it != nil && it["type"] == "class" {
			if it["name"] != row.Name {
				it["name"] = row.Name
				touched = true
			}
			if foundryInt(foundryGet(it, "system", "levels")) != row.Levels {
				foundrySet(it, row.Levels, "system", "levels")
				touched = true
			}
		} else if row.FoundryID == "" {
			dice := map[string]any{}
			if d, ok := classHitDieForName(row.Name); ok {
				dice["denomination"] = fmt.Sprintf("d%d", d)
			}
			appendItem(newFoundryItem(row.Name, "class", foundryObject{"identifier": foundryIdentifier(row.Name), "levels": row.Levels, "hd": dice}))
		}
	}
	if native && len(c.ClassLevels) == 0 && strings.TrimSpace(c.Class) != "" {
		dice := map[string]any{}
		if d, ok := classHitDieForName(c.Class); ok {
			dice["denomination"] = fmt.Sprintf("d%d", d)
		}
		appendItem(newFoundryItem(c.Class, "class", foundryObject{"identifier": foundryIdentifier(c.Class), "levels": max(1, c.Level), "hd": dice}))
	}
	for _, pair := range []struct{ kind, val, old string }{
		{"race", c.Race, before.Race}, {"background", c.Background, before.Background}, {"subclass", c.Subclass, before.Subclass},
	} {
		if pair.val == "" || pair.val == pair.old {
			continue
		}
		var existing foundryObject
		count := 0
		for _, raw := range items {
			it := asFoundryObject(raw)
			if it["type"] == pair.kind {
				count++
				existing = it
			}
		}
		switch count {
		case 1:
			existing["name"] = pair.val
			touched = true
		case 0:
			data := foundryObject{"identifier": foundryIdentifier(pair.val)}
			if pair.kind == "subclass" {
				if len(c.ClassLevels) > 0 {
					data["classIdentifier"] = foundryIdentifier(c.ClassLevels[0].Name)
				} else if c.Class != "" {
					data["classIdentifier"] = foundryIdentifier(c.Class)
				}
			}
			appendItem(newFoundryItem(pair.val, pair.kind, data))
		}
	}
	// Distribute an edited aggregate hit-die pool across its original classes.
	// Unchanged pools leave each class's exact spent value untouched.
	for _, pool := range c.HitDicePools {
		var old HitDicePool
		for _, p := range before.HitDicePools {
			if p.Die == pool.Die {
				old = p
				break
			}
		}
		if pool == old {
			continue
		}
		spent := max(0, pool.Max-pool.Current)
		for _, raw := range items {
			it := asFoundryObject(raw)
			if it["type"] != "class" {
				continue
			}
			die := foundryText(foundryGet(it, "system", "hd", "denomination"))
			if die == "" {
				die = foundryText(foundryGet(it, "system", "hitDice"))
			}
			if die != pool.Die {
				continue
			}
			alloc := min(spent, foundryInt(foundryGet(it, "system", "levels")))
			spent -= alloc
			if asFoundryObject(foundryGet(it, "system", "hd")) == nil {
				foundrySet(it, alloc, "system", "hitDiceUsed")
			} else {
				foundrySet(it, alloc, "system", "hd", "spent")
			}
			touched = true
		}
	}
	for _, row := range c.Equipment {
		if strings.TrimSpace(row.Name) == "" {
			continue
		}
		if it := byID[row.FoundryID]; it != nil {
			if it["type"] != "weapon" && it["name"] != row.Name {
				it["name"] = row.Name
				touched = true
			}
			var old EquipmentItem
			for _, prev := range before.Equipment {
				if prev.FoundryID == row.FoundryID {
					old = prev
					break
				}
			}
			if row.Location != old.Location {
				loc := strings.TrimSpace(row.Location)
				var target any
				matches := 0
				for _, raw := range items {
					box := asFoundryObject(raw)
					if box["type"] == "container" && box["name"] == loc && foundryItemID(box) != row.FoundryID {
						matches++
						target = foundryItemID(box)
					}
				}
				if loc == "" || (matches == 1 && target != "") {
					foundrySet(it, target, "system", "container")
					touched = true
				}
			}
			if row.Weight != old.Weight {
				if w, ok := foundryNumeric(row.Weight); ok {
					value, _ := strconv.ParseFloat(foundryText(w), 64)
					q := max(1, foundryInt(foundryGet(it, "system", "quantity")))
					if asFoundryObject(foundryGet(it, "system", "weight")) != nil {
						foundrySet(it, value/float64(q), "system", "weight", "value")
					} else {
						foundrySet(it, value/float64(q), "system", "weight")
					}
					touched = true
				}
			}
		} else if row.FoundryID == "" {
			weight, _ := foundryNumeric(row.Weight)
			appendItem(newFoundryItem(row.Name, "loot", foundryObject{"quantity": 1, "weight": map[string]any{"value": weight, "units": "lb"}}))
		}
	}
	for _, row := range c.Weapons {
		if strings.TrimSpace(row.Name) == "" {
			continue
		}
		if it := byID[row.FoundryID]; it != nil && it["type"] == "weapon" {
			if it["name"] != row.Name {
				it["name"] = row.Name
				touched = true
			}
			var old Weapon
			for _, prev := range before.Weapons {
				if prev.FoundryID == row.FoundryID {
					old = prev
					break
				}
			}
			if row.Damage != "" && row.Damage != old.Damage {
				foundrySet(it, map[string]any{"enabled": true, "formula": row.Damage}, "system", "damage", "base", "custom")
				touched = true
			}
		} else if row.FoundryID == "" {
			s := foundryObject{"quantity": 1}
			if row.Damage != "" {
				foundrySet(s, map[string]any{"enabled": true, "formula": row.Damage}, "damage", "base", "custom")
			}
			appendItem(newFoundryItem(row.Name, "weapon", s))
		}
	}
	// Do not remove embedded documents based on an absent sheet row. The UI
	// cannot represent (or safely unlink) all Foundry activities and references.
	spells := make(map[string]bool)
	feats := make(map[string]bool)
	for _, raw := range items {
		it := asFoundryObject(raw)
		typ := foundryText(it["type"])
		name := strings.ToLower(foundryText(it["name"]))
		if typ == "spell" {
			spells[fmt.Sprintf("%d:%s", foundryInt(foundryGet(it, "system", "level")), name)] = true
		}
		if typ == "feat" {
			feats[name] = true
		}
	}
	for _, lvl := range c.Spellcasting.Levels {
		if lvl.Level < 0 || lvl.Level > 9 {
			continue
		}
		for _, n := range lvl.Spells {
			n = strings.TrimSpace(n)
			key := fmt.Sprintf("%d:%s", lvl.Level, strings.ToLower(n))
			if n == "" || spells[key] {
				continue
			}
			appendItem(newFoundryItem(n, "spell", foundryObject{"level": lvl.Level, "method": "spell", "identifier": foundryIdentifier(n)}))
			spells[key] = true
		}
	}
	if native {
		for _, f := range c.ClassFeatures {
			n := strings.TrimSpace(f.Name)
			key := strings.ToLower(n)
			if n == "" || feats[key] {
				continue
			}
			appendItem(newFoundryItem(n, "feat", foundryObject{"description": map[string]any{"value": foundryHTML(f.Description)}}))
			feats[key] = true
		}
	}
	if touched {
		m["items"] = items
	}
}
