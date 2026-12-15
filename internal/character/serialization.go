package character

import (
	"encoding/json"
	"fmt"
)

// CurrentVersion is the current native character data format version.
const CurrentVersion = "1.0"

var supportedVersions = map[string]bool{
	"1.0": true,
}

// ToJSON serializes the character to native JSON bytes.
func (c *Character) ToJSON() ([]byte, error) {
	return json.Marshal(c)
}

// FromJSON deserializes a character from JSON bytes.
// It transparently handles both native Wyrmsheet JSON and Myth-Weavers D&D 5e JSON exports.
func FromJSON(data []byte) (*Character, error) {
	c, err := decodeCharacter(data)
	if err != nil {
		return nil, err
	}
	c.SyncHitDice()
	c.SyncClassLevels()
	return c, nil
}

func decodeCharacter(data []byte) (*Character, error) {
	if IsFoundryJSON(data) {
		return FromFoundryJSON(data)
	}
	if IsMythWeaversJSON(data) {
		return FromMythWeaversJSON(data)
	}

	var c Character
	if err := json.Unmarshal(data, &c); err != nil {
		return nil, err
	}
	if c.Version == "" {
		c.Version = CurrentVersion
	}
	if !supportedVersions[c.Version] {
		return nil, fmt.Errorf("unsupported character version: %q", c.Version)
	}
	if c.ID == "" {
		c.ID = generateID()
	}
	if c.Level <= 0 {
		c.Level = 1
	}
	if len(c.Abilities) == 0 {
		c.Abilities = DefaultAbilities()
	}
	if len(c.Skills) == 0 {
		c.Skills = DefaultSkills()
	}
	if len(c.Spellcasting.Levels) == 0 {
		c.Spellcasting.Levels = DefaultSpellLevels()
	}
	if c.Weapons == nil {
		c.Weapons = []Weapon{}
	}
	if c.Equipment == nil {
		c.Equipment = []EquipmentItem{}
	}
	if c.Inventories == nil {
		c.Inventories = []ExtraInventory{}
	}
	if c.Proficiencies == nil {
		c.Proficiencies = []string{}
	}
	if c.Languages == nil {
		c.Languages = []string{}
	}
	if c.ClassResources == nil {
		c.ClassResources = []ClassResource{}
	}
	migrateFlatFoundryInventories(&c)
	c.SyncExpandedSections()
	return &c, nil
}
