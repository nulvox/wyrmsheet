package character

import (
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
)

// IsMythWeaversJSON detects whether raw JSON bytes represent a Myth-Weavers sheet export.
func IsMythWeaversJSON(data []byte) bool {
	var raw map[string]any
	if err := json.Unmarshal(data, &raw); err != nil {
		return false
	}
	if _, ok := raw["_meta_sheet_data_version"]; ok {
		return true
	}
	// Also check if wrapped in sheet_data.jsondata or has typical Myth-Weavers keys without "abilities" array
	if _, hasAbilities := raw["abilities"]; !hasAbilities {
		if _, hasEquip := raw["equip1_"]; hasEquip {
			return true
		}
		if _, hasTxt := raw["__txt_features_traits"]; hasTxt {
			return true
		}
	}
	return false
}

// FromMythWeaversJSON parses a Myth-Weavers D&D 5e JSON export into a Character.
func FromMythWeaversJSON(data []byte) (*Character, error) {
	var rawAny map[string]any
	if err := json.Unmarshal(data, &rawAny); err != nil {
		return nil, err
	}

	raw := make(map[string]string, len(rawAny))
	for k, v := range rawAny {
		switch val := v.(type) {
		case string:
			raw[k] = val
		case float64:
			if val == float64(int64(val)) {
				raw[k] = strconv.FormatInt(int64(val), 10)
			} else {
				raw[k] = strconv.FormatFloat(val, 'f', -1, 64)
			}
		case bool:
			if val {
				raw[k] = "1"
			} else {
				raw[k] = ""
			}
		}
	}

	c := NewCharacter()
	c.RawMythWeavers = raw

	c.Name = strings.TrimSpace(raw["name"])
	c.Class = strings.TrimSpace(raw["class"])
	c.Race = strings.TrimSpace(raw["race"])
	c.Background = strings.TrimSpace(raw["background"])
	c.Alignment = strings.TrimSpace(raw["alignment"])
	c.Player = strings.TrimSpace(raw["player"])
	c.Campaign = strings.TrimSpace(raw["campaign"])
	c.Deity = strings.TrimSpace(raw["deity"])
	c.ExperiencePoints = strings.TrimSpace(raw["xp"])

	if lvl, err := parseSignedInt(raw["level"]); err == nil && lvl > 0 {
		c.Level = lvl
	}

	c.ArmorClass = strings.TrimSpace(raw["armor_class"])
	c.Initiative = strings.TrimSpace(raw["initiative"])
	if sp := strings.TrimSpace(raw["speed"]); sp != "" {
		c.Speed = sp
	}
	c.HP = strings.TrimSpace(raw["hp"])
	c.MaxHP = strings.TrimSpace(raw["max_hp"])
	c.TempHP = strings.TrimSpace(raw["temp_hp"])
	c.HitDice = strings.TrimSpace(raw["hit_dice"])
	c.PassivePerception = strings.TrimSpace(raw["passive_perception"])
	c.AttackBonus = strings.TrimSpace(raw["attack_bonus"])

	if pb, err := parseSignedInt(raw["proficiency_bonus"]); err == nil && pb > 0 {
		c.ProficiencyBonus = pb
	} else {
		c.ProficiencyBonus = ProficiencyBonusForLevel(c.Level)
	}

	// Parse ability scores and saving throws
	for i := range c.Abilities {
		a := &c.Abilities[i]
		if score, err := parseSignedInt(raw[a.Key]); err == nil {
			a.Score = score
		}
		computedMod := AbilityModifier(a.Score)
		if rawModStr := strings.TrimSpace(raw[a.Key+"_mod"]); rawModStr != "" {
			if rawMod, err := parseSignedInt(rawModStr); err == nil {
				if rawMod != computedMod {
					a.ModOverride = rawModStr
				}
			} else {
				a.ModOverride = rawModStr
			}
		}

		a.SaveProficient = isChecked(raw[a.Key+"_save_cc"])
		expectedSave := c.AbilityMod(a.Key)
		if a.SaveProficient {
			expectedSave += c.EffectiveProficiencyBonus()
		}
		if rawSaveStr := strings.TrimSpace(raw[a.Key+"_save"]); rawSaveStr != "" {
			if rawSave, err := parseSignedInt(rawSaveStr); err == nil {
				if rawSave != expectedSave {
					a.SaveOverride = rawSaveStr
				}
			} else {
				a.SaveOverride = rawSaveStr
			}
		}
	}

	// Parse skills
	for i := range c.Skills {
		sk := &c.Skills[i]
		sk.Proficient = isChecked(raw[sk.Key+"_cc"])
		expectedMod := c.AbilityMod(sk.Ability)
		if sk.Proficient {
			expectedMod += c.EffectiveProficiencyBonus()
		}
		if rawModStr := strings.TrimSpace(raw[sk.Key+"_mod"]); rawModStr != "" {
			if rawMod, err := parseSignedInt(rawModStr); err == nil {
				if rawMod != expectedMod {
					sk.ModOverride = rawModStr
				}
			} else {
				sk.ModOverride = rawModStr
			}
		}
	}

	// Parse weapons (weapon_1_* .. weapon_10_*)
	c.Weapons = []Weapon{}
	for idx := 1; idx <= 10; idx++ {
		wName := strings.TrimSpace(raw[fmt.Sprintf("weapon_%d_name", idx)])
		wAtk := strings.TrimSpace(raw[fmt.Sprintf("weapon_%d_attack", idx)])
		wDmg := strings.TrimSpace(raw[fmt.Sprintf("weapon_%d_dmg", idx)])
		if wName != "" || wAtk != "" || wDmg != "" {
			c.Weapons = append(c.Weapons, Weapon{
				Name:        wName,
				AttackBonus: wAtk,
				Damage:      wDmg,
			})
		}
	}

	// Parse equipment (equip1_ .. equip30_)
	c.Equipment = []EquipmentItem{}
	for idx := 1; idx <= 30; idx++ {
		eName := strings.TrimSpace(raw[fmt.Sprintf("equip%d_", idx)])
		eWorth := strings.TrimSpace(raw[fmt.Sprintf("equip%d_worth", idx)])
		eLoc := strings.TrimSpace(raw[fmt.Sprintf("equip%d_loc", idx)])
		eWeight := strings.TrimSpace(raw[fmt.Sprintf("equip%d_weight", idx)])

		location := eWorth
		if eLoc != "" {
			if location != "" {
				location = location + " (" + eLoc + ")"
			} else {
				location = eLoc
			}
		}

		if eName != "" || location != "" || eWeight != "" {
			c.Equipment = append(c.Equipment, EquipmentItem{
				Name:     eName,
				Location: location,
				Weight:   eWeight,
			})
		}
	}

	// Parse currency
	c.Currency = Currency{
		CP: strings.TrimSpace(raw["currency_cp"]),
		SP: strings.TrimSpace(raw["currency_sp"]),
		EP: strings.TrimSpace(raw["currency_ep"]),
		GP: strings.TrimSpace(raw["currency_gp"]),
		PP: strings.TrimSpace(raw["currency_pp"]),
	}

	// Parse proficiencies and languages
	c.Proficiencies = []string{}
	for idx := 1; idx <= 20; idx++ {
		if p := strings.TrimSpace(raw[fmt.Sprintf("proficiency_%d", idx)]); p != "" {
			c.Proficiencies = append(c.Proficiencies, p)
		}
	}

	c.Languages = []string{}
	for idx := 1; idx <= 20; idx++ {
		if l := strings.TrimSpace(raw[fmt.Sprintf("language_%d", idx)]); l != "" {
			c.Languages = append(c.Languages, l)
		}
	}

	// Parse spellcasting
	c.Spellcasting = Spellcasting{
		IsCaster:         isChecked(raw["caster"]),
		CastingAbility:   strings.TrimSpace(raw["casting_ability"]),
		SpellSaveDC:      strings.TrimSpace(raw["save_dc"]),
		SpellAttackBonus: strings.TrimSpace(raw["attack_bonus"]),
		Levels:           DefaultSpellLevels(),
	}
	for lvl := 0; lvl <= 9; lvl++ {
		sl := &c.Spellcasting.Levels[lvl]
		sl.SlotsTotal = strings.TrimSpace(raw[fmt.Sprintf("spell_%d_slots", lvl)])
		sl.SlotsRemaining = strings.TrimSpace(raw[fmt.Sprintf("spell_%d_slots_left", lvl)])
		sl.PreparedCount = strings.TrimSpace(raw[fmt.Sprintf("spell_%d_prepared", lvl)])
		sl.Spells = []string{}
		for sIdx := 1; sIdx <= 20; sIdx++ {
			if sp := strings.TrimSpace(raw[fmt.Sprintf("spell_%d_%d", lvl, sIdx)]); sp != "" {
				sl.Spells = append(sl.Spells, sp)
			}
		}
	}

	// Parse text blocks
	c.FeaturesTraits = raw["__txt_features_traits"]
	c.Personality = Personality{
		Traits: raw["__txt_personality"],
		Ideals: raw["__txt_ideals"],
		Bonds:  raw["__txt_bonds"],
		Flaws:  raw["__txt_flaws"],
	}
	c.QuestsStatblock = raw["__txt_statblock"]
	c.CampaignNotes = raw["__txt_character_1"]
	c.CompanionInventory = raw["__txt_character_2"]
	c.SpellbookNotes = raw["__txt_other_notes"]
	c.PrivateNotes = raw["__txt_private_notes"]

	// Detect subclass and normalize non-caster spell slots (e.g. Monk Ki / Shadow Arts stored in Myth-Weavers spell boxes)
	if clsName, subName, _ := c.DetectClassAndSubclass(); clsName == "Monk" && !c.IsSlotSpellcaster() {
		if subName != "" && c.Subclass == "" {
			c.Subclass = subName
		}
		if c.Spellcasting.IsUsed() {
			c.NormalizeNonCasterSpellsAndFeatures()
		}
	}

	// Sync expanded sections so only used sections & spell levels are expanded
	c.ExpandedSections = make(map[string]bool)
	c.SyncExpandedSections()

	return c, nil
}

