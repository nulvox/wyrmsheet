package character

import (
	"fmt"
	"sort"
	"strconv"
	"strings"
)

// ClassLevel tracks one class in a multiclass build (e.g. Fighter 3 + Rogue 2).
// When any rows are tracked they are the source of truth for the character's
// total level: SyncClassLevels derives Level and ProficiencyBonus from them.
type ClassLevel struct {
	FoundryID string `json:"foundryId,omitempty"`
	Name      string `json:"name"`
	Levels    int    `json:"levels"`
}

// SyncClassLevels keeps the derived character level and proficiency bonus in
// sync with the structured class-level rows. When no rows are tracked the
// legacy free-form Class/Level fields remain the source of truth and nothing
// is changed. Rows whose name matches a known 5e class also drive the hit dice
// pools (see syncHitDicePoolsToClassRows).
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
	c.syncHitDicePoolsToClassRows()
}

// syncHitDicePoolsToClassRows keeps hit dice pools in sync with the tracked
// class-level rows: every level of a known class contributes one hit die of
// that class's die size (e.g. Fighter 3 -> three d10s). Pools whose die size
// matches a tracked class are resized to the summed level count, preserving
// the number of spent dice; pools for die sizes not covered by any tracked row
// are left untouched. With no rows tracked (legacy mode) the pools remain
// fully manual.
func (c *Character) syncHitDicePoolsToClassRows() {
	if len(c.ClassLevels) == 0 {
		return
	}
	// Sum levels per die size for rows whose name matches a known class.
	dieCounts := make(map[string]int)
	for _, cl := range c.ClassLevels {
		if sides, ok := classHitDieForName(cl.Name); ok && sides > 0 {
			dieCounts[fmt.Sprintf("d%d", sides)] += cl.Levels
		}
	}
	if len(dieCounts) == 0 {
		return
	}
	// Iterate die sizes in ascending order so pool ordering is deterministic.
	dies := make([]string, 0, len(dieCounts))
	for die := range dieCounts {
		dies = append(dies, die)
	}
	sort.Slice(dies, func(i, j int) bool {
		si, errI := strconv.Atoi(strings.TrimPrefix(dies[i], "d"))
		sj, errJ := strconv.Atoi(strings.TrimPrefix(dies[j], "d"))
		if errI != nil || errJ != nil {
			return dies[i] < dies[j]
		}
		return si < sj
	})
	for _, die := range dies {
		wantMax := dieCounts[die]
		found := false
		for i := range c.HitDicePools {
			if NormalizeDieSize(c.HitDicePools[i].Die) != die {
				continue
			}
			// Preserve the number of spent dice across resizes.
			spent := c.HitDicePools[i].Max - c.HitDicePools[i].Current
			if spent < 0 {
				spent = 0
			}
			c.HitDicePools[i].Max = wantMax
			current := wantMax - spent
			if current < 0 {
				current = 0
			}
			c.HitDicePools[i].Current = current
			found = true
		}
		if !found {
			c.HitDicePools = append(c.HitDicePools, HitDicePool{Die: die, Current: wantMax, Max: wantMax})
		}
	}
	c.normalizeHitDicePools()
	if len(c.HitDicePools) > 0 {
		c.HitDice = c.HitDiceSummary()
	}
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
