package character

// AbilityDef defines one of the six D&D 5e ability scores.
type AbilityDef struct {
	Key   string
	Label string
	Abbr  string
}

// SkillDef defines one of the 18 standard D&D 5e skills.
type SkillDef struct {
	Key     string
	Name    string
	Ability string
}

// StandardAbilities returns the six D&D 5e abilities in standard order.
func StandardAbilities() []AbilityDef {
	return []AbilityDef{
		{Key: "strength", Label: "Strength", Abbr: "STR"},
		{Key: "dexterity", Label: "Dexterity", Abbr: "DEX"},
		{Key: "constitution", Label: "Constitution", Abbr: "CON"},
		{Key: "intelligence", Label: "Intelligence", Abbr: "INT"},
		{Key: "wisdom", Label: "Wisdom", Abbr: "WIS"},
		{Key: "charisma", Label: "Charisma", Abbr: "CHA"},
	}
}

// StandardSkills returns the 18 standard D&D 5e skills in alphabetical order.
func StandardSkills() []SkillDef {
	return []SkillDef{
		{Key: "acrobatics", Name: "Acrobatics", Ability: "dexterity"},
		{Key: "animal_handling", Name: "Animal Handling", Ability: "wisdom"},
		{Key: "arcana", Name: "Arcana", Ability: "intelligence"},
		{Key: "athletics", Name: "Athletics", Ability: "strength"},
		{Key: "deception", Name: "Deception", Ability: "charisma"},
		{Key: "history", Name: "History", Ability: "intelligence"},
		{Key: "insight", Name: "Insight", Ability: "wisdom"},
		{Key: "intimidation", Name: "Intimidation", Ability: "charisma"},
		{Key: "investigation", Name: "Investigation", Ability: "intelligence"},
		{Key: "medicine", Name: "Medicine", Ability: "wisdom"},
		{Key: "nature", Name: "Nature", Ability: "intelligence"},
		{Key: "perception", Name: "Perception", Ability: "wisdom"},
		{Key: "performance", Name: "Performance", Ability: "charisma"},
		{Key: "persuasion", Name: "Persuasion", Ability: "charisma"},
		{Key: "religion", Name: "Religion", Ability: "intelligence"},
		{Key: "sleight_of_hand", Name: "Sleight of Hand", Ability: "dexterity"},
		{Key: "stealth", Name: "Stealth", Ability: "dexterity"},
		{Key: "survival", Name: "Survival", Ability: "wisdom"},
	}
}

// DefaultAbilities returns initialized ability scores (all 10).
func DefaultAbilities() []AbilityScore {
	defs := StandardAbilities()
	out := make([]AbilityScore, len(defs))
	for i, d := range defs {
		out[i] = AbilityScore{
			Key:   d.Key,
			Label: d.Label,
			Abbr:  d.Abbr,
			Score: 10,
		}
	}
	return out
}

// DefaultSkills returns initialized 5e skills.
func DefaultSkills() []Skill {
	defs := StandardSkills()
	out := make([]Skill, len(defs))
	for i, d := range defs {
		out[i] = Skill{
			Key:     d.Key,
			Name:    d.Name,
			Ability: d.Ability,
		}
	}
	return out
}

// DefaultSpellLevels returns empty spell levels 0 through 9.
func DefaultSpellLevels() []SpellLevel {
	levels := make([]SpellLevel, 10)
	for lvl := 0; lvl <= 9; lvl++ {
		levels[lvl] = SpellLevel{
			Level:  lvl,
			Spells: []string{},
		}
	}
	return levels
}
