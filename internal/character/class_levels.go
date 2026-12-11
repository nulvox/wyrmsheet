package character

// ClassLevel tracks one class in a multiclass build (e.g. Fighter 3 + Rogue 2).
// When any rows are tracked they are the source of truth for the character's
// total level: SyncClassLevels derives Level and ProficiencyBonus from them.
type ClassLevel struct {
	Name   string `json:"name"`
	Levels int    `json:"levels"`
}

// SyncClassLevels keeps the derived character level and proficiency bonus in
// sync with the structured class-level rows. When no rows are tracked the
// legacy free-form Class/Level fields remain the source of truth and nothing
// is changed.
func (c *Character) SyncClassLevels() {
	if len(c.ClassLevels) == 0 {
		return
	}
	total := 0
	for i := range c.ClassLevels {
		lvl := c.ClassLevels[i].Levels
		if lvl < 0 {
			lvl = 0
		}
		if lvl > 20 {
			lvl = 20
		}
		c.ClassLevels[i].Levels = lvl
		total += lvl
	}
	c.Level = total
	c.ProficiencyBonus = ProficiencyBonusForLevel(total)
}

// TotalClassLevels returns the summed levels across all tracked class rows.
func (c *Character) TotalClassLevels() int {
	total := 0
	for _, cl := range c.ClassLevels {
		if cl.Levels > 0 {
			total += cl.Levels
		}
	}
	return total
}
