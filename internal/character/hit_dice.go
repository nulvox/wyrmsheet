package character

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
)

// HitDicePool tracks one pool of hit dice sharing the same die size.
// Multiclass characters can have several pools (e.g. Fighter d10 plus Ranger d8),
// each tracked independently: Current is the number of unspent dice, Max is the
// total number of dice in the pool.
type HitDicePool struct {
	Die     string `json:"die"`     // Normalized die size, e.g. "d8", "d10"
	Current int    `json:"current"` // Number of unspent hit dice
	Max     int    `json:"max"`     // Total number of hit dice in the pool
}

// Token patterns for legacy free-form hit dice fragments.
var (
	diceCountTokenRe = regexp.MustCompile(`^(\d+)\s*d\s*(\d+)$`)
	dieOnlyTokenRe   = regexp.MustCompile(`^d(\d+)$`)
	bareNumberRe     = regexp.MustCompile(`^\d+$`)
)

// ParseHitDiceString converts a legacy free-form hit dice string into
// structured pools. It tokenizes on "/" and whitespace, then pairs bare
// counts with adjacent die tokens:
//
//	"5/5d8"        -> current 5 of 5 d8   (Dima-style)
//	"5 d10"        -> 5 d10               (Kriegar-style)
//	"5d8 / 5"      -> current 5 of 5 d8   (Ohm-style)
//	"3/5d8 / 2/3d10" -> two mixed pools   (multiclass)
//
// Fragments that do not mention a die are ignored.
func ParseHitDiceString(s string) []HitDicePool {
	tokens := strings.FieldsFunc(s, func(r rune) bool {
		return r == '/' || r == ' ' || r == '\t' || r == '\n'
	})
	var pools []HitDicePool
	for i := 0; i < len(tokens); i++ {
		tok := tokens[i]
		if m := diceCountTokenRe.FindStringSubmatch(tok); m != nil {
			// "NdM" token: N is the total; an adjacent bare number may
			// override the remaining count ("5d8 / 5").
			maxDice, err1 := strconv.Atoi(m[1])
			sides, err2 := strconv.Atoi(m[2])
			if err1 != nil || err2 != nil || sides <= 0 || maxDice < 0 {
				continue
			}
			current := maxDice
			if i+1 < len(tokens) && bareNumberRe.MatchString(tokens[i+1]) {
				if v, err := strconv.Atoi(tokens[i+1]); err == nil && v >= 0 {
					current = v
				}
				i++
			}
			if current > maxDice {
				current = maxDice
			}
			pools = append(pools, HitDicePool{Die: fmt.Sprintf("d%d", sides), Current: current, Max: maxDice})
			continue
		}
		if bareNumberRe.MatchString(tok) {
			// Bare count: pair it with an adjacent die token.
			// "5/5d8" -> current 5 of 5; "5 d10" -> 5 d10.
			if i+1 >= len(tokens) {
				continue
			}
			next := tokens[i+1]
			count, err := strconv.Atoi(tok)
			if err != nil || count < 0 {
				continue
			}
			if m := diceCountTokenRe.FindStringSubmatch(next); m != nil {
				sides, err := strconv.Atoi(m[2])
				maxDice, err2 := strconv.Atoi(m[1])
				if err != nil || err2 != nil || sides <= 0 || maxDice < 0 {
					continue
				}
				current := count
				if current > maxDice {
					current = maxDice
				}
				pools = append(pools, HitDicePool{Die: fmt.Sprintf("d%d", sides), Current: current, Max: maxDice})
				i++
				continue
			}
			if m := dieOnlyTokenRe.FindStringSubmatch(next); m != nil {
				sides, err := strconv.Atoi(m[1])
				if err != nil || sides <= 0 {
					continue
				}
				pools = append(pools, HitDicePool{Die: fmt.Sprintf("d%d", sides), Current: count, Max: count})
				i++
				continue
			}
			continue
		}
		if m := dieOnlyTokenRe.FindStringSubmatch(tok); m != nil {
			// Standalone "dN" token: assume one die.
			sides, err := strconv.Atoi(m[1])
			if err != nil || sides <= 0 {
				continue
			}
			pools = append(pools, HitDicePool{Die: fmt.Sprintf("d%d", sides), Current: 1, Max: 1})
		}
	}
	return pools
}

// NormalizeDieSize canonicalizes a die-size string such as "1d8", "D8", or "8"
// to the lowercase "dN" form used by HitDicePool.
func NormalizeDieSize(die string) string {
	d := strings.ToLower(strings.TrimSpace(die))
	d = strings.TrimPrefix(d, "1")
	if !strings.HasPrefix(d, "d") {
		d = "d" + d
	}
	return d
}

// SyncHitDice migrates a legacy free-form HitDice string into structured
// HitDicePools and keeps the legacy string in sync as a derived summary
// (e.g. "5/5d8 / 3/3d10") so Myth-Weavers round-trip export keeps working.
func (c *Character) SyncHitDice() {
	if len(c.HitDicePools) == 0 {
		if s := strings.TrimSpace(c.HitDice); s != "" {
			c.HitDicePools = ParseHitDiceString(s)
		}
	}
	c.normalizeHitDicePools()
	if len(c.HitDicePools) > 0 {
		c.HitDice = c.HitDiceSummary()
	} else {
		c.HitDice = ""
	}
}

// normalizeHitDicePools clamps each pool's current count into [0, max],
// normalizes die sizes, and drops empty or malformed pools.
func (c *Character) normalizeHitDicePools() {
	if len(c.HitDicePools) == 0 {
		return
	}
	out := make([]HitDicePool, 0, len(c.HitDicePools))
	for _, p := range c.HitDicePools {
		die := NormalizeDieSize(p.Die)
		if p.Max < 0 {
			p.Max = 0
		}
		if p.Current < 0 {
			p.Current = 0
		}
		if p.Current > p.Max {
			p.Current = p.Max
		}
		p.Die = die
		out = append(out, p)
	}
	c.HitDicePools = out
}

// HitDiceSummary returns a compact display string for the pools,
// e.g. "5/5d8 / 3/3d10".
func (c *Character) HitDiceSummary() string {
	parts := make([]string, 0, len(c.HitDicePools))
	for _, p := range c.HitDicePools {
		parts = append(parts, fmt.Sprintf("%d/%d%s", p.Current, p.Max, p.Die))
	}
	return strings.Join(parts, " / ")
}

// TotalHitDice returns the total number of hit dice across all pools.
func (c *Character) TotalHitDice() int {
	total := 0
	for _, p := range c.HitDicePools {
		total += p.Max
	}
	return total
}

// SpendHitDie spends one hit die of the given size (e.g. "d8").
// It reports whether a die was spent; false means no pool of that size
// existed or that pool was already empty.
func (c *Character) SpendHitDie(die string) bool {
	target := NormalizeDieSize(die)
	for i := range c.HitDicePools {
		if c.HitDicePools[i].Die == target && c.HitDicePools[i].Current > 0 {
			c.HitDicePools[i].Current--
			c.HitDice = c.HitDiceSummary()
			return true
		}
	}
	return false
}

// RestoreHitDice refills every hit dice pool to its maximum (long rest).
func (c *Character) RestoreHitDice() {
	for i := range c.HitDicePools {
		c.HitDicePools[i].Current = c.HitDicePools[i].Max
	}
	c.HitDice = c.HitDiceSummary()
}
