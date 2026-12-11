package character

import (
	"fmt"
	"strconv"
	"strings"
)

// ValidateCharacter checks soft D&D 5e character sheet rules and returns human-readable warnings.
func ValidateCharacter(c *Character) []string {
	var warnings []string

	if c.Level < 1 || c.Level > 20 {
		warnings = append(warnings, fmt.Sprintf("Character level %d is outside standard 5e range (1–20)", c.Level))
	}

	expectedPB := ProficiencyBonusForLevel(c.Level)
	if c.ProficiencyBonus > 0 && c.ProficiencyBonus != expectedPB {
		warnings = append(warnings, fmt.Sprintf("Proficiency bonus is +%d (standard for level %d is +%d)", c.ProficiencyBonus, c.Level, expectedPB))
	}

	for _, a := range c.Abilities {
		if a.Score < 1 || a.Score > 30 {
			warnings = append(warnings, fmt.Sprintf("%s score (%d) is outside 5e bounds (1–30)", a.Label, a.Score))
		}
	}

	hpVal, hpErr := strconv.Atoi(strings.TrimSpace(c.HP))
	maxHPVal, maxErr := strconv.Atoi(strings.TrimSpace(c.MaxHP))
	if hpErr == nil && maxErr == nil && maxHPVal > 0 && hpVal > maxHPVal {
		warnings = append(warnings, fmt.Sprintf("Current HP (%d) exceeds Max HP (%d)", hpVal, maxHPVal))
	}

	// Check spell slots remaining vs total
	for _, sl := range c.Spellcasting.Levels {
		if sl.Level == 0 {
			continue
		}
		tot, totErr := strconv.Atoi(strings.TrimSpace(sl.SlotsTotal))
		rem, remErr := strconv.Atoi(strings.TrimSpace(sl.SlotsRemaining))
		if totErr == nil && remErr == nil && tot >= 0 && rem > tot {
			warnings = append(warnings, fmt.Sprintf("Level %d spell slots remaining (%d) exceeds total slots (%d)", sl.Level, rem, tot))
		}
	}

	// Check class resources (current vs max, and standard 5e level progression pools)
	clsName, _, _ := c.DetectClassAndSubclass()
	for _, res := range c.ClassResources {
		rName := strings.TrimSpace(res.Name)
		if rName == "" {
			rName = "Class resource"
		}
		cur, curErr := strconv.Atoi(strings.TrimSpace(res.Current))
		max, maxErr := strconv.Atoi(strings.TrimSpace(res.Max))
		if curErr == nil && cur < 0 {
			warnings = append(warnings, fmt.Sprintf("%s current (%d) is negative", rName, cur))
		}
		if curErr == nil && maxErr == nil && max > 0 && cur > max {
			warnings = append(warnings, fmt.Sprintf("%s current (%d) exceeds max (%d)", rName, cur, max))
		}
		lowName := strings.ToLower(rName)
		if maxErr == nil && c.Level >= 2 {
			if clsName == "Monk" && (lowName == "ki" || lowName == "ki points") && max != c.Level {
				warnings = append(warnings, fmt.Sprintf("Ki Points max is %d (standard for a level %d Monk is %d)", max, c.Level, c.Level))
			}
			if clsName == "Sorcerer" && strings.Contains(lowName, "sorcery") && max != c.Level {
				warnings = append(warnings, fmt.Sprintf("Sorcery Points max is %d (standard for a level %d Sorcerer is %d)", max, c.Level, c.Level))
			}
		}
		if maxErr == nil && c.Level >= 1 && clsName == "Paladin" && strings.Contains(lowName, "lay on hands") && max != c.Level*5 {
			warnings = append(warnings, fmt.Sprintf("Lay on Hands max is %d (standard for a level %d Paladin is %d)", max, c.Level, c.Level*5))
		}
	}

	// Check hit dice pools (current vs max, and total vs character level)
	totalHitDice := 0
	for _, p := range c.HitDicePools {
		if p.Current < 0 {
			warnings = append(warnings, fmt.Sprintf("%s hit dice current (%d) is negative", p.Die, p.Current))
		}
		if p.Current > p.Max {
			warnings = append(warnings, fmt.Sprintf("%s hit dice current (%d) exceeds max (%d)", p.Die, p.Current, p.Max))
		}
		totalHitDice += p.Max
	}
	if len(c.HitDicePools) > 0 && c.Level >= 1 && totalHitDice != c.Level {
		warnings = append(warnings, fmt.Sprintf("Total hit dice (%d) differs from character level (%d)", totalHitDice, c.Level))
	}

	// Check carrying capacity (15 * STR score)
	var strScore int
	for _, a := range c.Abilities {
		if a.Key == "strength" {
			strScore = a.Score
			break
		}
	}
	if strScore > 0 {
		weight := c.TotalEquipmentWeight()
		maxCarry := float64(strScore * 15)
		if weight > maxCarry {
			warnings = append(warnings, fmt.Sprintf("Total equipment weight (%.1f lbs) exceeds carrying capacity (%.0f lbs for STR %d)", weight, maxCarry, strScore))
		}
	}

	return warnings
}