// ToMythWeaversJSON exports the Character to a Myth-Weavers D&D 5e compatible JSON object.
func (c *Character) ToMythWeaversJSON() ([]byte, error) {
	out := make(map[string]string)
	for k, v := range c.RawMythWeavers {
		out[k] = v
	}

	out["_meta_sheet_data_version"] = "1"
	out["name"] = c.Name
	out["class"] = c.Class
	out["level"] = strconv.Itoa(c.Level)
	out["race"] = c.Race
	out["background"] = c.Background
	out["alignment"] = c.Alignment
	out["player"] = c.Player
	out["campaign"] = c.Campaign
	out["deity"] = c.Deity
	if c.ExperiencePoints != "" {
		out["xp"] = c.ExperiencePoints
	}

	out["armor_class"] = c.ArmorClass
	out["initiative"] = c.Initiative
	out["speed"] = c.Speed
	out["hp"] = c.HP
	out["max_hp"] = c.MaxHP
	out["temp_hp"] = c.TempHP
	out["hit_dice"] = c.HitDice
	out["proficiency_bonus"] = strconv.Itoa(c.EffectiveProficiencyBonus())
	if c.PassivePerception != "" {
		out["passive_perception"] = c.PassivePerception
	} else {
		out["passive_perception"] = strconv.Itoa(c.ComputedPassivePerception())
	}
	if c.AttackBonus != "" {
		out["attack_bonus"] = c.AttackBonus
	} else if c.Spellcasting.SpellAttackBonus != "" {
		out["attack_bonus"] = c.Spellcasting.SpellAttackBonus
	}

	for _, a := range c.Abilities {
		out[a.Key] = strconv.Itoa(a.Score)
		if a.ModOverride != "" {
			out[a.Key+"_mod"] = a.ModOverride
		} else {
			out[a.Key+"_mod"] = strconv.Itoa(c.AbilityMod(a.Key))
		}
		if a.SaveProficient {
			out[a.Key+"_save_cc"] = "1"
		} else {
			out[a.Key+"_save_cc"] = ""
		}
		if a.SaveOverride != "" {
			out[a.Key+"_save"] = a.SaveOverride
		} else {
			out[a.Key+"_save"] = FormatSigned(c.SaveMod(a))
		}
	}

	for _, sk := range c.Skills {
		if sk.Proficient || sk.Expertise {
			out[sk.Key+"_cc"] = "1"
		} else {
			out[sk.Key+"_cc"] = ""
		}
		if sk.ModOverride != "" {
			out[sk.Key+"_mod"] = sk.ModOverride
		} else {
			out[sk.Key+"_mod"] = FormatSigned(c.SkillMod(sk))
		}
	}

	// Clear and write weapons
	for idx := 1; idx <= 10; idx++ {
		delete(out, fmt.Sprintf("weapon_%d_name", idx))
		delete(out, fmt.Sprintf("weapon_%d_attack", idx))
		delete(out, fmt.Sprintf("weapon_%d_dmg", idx))
	}
	for i, w := range c.Weapons {
		idx := i + 1
		out[fmt.Sprintf("weapon_%d_name", idx)] = w.Name
		out[fmt.Sprintf("weapon_%d_attack", idx)] = w.AttackBonus
		out[fmt.Sprintf("weapon_%d_dmg", idx)] = w.Damage
	}

	// Write equipment (at least 20 slots as standard on Myth-Weavers)
	maxEquip := 20
	if len(c.Equipment) > maxEquip {
		maxEquip = len(c.Equipment)
	}
	for idx := 1; idx <= maxEquip; idx++ {
		if idx <= len(c.Equipment) {
			item := c.Equipment[idx-1]
			out[fmt.Sprintf("equip%d_", idx)] = item.Name
			out[fmt.Sprintf("equip%d_worth", idx)] = item.Location
			out[fmt.Sprintf("equip%d_weight", idx)] = item.Weight
		} else {
			out[fmt.Sprintf("equip%d_", idx)] = ""
			out[fmt.Sprintf("equip%d_worth", idx)] = ""
			out[fmt.Sprintf("equip%d_weight", idx)] = ""
		}
	}

	// Currency
	if c.Currency.CP != "" {
		out["currency_cp"] = c.Currency.CP
	}
	if c.Currency.SP != "" {
		out["currency_sp"] = c.Currency.SP
	}
	if c.Currency.EP != "" {
		out["currency_ep"] = c.Currency.EP
	}
	if c.Currency.GP != "" {
		out["currency_gp"] = c.Currency.GP
	}
	if c.Currency.PP != "" {
		out["currency_pp"] = c.Currency.PP
	}

	// Proficiencies and languages
	for idx := 1; idx <= 12; idx++ {
		delete(out, fmt.Sprintf("proficiency_%d", idx))
		delete(out, fmt.Sprintf("language_%d", idx))
	}
	for i, p := range c.Proficiencies {
		out[fmt.Sprintf("proficiency_%d", i+1)] = p
	}
	for i, l := range c.Languages {
		out[fmt.Sprintf("language_%d", i+1)] = l
	}

	// Spellcasting
	if c.Spellcasting.IsCaster {
		out["caster"] = "1"
	} else {
		out["caster"] = ""
	}
	out["casting_ability"] = c.Spellcasting.CastingAbility
	out["save_dc"] = c.Spellcasting.SpellSaveDC
	for _, sl := range c.Spellcasting.Levels {
		lvl := sl.Level
		if lvl > 0 {
			out[fmt.Sprintf("spell_%d_slots", lvl)] = sl.SlotsTotal
			out[fmt.Sprintf("spell_%d_slots_left", lvl)] = sl.SlotsRemaining
			if sl.PreparedCount != "" {
				out[fmt.Sprintf("spell_%d_prepared", lvl)] = sl.PreparedCount
			}
		}
		for sIdx := 1; sIdx <= 16; sIdx++ {
			key := fmt.Sprintf("spell_%d_%d", lvl, sIdx)
			if sIdx <= len(sl.Spells) {
				out[key] = sl.Spells[sIdx-1]
			} else if _, exists := out[key]; exists {
				out[key] = ""
			}
		}
	}

	// Text blocks
	out["__txt_features_traits"] = c.FeaturesTraits
	out["__txt_personality"] = c.Personality.Traits
	out["__txt_ideals"] = c.Personality.Ideals
	out["__txt_bonds"] = c.Personality.Bonds
	out["__txt_flaws"] = c.Personality.Flaws
	out["__txt_statblock"] = c.QuestsStatblock
	out["__txt_character_1"] = c.CampaignNotes
	out["__txt_character_2"] = c.CompanionInventory
	out["__txt_other_notes"] = c.SpellbookNotes
	if c.PrivateNotes != "" {
		out["__txt_private_notes"] = c.PrivateNotes
	}

	return json.MarshalIndent(out, "", "  ")
}

func parseSignedInt(s string) (int, error) {
	trimmed := strings.TrimSpace(s)
	trimmed = strings.TrimPrefix(trimmed, "+")
	return strconv.Atoi(trimmed)
}

func isChecked(s string) bool {
	trimmed := strings.TrimSpace(strings.ToLower(s))
	return trimmed == "1" || trimmed == "true" || trimmed == "yes" || trimmed == "on"
}
