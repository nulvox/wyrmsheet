package character

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
)

type classMetaDef struct {
	Name          string
	HitDie        int // Hit die size for this class (e.g. 10 for Fighter)
	SubclassTitle string
	IsSpellcaster bool
	Subclasses    []subclassAliasDef
}

type subclassAliasDef struct {
	Canonical     string
	IsSpellcaster bool
	Keywords      []string
}

var standard5eClasses = []classMetaDef{
	{
		Name:          "Artificer",
		HitDie:        8,
		SubclassTitle: "Artificer Specialist",
		IsSpellcaster: true,
		Subclasses: []subclassAliasDef{
			{Canonical: "Alchemist", Keywords: []string{"alchemist"}},
			{Canonical: "Armorer", Keywords: []string{"armorer"}},
			{Canonical: "Artillerist", Keywords: []string{"artillerist"}},
			{Canonical: "Battle Smith", Keywords: []string{"battle smith"}},
		},
	},
	{
		Name:          "Barbarian",
		HitDie:        12,
		SubclassTitle: "Primal Path",
		IsSpellcaster: false,
		Subclasses: []subclassAliasDef{
			{Canonical: "Path of the Berserker", Keywords: []string{"berserker"}},
			{Canonical: "Path of the Totem Warrior", Keywords: []string{"totem warrior", "totem"}},
			{Canonical: "Path of the Battlerager", Keywords: []string{"battlerager"}},
			{Canonical: "Path of the Ancestral Guardian", Keywords: []string{"ancestral guardian"}},
			{Canonical: "Path of the Storm Herald", Keywords: []string{"storm herald"}},
			{Canonical: "Path of the Zealot", Keywords: []string{"zealot"}},
			{Canonical: "Path of the Beast", Keywords: []string{"path of the beast"}},
			{Canonical: "Path of Wild Magic", Keywords: []string{"wild magic"}},
		},
	},
	{
		Name:          "Bard",
		HitDie:        8,
		SubclassTitle: "Bard College",
		IsSpellcaster: true,
		Subclasses: []subclassAliasDef{
			{Canonical: "College of Lore", Keywords: []string{"college of lore", "lore"}},
			{Canonical: "College of Valor", Keywords: []string{"college of valor", "valor"}},
			{Canonical: "College of Glamour", Keywords: []string{"college of glamour", "glamour"}},
			{Canonical: "College of Swords", Keywords: []string{"college of swords", "swords"}},
			{Canonical: "College of Whispers", Keywords: []string{"college of whispers", "whispers"}},
			{Canonical: "College of Creation", Keywords: []string{"college of creation", "creation"}},
			{Canonical: "College of Eloquence", Keywords: []string{"college of eloquence", "eloquence"}},
			{Canonical: "College of Spirits", Keywords: []string{"college of spirits", "spirits"}},
		},
	},
	{
		Name:          "Cleric",
		HitDie:        8,
		SubclassTitle: "Divine Domain",
		IsSpellcaster: true,
		Subclasses: []subclassAliasDef{
			{Canonical: "Knowledge Domain", Keywords: []string{"knowledge domain", "knowledge"}},
			{Canonical: "Life Domain", Keywords: []string{"life domain", "life"}},
			{Canonical: "Light Domain", Keywords: []string{"light domain", "light"}},
			{Canonical: "Nature Domain", Keywords: []string{"nature domain", "nature"}},
			{Canonical: "Tempest Domain", Keywords: []string{"tempest domain", "tempest"}},
			{Canonical: "Trickery Domain", Keywords: []string{"trickery domain", "trickery"}},
			{Canonical: "War Domain", Keywords: []string{"war domain"}},
			{Canonical: "Death Domain", Keywords: []string{"death domain"}},
			{Canonical: "Arcana Domain", Keywords: []string{"arcana domain"}},
			{Canonical: "Forge Domain", Keywords: []string{"forge domain", "forge"}},
			{Canonical: "Grave Domain", Keywords: []string{"grave domain", "grave"}},
			{Canonical: "Order Domain", Keywords: []string{"order domain"}},
			{Canonical: "Peace Domain", Keywords: []string{"peace domain", "peace"}},
			{Canonical: "Twilight Domain", Keywords: []string{"twilight domain", "twilight"}},
		},
	},
	{
		Name:          "Druid",
		HitDie:        8,
		SubclassTitle: "Druid Circle",
		IsSpellcaster: true,
		Subclasses: []subclassAliasDef{
			{Canonical: "Circle of the Land", Keywords: []string{"circle of the land"}},
			{Canonical: "Circle of the Moon", Keywords: []string{"circle of the moon", "moon druid"}},
			{Canonical: "Circle of Dreams", Keywords: []string{"circle of dreams"}},
			{Canonical: "Circle of the Shepherd", Keywords: []string{"circle of the shepherd", "shepherd"}},
			{Canonical: "Circle of Spores", Keywords: []string{"circle of spores", "spores"}},
			{Canonical: "Circle of Stars", Keywords: []string{"circle of stars", "stars"}},
			{Canonical: "Circle of Wildfire", Keywords: []string{"circle of wildfire", "wildfire"}},
		},
	},
	{
		Name:          "Fighter",
		HitDie:        10,
		SubclassTitle: "Martial Archetype",
		IsSpellcaster: false,
		Subclasses: []subclassAliasDef{
			{Canonical: "Battle Master", Keywords: []string{"battle master", "battlemaster"}},
			{Canonical: "Champion", Keywords: []string{"champion"}},
			{Canonical: "Eldritch Knight", IsSpellcaster: true, Keywords: []string{"eldritch knight"}},
			{Canonical: "Purple Dragon Knight (Banneret)", Keywords: []string{"purple dragon knight", "banneret"}},
			{Canonical: "Arcane Archer", Keywords: []string{"arcane archer"}},
			{Canonical: "Cavalier", Keywords: []string{"cavalier"}},
			{Canonical: "Samurai", Keywords: []string{"samurai"}},
			{Canonical: "Echo Knight", Keywords: []string{"echo knight"}},
			{Canonical: "Psi Warrior", Keywords: []string{"psi warrior"}},
			{Canonical: "Rune Knight", Keywords: []string{"rune knight"}},
		},
	},
	{
		Name:          "Monk",
		HitDie:        8,
		SubclassTitle: "Monastic Tradition",
		IsSpellcaster: false,
		Subclasses: []subclassAliasDef{
			{Canonical: "Way of Shadow", Keywords: []string{"way of shadow", "way of the shadow", "shadow arts", "shadow monk"}},
			{Canonical: "Way of the Four Elements", Keywords: []string{"way of the four elements", "four elements", "disciple of the elements"}},
			{Canonical: "Way of the Open Hand", Keywords: []string{"way of the open hand", "open hand"}},
			{Canonical: "Way of the Long Death", Keywords: []string{"way of the long death", "long death"}},
			{Canonical: "Way of the Drunken Master", Keywords: []string{"way of the drunken master", "drunken master"}},
			{Canonical: "Way of the Kensei", Keywords: []string{"way of the kensei", "kensei"}},
			{Canonical: "Way of the Sun Soul", Keywords: []string{"way of the sun soul", "sun soul"}},
			{Canonical: "Way of Mercy", Keywords: []string{"way of mercy", "hand of healing", "hand of harm"}},
			{Canonical: "Way of the Astral Self", Keywords: []string{"way of the astral self", "astral self"}},
			{Canonical: "Way of the Ascendant Dragon", Keywords: []string{"way of the ascendant dragon", "ascendant dragon"}},
		},
	},
	{
		Name:          "Paladin",
		HitDie:        10,
		SubclassTitle: "Sacred Oath",
		IsSpellcaster: true,
		Subclasses: []subclassAliasDef{
			{Canonical: "Oath of Devotion", Keywords: []string{"oath of devotion", "devotion"}},
			{Canonical: "Oath of the Ancients", Keywords: []string{"oath of the ancients", "ancients"}},
			{Canonical: "Oath of Vengeance", Keywords: []string{"oath of vengeance", "vengeance"}},
			{Canonical: "Oathbreaker", Keywords: []string{"oathbreaker"}},
			{Canonical: "Oath of the Crown", Keywords: []string{"oath of the crown", "crown"}},
			{Canonical: "Oath of Conquest", Keywords: []string{"oath of conquest", "conquest"}},
			{Canonical: "Oath of Redemption", Keywords: []string{"oath of redemption", "redemption"}},
			{Canonical: "Oath of Glory", Keywords: []string{"oath of glory", "glory"}},
			{Canonical: "Oath of the Watchers", Keywords: []string{"oath of the watchers", "watchers"}},
		},
	},
	{
		Name:          "Ranger",
		HitDie:        10,
		SubclassTitle: "Ranger Archetype",
		IsSpellcaster: true,
		Subclasses: []subclassAliasDef{
			{Canonical: "Beast Master", Keywords: []string{"beast master", "beastmaster"}},
			{Canonical: "Hunter", Keywords: []string{"hunter"}},
			{Canonical: "Gloom Stalker", Keywords: []string{"gloom stalker", "gloomstalker"}},
			{Canonical: "Horizon Walker", Keywords: []string{"horizon walker"}},
			{Canonical: "Monster Slayer", Keywords: []string{"monster slayer"}},
			{Canonical: "Fey Wanderer", Keywords: []string{"fey wanderer"}},
			{Canonical: "Swarmkeeper", Keywords: []string{"swarmkeeper"}},
			{Canonical: "Drakewarden", Keywords: []string{"drakewarden"}},
		},
	},
	{
		Name:          "Rogue",
		HitDie:        8,
		SubclassTitle: "Roguish Archetype",
		IsSpellcaster: false,
		Subclasses: []subclassAliasDef{
			{Canonical: "Arcane Trickster", IsSpellcaster: true, Keywords: []string{"arcane trickster"}},
			{Canonical: "Assassin", Keywords: []string{"assassin"}},
			{Canonical: "Thief", Keywords: []string{"thief"}},
			{Canonical: "Inquisitive", Keywords: []string{"inquisitive"}},
			{Canonical: "Mastermind", Keywords: []string{"mastermind"}},
			{Canonical: "Scout", Keywords: []string{"scout"}},
			{Canonical: "Swashbuckler", Keywords: []string{"swashbuckler"}},
			{Canonical: "Phantom", Keywords: []string{"phantom"}},
			{Canonical: "Soulknife", Keywords: []string{"soulknife"}},
		},
	},
	{
		Name:          "Sorcerer",
		HitDie:        6,
		SubclassTitle: "Sorcerous Origin",
		IsSpellcaster: true,
		Subclasses: []subclassAliasDef{
			{Canonical: "Draconic Bloodline", Keywords: []string{"draconic bloodline", "draconic"}},
			{Canonical: "Wild Magic", Keywords: []string{"wild magic"}},
			{Canonical: "Divine Soul", Keywords: []string{"divine soul"}},
			{Canonical: "Shadow Magic", Keywords: []string{"shadow magic"}},
			{Canonical: "Storm Sorcery", Keywords: []string{"storm sorcery"}},
			{Canonical: "Aberrant Mind", Keywords: []string{"aberrant mind"}},
			{Canonical: "Clockwork Soul", Keywords: []string{"clockwork soul"}},
		},
	},
	{
		Name:          "Warlock",
		HitDie:        8,
		SubclassTitle: "Otherworldly Patron",
		IsSpellcaster: true,
		Subclasses: []subclassAliasDef{
			{Canonical: "The Archfey", Keywords: []string{"archfey", "the archfey"}},
			{Canonical: "The Fiend", Keywords: []string{"the fiend", "fiend"}},
			{Canonical: "The Great Old One", Keywords: []string{"great old one"}},
			{Canonical: "The Undying", Keywords: []string{"the undying", "undying"}},
			{Canonical: "The Celestial", Keywords: []string{"the celestial", "celestial"}},
			{Canonical: "The Hexblade", Keywords: []string{"hexblade"}},
			{Canonical: "The Fathomless", Keywords: []string{"fathomless"}},
			{Canonical: "The Genie", Keywords: []string{"the genie", "genie"}},
			{Canonical: "The Undead", Keywords: []string{"the undead"}},
		},
	},
	{
		Name:          "Wizard",
		HitDie:        6,
		SubclassTitle: "Arcane Tradition",
		IsSpellcaster: true,
		Subclasses: []subclassAliasDef{
			{Canonical: "School of Abjuration", Keywords: []string{"abjuration"}},
			{Canonical: "School of Conjuration", Keywords: []string{"conjuration"}},
			{Canonical: "School of Divination", Keywords: []string{"divination"}},
			{Canonical: "School of Enchantment", Keywords: []string{"enchantment"}},
			{Canonical: "School of Evocation", Keywords: []string{"evocation"}},
			{Canonical: "School of Illusion", Keywords: []string{"illusion"}},
			{Canonical: "School of Necromancy", Keywords: []string{"necromancy"}},
			{Canonical: "School of Transmutation", Keywords: []string{"transmutation"}},
			{Canonical: "War Magic", Keywords: []string{"war magic"}},
			{Canonical: "Chronurgy Magic", Keywords: []string{"chronurgy"}},
			{Canonical: "Graviturgy Magic", Keywords: []string{"graviturgy"}},
			{Canonical: "Bladesinging", Keywords: []string{"bladesinging", "bladesinger"}},
			{Canonical: "Order of Scribes", Keywords: []string{"order of scribes", "scribes"}},
		},
	},
}

// classHitDieForName returns the hit die size (e.g. 10) for a standard 5e
// class name, matched case-insensitively. It reports false for unknown names.
func classHitDieForName(name string) (int, bool) {
	key := strings.ToLower(strings.TrimSpace(name))
	if key == "" {
		return 0, false
	}
	for i := range standard5eClasses {
		if strings.ToLower(standard5eClasses[i].Name) == key {
			return standard5eClasses[i].HitDie, true
		}
	}
	return 0, false
}

// DetectClassAndSubclass identifies the character's primary 5e class and subclass
// from Class, Subclass, and FeaturesTraits.
func (c *Character) DetectClassAndSubclass() (className, subclassName, subclassTitle string) {
	rawClassLower := strings.ToLower(c.Class)
	rawSubLower := strings.ToLower(strings.TrimSpace(c.Subclass))
	rawFeatLower := strings.ToLower(c.FeaturesTraits)

	var matchedClass *classMetaDef
	for i := range standard5eClasses {
		cls := &standard5eClasses[i]
		if strings.Contains(rawClassLower, strings.ToLower(cls.Name)) {
			matchedClass = cls
			break
		}
	}
	if matchedClass == nil {
		return "", strings.TrimSpace(c.Subclass), "Subclass"
	}

	className = matchedClass.Name
	subclassTitle = matchedClass.SubclassTitle

	// 1. Check explicit c.Subclass against known subclasses for this class
	if rawSubLower != "" {
		for _, sc := range matchedClass.Subclasses {
			if rawSubLower == strings.ToLower(sc.Canonical) {
				return className, sc.Canonical, subclassTitle
			}
		}
		for _, sc := range matchedClass.Subclasses {
			for _, kw := range sc.Keywords {
				if containsWholeWord(rawSubLower, kw) {
					return className, sc.Canonical, subclassTitle
				}
			}
		}
		return className, strings.TrimSpace(c.Subclass), subclassTitle
	}

	// 2. Check c.Class for inline subclass keywords (e.g. "Archfey Warlock", "Way of Shadow Monk")
	for _, sc := range matchedClass.Subclasses {
		for _, kw := range sc.Keywords {
			if containsWholeWord(rawClassLower, kw) {
				return className, sc.Canonical, subclassTitle
			}
		}
	}

	// 3. Check c.FeaturesTraits for subclass headers (e.g. "==Monk: Way of the Shadow (Active)==")
	for _, sc := range matchedClass.Subclasses {
		for _, kw := range sc.Keywords {
			if len(kw) >= 6 && containsWholeWord(rawFeatLower, kw) {
				return className, sc.Canonical, subclassTitle
			}
		}
	}

	return className, "", subclassTitle
}

func containsWholeWord(haystack, needle string) bool {
	idx := strings.Index(haystack, needle)
	for idx != -1 {
		beforeOK := idx == 0 || !isWordChar(haystack[idx-1])
		end := idx + len(needle)
		afterOK := end == len(haystack) || !isWordChar(haystack[end])
		if beforeOK && afterOK {
			return true
		}
		next := strings.Index(haystack[idx+1:], needle)
		if next == -1 {
			break
		}
		idx += 1 + next
	}
	return false
}

func isWordChar(b byte) bool {
	return (b >= 'a' && b <= 'z') || (b >= 'A' && b <= 'Z') || (b >= '0' && b <= '9')
}

// IsSlotSpellcaster reports whether the character's detected class/subclass uses standard Vancian/Pact spell slots.
func (c *Character) IsSlotSpellcaster() bool {
	clsName, subName, _ := c.DetectClassAndSubclass()
	for _, cls := range standard5eClasses {
		if cls.Name == clsName {
			if cls.IsSpellcaster {
				return true
			}
			for _, sc := range cls.Subclasses {
				if sc.Canonical == subName && sc.IsSpellcaster {
					return true
				}
			}
			return false
		}
	}
	return c.Spellcasting.IsCaster
}

// ComputeClassProgression populates d.DetectedClass, d.DetectedSubclass, d.SubclassTitle,
// d.ClassMetrics, and d.RecommendedResources based on 5e.tools progression tables.
func (c *Character) ComputeClassProgression(d *DerivedStats) {
	clsName, subName, subTitle := c.DetectClassAndSubclass()
	d.DetectedClass = clsName
	d.DetectedSubclass = subName
	d.SubclassTitle = subTitle

	lvl := c.Level
	if lvl < 1 {
		lvl = 1
	}
	if lvl > 20 {
		lvl = 20
	}
	pb := c.EffectiveProficiencyBonus()
	strMod := c.AbilityMod("strength")
	dexMod := c.AbilityMod("dexterity")
	conMod := c.AbilityMod("constitution")
	intMod := c.AbilityMod("intelligence")
	wisMod := c.AbilityMod("wisdom")
	chaMod := c.AbilityMod("charisma")

	switch clsName {
	case "Monk":
		maDie := "1d4"
		if lvl >= 17 {
			maDie = "1d10"
		} else if lvl >= 11 {
			maDie = "1d8"
		} else if lvl >= 5 {
			maDie = "1d6"
		}
		unarmoredMove := "+0 ft"
		if lvl >= 18 {
			unarmoredMove = "+30 ft"
		} else if lvl >= 14 {
			unarmoredMove = "+25 ft"
		} else if lvl >= 10 {
			unarmoredMove = "+20 ft"
		} else if lvl >= 6 {
			unarmoredMove = "+15 ft"
		} else if lvl >= 2 {
			unarmoredMove = "+10 ft"
		}
		kiPoints := 0
		if lvl >= 2 {
			kiPoints = lvl
		}
		kiSaveDC := 8 + pb + wisMod
		unarmoredAC := 10 + dexMod + wisMod

		d.ClassMetrics = append(d.ClassMetrics,
			ClassMetric{Key: "martial_arts", Label: "Martial Arts", Value: maDie, Detail: "Unarmed & Monk weapon die"},
			ClassMetric{Key: "ki_points", Label: "Ki Pool", Value: fmt.Sprintf("%d / Short Rest", kiPoints), Detail: "Monk level"},
			ClassMetric{Key: "ki_save_dc", Label: "Ki Save DC", Value: strconv.Itoa(kiSaveDC), Detail: fmt.Sprintf("8 + PB (%+d) + WIS (%+d)", pb, wisMod)},
			ClassMetric{Key: "unarmored_ac", Label: "Unarmored AC", Value: strconv.Itoa(unarmoredAC), Detail: fmt.Sprintf("10 + DEX (%+d) + WIS (%+d)", dexMod, wisMod)},
			ClassMetric{Key: "unarmored_move", Label: "Unarmored Move", Value: unarmoredMove, Detail: "While unarmored & no shield"},
		)
		if lvl >= 3 {
			d.ClassMetrics = append(d.ClassMetrics,
				ClassMetric{Key: "deflect_missiles", Label: "Deflect Missiles", Value: fmt.Sprintf("1d10 %+d", dexMod+lvl), Detail: "1d10 + DEX + Monk level"},
			)
		}
		if lvl >= 4 {
			d.ClassMetrics = append(d.ClassMetrics,
				ClassMetric{Key: "slow_fall", Label: "Slow Fall", Value: fmt.Sprintf("-%d dmg", 5*lvl), Detail: "5 × Monk level"},
			)
		}

		if lvl >= 2 {
			d.RecommendedResources = append(d.RecommendedResources, ClassResource{
				Name:     "Ki Points",
				Current:  strconv.Itoa(kiPoints),
				Max:      strconv.Itoa(kiPoints),
				Recharge: "Short Rest",
				Die:      maDie,
				SaveDC:   strconv.Itoa(kiSaveDC),
				Notes:    fmt.Sprintf("Ki Save DC %d (8+PB+WIS) · Martial Arts %s · Unarmored Move %s", kiSaveDC, maDie, unarmoredMove),
			})
		}
		if subName == "Way of the Open Hand" && lvl >= 6 {
			d.RecommendedResources = append(d.RecommendedResources, ClassResource{
				Name:     "Wholeness of Body",
				Current:  "1",
				Max:      "1",
				Recharge: "Long Rest",
				Notes:    fmt.Sprintf("Action: regain %d HP (3 × Monk level)", 3*lvl),
			})
		}
		if subName == "Way of the Ascendant Dragon" && lvl >= 3 {
			d.RecommendedResources = append(d.RecommendedResources, ClassResource{
				Name:     "Breath of the Dragon",
				Current:  strconv.Itoa(pb),
				Max:      strconv.Itoa(pb),
				Recharge: "Long Rest",
				SaveDC:   strconv.Itoa(kiSaveDC),
				Notes:    "Free uses equal to PB (or spend 2 Ki)",
			})
		}

	case "Barbarian":
		rages := "2"
		if lvl == 20 {
			rages = "Unlimited"
		} else if lvl >= 17 {
			rages = "6"
		} else if lvl >= 12 {
			rages = "5"
		} else if lvl >= 6 {
			rages = "4"
		} else if lvl >= 3 {
			rages = "3"
		}
		rageDmg := "+2"
		if lvl >= 16 {
			rageDmg = "+4"
		} else if lvl >= 9 {
			rageDmg = "+3"
		}
		unarmoredAC := 10 + dexMod + conMod
		d.ClassMetrics = append(d.ClassMetrics,
			ClassMetric{Key: "rages", Label: "Rages", Value: rages + " / Long Rest"},
			ClassMetric{Key: "rage_damage", Label: "Rage Damage", Value: rageDmg, Detail: "Melee STR attacks"},
			ClassMetric{Key: "unarmored_ac", Label: "Unarmored AC", Value: strconv.Itoa(unarmoredAC), Detail: "10 + DEX + CON"},
		)
		if lvl >= 9 {
			bc := 1
			if lvl >= 17 {
				bc = 3
			} else if lvl >= 13 {
				bc = 2
			}
			d.ClassMetrics = append(d.ClassMetrics,
				ClassMetric{Key: "brutal_critical", Label: "Brutal Critical", Value: fmt.Sprintf("+%d die", bc)},
			)
		}
		d.RecommendedResources = append(d.RecommendedResources, ClassResource{
			Name:     "Rage",
			Current:  rages,
			Max:      rages,
			Recharge: "Long Rest",
			Die:      rageDmg,
			Notes:    fmt.Sprintf("%s melee STR damage, B/P/S resistance", rageDmg),
		})

	case "Bard":
		biDie := "1d6"
		if lvl >= 15 {
			biDie = "1d12"
		} else if lvl >= 10 {
			biDie = "1d10"
		} else if lvl >= 5 {
			biDie = "1d8"
		}
		biUses := chaMod
		if biUses < 1 {
			biUses = 1
		}
		biRecharge := "Long Rest"
		if lvl >= 5 {
			biRecharge = "Short Rest"
		}
		spellDC := 8 + pb + chaMod
		d.ClassMetrics = append(d.ClassMetrics,
			ClassMetric{Key: "bardic_inspiration", Label: "Bardic Inspiration", Value: fmt.Sprintf("%s (%d / %s)", biDie, biUses, biRecharge)},
			ClassMetric{Key: "spell_save_dc", Label: "Spell Save DC", Value: strconv.Itoa(spellDC), Detail: "8 + PB + CHA"},
		)
		if lvl >= 2 {
			sorDie := "1d6"
			if lvl >= 17 {
				sorDie = "1d12"
			} else if lvl >= 13 {
				sorDie = "1d10"
			} else if lvl >= 9 {
				sorDie = "1d8"
			}
			d.ClassMetrics = append(d.ClassMetrics, ClassMetric{Key: "song_of_rest", Label: "Song of Rest", Value: sorDie})
		}
		d.RecommendedResources = append(d.RecommendedResources, ClassResource{
			Name:     "Bardic Inspiration",
			Current:  strconv.Itoa(biUses),
			Max:      strconv.Itoa(biUses),
			Recharge: biRecharge,
			Die:      biDie,
			SaveDC:   strconv.Itoa(spellDC),
			Notes:    fmt.Sprintf("Bonus Action, %s bonus die (CHA mod uses)", biDie),
		})

	case "Cleric":
		spellDC := 8 + pb + wisMod
		d.ClassMetrics = append(d.ClassMetrics,
			ClassMetric{Key: "spell_save_dc", Label: "Spell Save DC", Value: strconv.Itoa(spellDC), Detail: "8 + PB + WIS"},
		)
		if lvl >= 2 {
			cdUses := 1
			if lvl >= 18 {
				cdUses = 3
			} else if lvl >= 6 {
				cdUses = 2
			}
			d.ClassMetrics = append(d.ClassMetrics,
				ClassMetric{Key: "channel_divinity", Label: "Channel Divinity", Value: fmt.Sprintf("%d / Short Rest", cdUses)},
			)
			d.RecommendedResources = append(d.RecommendedResources, ClassResource{
				Name:     "Channel Divinity",
				Current:  strconv.Itoa(cdUses),
				Max:      strconv.Itoa(cdUses),
				Recharge: "Short Rest",
				SaveDC:   strconv.Itoa(spellDC),
				Notes:    "Turn Undead, Harness Divine Power, Domain Channel",
			})
		}

	case "Druid":
		spellDC := 8 + pb + wisMod
		d.ClassMetrics = append(d.ClassMetrics,
			ClassMetric{Key: "spell_save_dc", Label: "Spell Save DC", Value: strconv.Itoa(spellDC), Detail: "8 + PB + WIS"},
		)
		if lvl >= 2 {
			wsUses := "2"
			if lvl == 20 {
				wsUses = "Unlimited"
			}
			maxCR := "CR 1/4"
			if subName == "Circle of the Moon" {
				if lvl >= 6 {
					maxCR = fmt.Sprintf("CR %d", lvl/3)
				} else {
					maxCR = "CR 1"
				}
			} else if lvl >= 8 {
				maxCR = "CR 1"
			} else if lvl >= 4 {
				maxCR = "CR 1/2"
			}
			d.ClassMetrics = append(d.ClassMetrics,
				ClassMetric{Key: "wild_shape", Label: "Wild Shape", Value: fmt.Sprintf("%s / Short Rest (%s)", wsUses, maxCR)},
			)
			d.RecommendedResources = append(d.RecommendedResources, ClassResource{
				Name:     "Wild Shape",
				Current:  wsUses,
				Max:      wsUses,
				Recharge: "Short Rest",
				Notes:    fmt.Sprintf("Max Beast %s", maxCR),
			})
		}

	case "Fighter":
		attacks := 1
		if lvl >= 20 {
			attacks = 4
		} else if lvl >= 11 {
			attacks = 3
		} else if lvl >= 5 {
			attacks = 2
		}
		d.ClassMetrics = append(d.ClassMetrics,
			ClassMetric{Key: "second_wind", Label: "Second Wind", Value: fmt.Sprintf("1d10 + %d", lvl), Detail: "1 / Short Rest"},
			ClassMetric{Key: "attacks", Label: "Attacks / Action", Value: strconv.Itoa(attacks)},
		)
		d.RecommendedResources = append(d.RecommendedResources, ClassResource{
			Name:     "Second Wind",
			Current:  "1",
			Max:      "1",
			Recharge: "Short Rest",
			Die:      fmt.Sprintf("1d10+%d", lvl),
			Notes:    "Bonus Action self-heal",
		})
		if lvl >= 2 {
			asUses := 1
			if lvl >= 17 {
				asUses = 2
			}
			d.ClassMetrics = append(d.ClassMetrics,
				ClassMetric{Key: "action_surge", Label: "Action Surge", Value: fmt.Sprintf("%d / Short Rest", asUses)},
			)
			d.RecommendedResources = append(d.RecommendedResources, ClassResource{
				Name:     "Action Surge",
				Current:  strconv.Itoa(asUses),
				Max:      strconv.Itoa(asUses),
				Recharge: "Short Rest",
				Notes:    "1 additional action on your turn",
			})
		}
		if lvl >= 9 {
			indUses := 1
			if lvl >= 17 {
				indUses = 3
			} else if lvl >= 13 {
				indUses = 2
			}
			d.RecommendedResources = append(d.RecommendedResources, ClassResource{
				Name:     "Indomitable",
				Current:  strconv.Itoa(indUses),
				Max:      strconv.Itoa(indUses),
				Recharge: "Long Rest",
				Notes:    "Reroll a failed saving throw",
			})
		}
		if subName == "Battle Master" && lvl >= 3 {
			sdCount := 4
			if lvl >= 15 {
				sdCount = 6
			} else if lvl >= 7 {
				sdCount = 5
			}
			sdDie := "1d8"
			if lvl >= 18 {
				sdDie = "1d12"
			} else if lvl >= 10 {
				sdDie = "1d10"
			}
			bestPhys := strMod
			if dexMod > bestPhys {
				bestPhys = dexMod
			}
			manDC := 8 + pb + bestPhys
			d.ClassMetrics = append(d.ClassMetrics,
				ClassMetric{Key: "superiority_dice", Label: "Superiority Dice", Value: fmt.Sprintf("%d × %s (DC %d)", sdCount, sdDie, manDC)},
			)
			d.RecommendedResources = append(d.RecommendedResources, ClassResource{
				Name:     "Superiority Dice",
				Current:  strconv.Itoa(sdCount),
				Max:      strconv.Itoa(sdCount),
				Recharge: "Short Rest",
				Die:      sdDie,
				SaveDC:   strconv.Itoa(manDC),
				Notes:    fmt.Sprintf("Maneuver Save DC %d (8+PB+STR/DEX)", manDC),
			})
		}
		if subName == "Arcane Archer" && lvl >= 3 {
			asDC := 8 + pb + intMod
			shotDie := "2d6"
			if lvl >= 18 {
				shotDie = "4d6"
			}
			d.ClassMetrics = append(d.ClassMetrics,
				ClassMetric{Key: "arcane_shot", Label: "Arcane Shot", Value: fmt.Sprintf("2 / Short Rest (DC %d)", asDC), Detail: fmt.Sprintf("8 + PB (%+d) + INT (%+d)", pb, intMod)},
			)
			d.RecommendedResources = append(d.RecommendedResources, ClassResource{
				Name:     "Arcane Shot",
				Current:  "2",
				Max:      "2",
				Recharge: "Short Rest",
				Die:      shotDie,
				SaveDC:   strconv.Itoa(asDC),
				Notes:    fmt.Sprintf("Arcane Shot Save DC %d (8+PB+INT) · 1/turn on shortbow/longbow hit", asDC),
			})
		}

	case "Paladin":
		loh := 5 * lvl
		dsUses := 1 + chaMod
		if dsUses < 1 {
			dsUses = 1
		}
		spellDC := 8 + pb + chaMod
		d.ClassMetrics = append(d.ClassMetrics,
			ClassMetric{Key: "lay_on_hands", Label: "Lay on Hands", Value: fmt.Sprintf("%d HP", loh), Detail: "5 × Paladin level"},
			ClassMetric{Key: "spell_save_dc", Label: "Spell Save DC", Value: strconv.Itoa(spellDC), Detail: "8 + PB + CHA"},
		)
		if lvl >= 6 {
			aura := chaMod
			if aura < 1 {
				aura = 1
			}
			d.ClassMetrics = append(d.ClassMetrics,
				ClassMetric{Key: "aura_of_protection", Label: "Aura of Protection", Value: FormatSigned(aura), Detail: "Bonus to saving throws"},
			)
		}
		d.RecommendedResources = append(d.RecommendedResources,
			ClassResource{
				Name:     "Lay on Hands Pool",
				Current:  strconv.Itoa(loh),
				Max:      strconv.Itoa(loh),
				Recharge: "Long Rest",
				Notes:    "Action: restore HP from pool or spend 5 HP to cure disease/poison",
			},
			ClassResource{
				Name:     "Divine Sense",
				Current:  strconv.Itoa(dsUses),
				Max:      strconv.Itoa(dsUses),
				Recharge: "Long Rest",
				Notes:    "1 + CHA mod uses",
			},
		)
		if lvl >= 3 {
			d.RecommendedResources = append(d.RecommendedResources, ClassResource{
				Name:     "Channel Divinity",
				Current:  "1",
				Max:      "1",
				Recharge: "Short Rest",
				SaveDC:   strconv.Itoa(spellDC),
				Notes:    "Sacred Oath Channel Divinity",
			})
		}

	case "Ranger":
		ffDie := "1d4"
		if lvl >= 14 {
			ffDie = "1d8"
		} else if lvl >= 6 {
			ffDie = "1d6"
		}
		spellDC := 8 + pb + wisMod
		d.ClassMetrics = append(d.ClassMetrics,
			ClassMetric{Key: "favored_foe", Label: "Favored Foe", Value: fmt.Sprintf("%s (%d / Long Rest)", ffDie, pb)},
			ClassMetric{Key: "spell_save_dc", Label: "Spell Save DC", Value: strconv.Itoa(spellDC), Detail: "8 + PB + WIS"},
		)
		d.RecommendedResources = append(d.RecommendedResources, ClassResource{
			Name:     "Favored Foe",
			Current:  strconv.Itoa(pb),
			Max:      strconv.Itoa(pb),
			Recharge: "Long Rest",
			Die:      ffDie,
			Notes:    "Mark target on hit (concentration, up to 1 min)",
		})

	case "Rogue":
		saDice := (lvl + 1) / 2
		d.ClassMetrics = append(d.ClassMetrics,
			ClassMetric{Key: "sneak_attack", Label: "Sneak Attack", Value: fmt.Sprintf("%dd6", saDice), Detail: "1/turn with advantage or ally"},
		)

	case "Sorcerer":
		spellDC := 8 + pb + chaMod
		d.ClassMetrics = append(d.ClassMetrics,
			ClassMetric{Key: "spell_save_dc", Label: "Spell Save DC", Value: strconv.Itoa(spellDC), Detail: "8 + PB + CHA"},
		)
		if lvl >= 2 {
			d.ClassMetrics = append(d.ClassMetrics,
				ClassMetric{Key: "sorcery_points", Label: "Sorcery Points", Value: fmt.Sprintf("%d / Long Rest", lvl)},
			)
			d.RecommendedResources = append(d.RecommendedResources, ClassResource{
				Name:     "Sorcery Points",
				Current:  strconv.Itoa(lvl),
				Max:      strconv.Itoa(lvl),
				Recharge: "Long Rest",
				SaveDC:   strconv.Itoa(spellDC),
				Notes:    "Font of Magic & Metamagic",
			})
		}

	case "Warlock":
		slots := 1
		if lvl >= 17 {
			slots = 4
		} else if lvl >= 11 {
			slots = 3
		} else if lvl >= 2 {
			slots = 2
		}
		slotLvl := (lvl + 1) / 2
		if slotLvl > 5 {
			slotLvl = 5
		}
		ord := map[int]string{1: "1st", 2: "2nd", 3: "3rd", 4: "4th", 5: "5th"}[slotLvl]
		invKnown := 0
		if lvl >= 18 {
			invKnown = 8
		} else if lvl >= 15 {
			invKnown = 7
		} else if lvl >= 12 {
			invKnown = 6
		} else if lvl >= 9 {
			invKnown = 5
		} else if lvl >= 7 {
			invKnown = 4
		} else if lvl >= 5 {
			invKnown = 3
		} else if lvl >= 2 {
			invKnown = 2
		}
		spellDC := 8 + pb + chaMod
		d.ClassMetrics = append(d.ClassMetrics,
			ClassMetric{Key: "pact_slots", Label: "Pact Slots", Value: fmt.Sprintf("%d × %s-level", slots, ord), Detail: "Short Rest"},
			ClassMetric{Key: "invocations", Label: "Invocations Known", Value: strconv.Itoa(invKnown)},
			ClassMetric{Key: "spell_save_dc", Label: "Spell Save DC", Value: strconv.Itoa(spellDC), Detail: "8 + PB + CHA"},
		)
		d.RecommendedResources = append(d.RecommendedResources, ClassResource{
			Name:     "Pact Magic Slots",
			Current:  strconv.Itoa(slots),
			Max:      strconv.Itoa(slots),
			Recharge: "Short Rest",
			Die:      ord + " level",
			SaveDC:   strconv.Itoa(spellDC),
			Notes:    fmt.Sprintf("All Pact slots cast at %s level", ord),
		})
		if subName == "The Archfey" {
			d.RecommendedResources = append(d.RecommendedResources, ClassResource{
				Name:     "Fey Presence",
				Current:  "1",
				Max:      "1",
				Recharge: "Short Rest",
				SaveDC:   strconv.Itoa(spellDC),
				Notes:    fmt.Sprintf("Action: 10-ft cube WIS save DC %d or Charmed/Frightened until end of next turn", spellDC),
			})
			if lvl >= 6 {
				d.RecommendedResources = append(d.RecommendedResources, ClassResource{
					Name:     "Misty Escape",
					Current:  "1",
					Max:      "1",
					Recharge: "Short Rest",
					Notes:    "Reaction on taking damage: turn invisible & teleport up to 60 ft",
				})
			}
		}

	case "Wizard":
		recLvls := (lvl + 1) / 2
		spellDC := 8 + pb + intMod
		d.ClassMetrics = append(d.ClassMetrics,
			ClassMetric{Key: "arcane_recovery", Label: "Arcane Recovery", Value: fmt.Sprintf("Up to %d slot levels", recLvls), Detail: "1 / Long Rest (on Short Rest)"},
			ClassMetric{Key: "spell_save_dc", Label: "Spell Save DC", Value: strconv.Itoa(spellDC), Detail: "8 + PB + INT"},
		)
		d.RecommendedResources = append(d.RecommendedResources, ClassResource{
			Name:     "Arcane Recovery",
			Current:  "1",
			Max:      "1",
			Recharge: "Long Rest",
			Notes:    fmt.Sprintf("Short Rest: recover up to %d combined spell slot levels (max 5th)", recLvls),
		})

	case "Artificer":
		spellDC := 8 + pb + intMod
		d.ClassMetrics = append(d.ClassMetrics,
			ClassMetric{Key: "spell_save_dc", Label: "Spell Save DC", Value: strconv.Itoa(spellDC), Detail: "8 + PB + INT"},
		)
		if lvl >= 2 {
			infItems := 2
			if lvl >= 18 {
				infItems = 6
			} else if lvl >= 14 {
				infItems = 5
			} else if lvl >= 10 {
				infItems = 4
			} else if lvl >= 6 {
				infItems = 3
			}
			d.ClassMetrics = append(d.ClassMetrics,
				ClassMetric{Key: "infused_items", Label: "Infused Items", Value: fmt.Sprintf("%d max", infItems)},
			)
		}
		if lvl >= 7 {
			fogUses := intMod
			if fogUses < 1 {
				fogUses = 1
			}
			d.RecommendedResources = append(d.RecommendedResources, ClassResource{
				Name:     "Flash of Genius",
				Current:  strconv.Itoa(fogUses),
				Max:      strconv.Itoa(fogUses),
				Recharge: "Long Rest",
				Die:      FormatSigned(intMod),
				Notes:    "Reaction: add INT mod to ability check or saving throw within 30 ft",
			})
		}
	}

	c.ComputeRaceBackgroundAndFeatProgression(d)
}

var (
	reInlineKiCost    = regexp.MustCompile(`(?i)\(\s*(\d+)(?:\s*-\s*(\d+))?\s*ki\s*\)`)
	rePureKiNote      = regexp.MustCompile(`(?i)^\d+\s*ki\s*(?:/\s*ea(?:ch)?)?$`)
	reSectionHeader   = regexp.MustCompile(`^==+\s*(.+?)\s*==+$`)
	reMarkdownHeading = regexp.MustCompile(`^#+\s*(.+?)\s*$`)
)

// NormalizeNonCasterSpellsAndFeatures migrates non-caster pseudo-spells (such as a Way of Shadow
// Monk's Shadow Arts spells, Ki features, or an Arcane Archer's cantrips/loot stored in Myth-Weavers
// spell slots) as well as racial traits, feats, and invocations into structured ClassFeatures and ClassResources.
func (c *Character) NormalizeNonCasterSpellsAndFeatures() {
	c.NormalizeCharacterFeaturesAndResources()
}

func (c *Character) normalizeMonkSpellsAndResources(subName string) {
	noteBlocks := parseMarkdownHeadingBlocks(c.SpellbookNotes)
	pb := c.EffectiveProficiencyBonus()
	wisMod := c.AbilityMod("wisdom")
	kiSaveDC := 8 + pb + wisMod
	maDie := "1d4"
	if c.Level >= 17 {
		maDie = "1d10"
	} else if c.Level >= 11 {
		maDie = "1d8"
	} else if c.Level >= 5 {
		maDie = "1d6"
	}
	kiMax := c.Level
	if kiMax < 0 {
		kiMax = 0
	}

	// Ensure Ki Points resource exists and has accurate Level-based max, Martial Arts die, and Ki Save DC
	hasKi := false
	for i := range c.ClassResources {
		if strings.Contains(strings.ToLower(c.ClassResources[i].Name), "ki") {
			hasKi = true
			c.ClassResources[i].Max = strconv.Itoa(kiMax)
			if c.ClassResources[i].Current == "" || c.ClassResources[i].Current == "4" && kiMax == 5 {
				c.ClassResources[i].Current = strconv.Itoa(kiMax)
			}
			if c.ClassResources[i].Recharge == "" {
				c.ClassResources[i].Recharge = "Short Rest"
			}
			c.ClassResources[i].Die = maDie
			c.ClassResources[i].SaveDC = strconv.Itoa(kiSaveDC)
			break
		}
	}
	if !hasKi && c.Level >= 2 {
		curKi := strconv.Itoa(kiMax)
		if len(c.Spellcasting.Levels) > 1 && strings.TrimSpace(c.Spellcasting.Levels[1].SlotsRemaining) != "" {
			curKi = strings.TrimSpace(c.Spellcasting.Levels[1].SlotsRemaining)
		}
		c.ClassResources = append(c.ClassResources, ClassResource{
			Name:     "Ki Points",
			Current:  curKi,
			Max:      strconv.Itoa(kiMax),
			Recharge: "Short Rest",
			Die:      maDie,
			SaveDC:   strconv.Itoa(kiSaveDC),
			Notes:    fmt.Sprintf("Ki Save DC %d (8+PB+WIS) · Martial Arts %s", kiSaveDC, maDie),
		})
	}

	// Convert any spells in c.Spellcasting.Levels into structured ClassFeatures
	for lvlIdx := range c.Spellcasting.Levels {
		sl := &c.Spellcasting.Levels[lvlIdx]
		for _, rawSp := range sl.Spells {
			sp := strings.TrimSpace(rawSp)
			if sp == "" || rePureKiNote.MatchString(sp) {
				continue
			}
			c.upsertMonkConvertedFeature(sp, sl.Level, subName, noteBlocks)
		}
		sl.SlotsTotal = ""
		sl.SlotsRemaining = ""
		sl.PreparedCount = ""
		sl.Spells = []string{}
	}
	c.Spellcasting.IsCaster = false
	c.Spellcasting.CastingAbility = ""
	c.Spellcasting.SpellSaveDC = ""
	c.Spellcasting.SpellAttackBonus = ""
	c.SpellbookNotes = ""
}

func (c *Character) upsertMonkConvertedFeature(rawEntry string, spellLevel int, subName string, noteBlocks map[string]string) {
	cleanName := strings.TrimSpace(reInlineKiCost.ReplaceAllString(rawEntry, ""))
	lowName := strings.ToLower(cleanName)

	// Determine if it's a Shadow Arts spell or a Monk class feature
	shadowSpells := map[string]bool{
		"minor illusion":     true,
		"darkness":           true,
		"darkvision":         true,
		"pass without trace": true,
		"silence":            true,
	}

	if shadowSpells[lowName] {
		displayName := "Shadow Arts: " + canonicalTitle(cleanName)
		costStr := "2 Ki"
		costAmt := 2
		if lowName == "minor illusion" || spellLevel == 0 {
			costStr = "0 Ki (Cantrip)"
			costAmt = 0
		}
		desc := noteBlocks[lowName]
		rng, dur := extractRangeAndDurationFromBlock(desc, lowName)
		src := "Way of Shadow 3"
		if subName != "" {
			src = subName + " 3"
		}
		c.upsertClassFeature(ClassFeature{
			Name:         displayName,
			Source:       src,
			Level:        3,
			Category:     "feature_spell",
			ActionType:   "Action",
			ResourceName: "Ki Points",
			ResourceCost: costStr,
			CostAmount:   costAmt,
			CostMax:      costAmt,
			Range:        rng,
			Duration:     dur,
			Description:  desc,
			Collapsed:    true,
		})
		return
	}

	// Otherwise it's an inline Monk feature like "Stunning strike (1ki)" or "Focused Aim (1-3 ki)"
	costAmt := 0
	costMax := 0
	costStr := ""
	if m := reInlineKiCost.FindStringSubmatch(rawEntry); len(m) >= 2 {
		costAmt, _ = strconv.Atoi(m[1])
		costMax = costAmt
		if len(m) >= 3 && m[2] != "" {
			costMax, _ = strconv.Atoi(m[2])
			costStr = fmt.Sprintf("%d–%d Ki", costAmt, costMax)
		} else {
			costStr = fmt.Sprintf("%d Ki", costAmt)
		}
	}
	canonical := canonicalMonkFeatureName(cleanName)
	feat := buildMonkFeatureStruct(canonical, "", c.Level)
	if costStr != "" {
		feat.ResourceName = "Ki Points"
		feat.ResourceCost = costStr
		feat.CostAmount = costAmt
		feat.CostMax = costMax
	}
	c.upsertClassFeature(feat)
}

func (c *Character) extractMarkdownFeaturesFromText(clsName, subName string) {
	if strings.TrimSpace(c.FeaturesTraits) == "" {
		return
	}

	lines := strings.Split(c.FeaturesTraits, "\n")
	currentSection := ""
	currentHeading := ""
	var currentBody []string

	flushHeading := func() {
		if currentHeading == "" {
			return
		}
		bodyText := strings.TrimSpace(strings.Join(currentBody, "\n"))
		c.addParsedMarkdownFeature(currentHeading, bodyText, currentSection, clsName, subName)
		currentHeading = ""
		currentBody = nil
	}

	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if m := reSectionHeader.FindStringSubmatch(trimmed); len(m) >= 2 {
			flushHeading()
			currentSection = strings.TrimSpace(m[1])
			continue
		}
		if m := reMarkdownHeading.FindStringSubmatch(trimmed); len(m) >= 2 {
			flushHeading()
			currentHeading = strings.TrimSpace(m[1])
			continue
		}
		if currentHeading == "" && strings.HasPrefix(strings.ToLower(trimmed), "feat:") {
			featVal := strings.TrimSpace(trimmed[len("feat:"):])
			if featVal != "" {
				c.upsertClassFeature(ClassFeature{
					Name:        featVal,
					Source:      firstNonEmpty(currentSection, "Feat"),
					Level:       1,
					Category:    "feat",
					ActionType:  "Passive",
					Description: deriveFeatDescription(featVal, currentSection),
					Collapsed:   true,
				})
			}
			continue
		}
		if currentHeading != "" {
			currentBody = append(currentBody, line)
		}
	}
	flushHeading()
}

func (c *Character) addParsedMarkdownFeature(heading, body, section, clsName, subName string) {
	canonical := canonicalMonkFeatureName(heading)
	low := strings.ToLower(canonical)

	secLower := strings.ToLower(section)
	if clsName == "Monk" && (strings.Contains(secLower, "monk") || strings.Contains(secLower, "mon:") || isKnownMonkFeature(low)) {
		feat := buildMonkFeatureStruct(canonical, body, c.Level)
		if subName != "" && strings.ToLower(feat.Name) == "shadow arts" {
			feat.Source = subName + " 3"
			feat.Category = "subclass"
		}
		c.upsertClassFeature(feat)
		return
	}

	// Skip empty-body bare headings for Warlock Invocations that are handled with full 5e.tools rules by normalizeDetectedRacialBackgroundAndFeats
	if body == "" && clsName == "Warlock" && (low == "book of ancient secrets" || low == "devil's sight" || low == "aspect of the moon" || low == "far scribe") {
		return
	}

	category := "class"
	source := section
	if strings.Contains(secLower, "haunted") || strings.Contains(secLower, "background") {
		category = "background"
	} else if strings.Contains(secLower, "human") || strings.Contains(secLower, "race") {
		category = "racial"
	}
	if source == "" {
		source = clsName
	}

	c.upsertClassFeature(ClassFeature{
		Name:        canonical,
		Source:      source,
		Level:       1,
		Category:    category,
		ActionType:  inferActionTypeFromBody(body),
		Description: body,
		Collapsed:   true,
	})
}

func (c *Character) upsertClassFeature(feat ClassFeature) {
	target := strings.ToLower(strings.TrimSpace(feat.Name))
	for i := range c.ClassFeatures {
		existing := strings.ToLower(strings.TrimSpace(c.ClassFeatures[i].Name))
		if existing == target {
			if c.ClassFeatures[i].Description == "" && feat.Description != "" {
				c.ClassFeatures[i].Description = feat.Description
			}
			if c.ClassFeatures[i].ResourceCost == "" && feat.ResourceCost != "" {
				c.ClassFeatures[i].ResourceName = feat.ResourceName
				c.ClassFeatures[i].ResourceCost = feat.ResourceCost
				c.ClassFeatures[i].CostAmount = feat.CostAmount
				c.ClassFeatures[i].CostMax = feat.CostMax
			}
			if c.ClassFeatures[i].Range == "" && feat.Range != "" {
				c.ClassFeatures[i].Range = feat.Range
				c.ClassFeatures[i].Duration = feat.Duration
			}
			if c.ClassFeatures[i].ChoicePool == "" && feat.ChoicePool != "" {
				c.ClassFeatures[i].ChoicePool = feat.ChoicePool
				c.ClassFeatures[i].ChoiceCount = feat.ChoiceCount
			}
			if len(c.ClassFeatures[i].ChoiceOptions) == 0 && len(feat.ChoiceOptions) > 0 {
				c.ClassFeatures[i].ChoiceOptions = feat.ChoiceOptions
				c.ClassFeatures[i].ChoiceCount = feat.ChoiceCount
			}
			if len(feat.SelectedChoices) > 0 {
				if feat.ChoiceCount == 1 {
					if len(c.ClassFeatures[i].SelectedChoices) == 0 {
						c.ClassFeatures[i].SelectedChoices = feat.SelectedChoices
					}
				} else {
					c.ClassFeatures[i].SelectedChoices = mergeUniqueChoices(c.ClassFeatures[i].SelectedChoices, feat.SelectedChoices)
				}
			}
			if feat.IsTceOptional {
				c.ClassFeatures[i].IsTceOptional = true
			}
			return
		}
	}
	c.ClassFeatures = append(c.ClassFeatures, feat)
}

func mergeUniqueChoices(existing, added []string) []string {
	seen := make(map[string]bool, len(existing))
	var out []string
	for _, s := range existing {
		t := strings.TrimSpace(s)
		if t != "" && !seen[strings.ToLower(t)] {
			seen[strings.ToLower(t)] = true
			out = append(out, t)
		}
	}
	for _, s := range added {
		t := strings.TrimSpace(s)
		if t != "" && !seen[strings.ToLower(t)] {
			seen[strings.ToLower(t)] = true
			out = append(out, t)
		}
	}
	return out
}

func canonicalMonkFeatureName(name string) string {
	trimmed := strings.TrimSpace(name)
	switch strings.ToLower(trimmed) {
	case "stunning strike":
		return "Stunning Strike"
	case "focused aim":
		return "Focused Aim"
	case "ki fueled attack", "ki-fueled attack":
		return "Ki-Fueled Attack"
	case "quickened healing":
		return "Quickened Healing"
	case "slow fall":
		return "Slow Fall"
	case "flurry of blows":
		return "Flurry of Blows"
	case "patient defense":
		return "Patient Defense"
	case "step of the wind":
		return "Step of the Wind"
	case "deflect missiles":
		return "Deflect Missiles"
	case "shadow arts":
		return "Shadow Arts"
	case "martial arts":
		return "Martial Arts"
	case "unarmored defense":
		return "Unarmored Defense"
	case "unarmored movement":
		return "Unarmored Movement"
	case "extra attack":
		return "Extra Attack"
	case "ki points", "ki":
		return "Ki Points"
	default:
		return trimmed
	}
}

func isKnownMonkFeature(low string) bool {
	switch low {
	case "martial arts", "unarmored defense", "flurry of blows", "patient defense",
		"step of the wind", "deflect missiles", "shadow arts", "ki-fueled attack",
		"ki points", "quickened healing", "slow fall", "unarmored movement",
		"extra attack", "stunning strike", "focused aim":
		return true
	default:
		return false
	}
}

func buildMonkFeatureStruct(name, body string, charLevel int) ClassFeature {
	low := strings.ToLower(name)
	feat := ClassFeature{
		Name:        name,
		Source:      "Monk",
		Level:       1,
		Category:    "class",
		ActionType:  "Passive",
		Description: body,
		Collapsed:   true,
	}

	switch low {
	case "martial arts":
		feat.Source = "Monk 1"
		feat.Level = 1
		feat.ActionType = "Bonus Action / Passive"
	case "unarmored defense":
		feat.Source = "Monk 1"
		feat.Level = 1
		feat.ActionType = "Passive"
	case "ki points":
		feat.Source = "Monk 2"
		feat.Level = 2
		feat.ActionType = "Passive"
	case "flurry of blows":
		feat.Source = "Monk 2"
		feat.Level = 2
		feat.ActionType = "Bonus Action"
		feat.ResourceName = "Ki Points"
		feat.ResourceCost = "1 Ki"
		feat.CostAmount = 1
		feat.CostMax = 1
	case "patient defense":
		feat.Source = "Monk 2"
		feat.Level = 2
		feat.ActionType = "Bonus Action"
		feat.ResourceName = "Ki Points"
		feat.ResourceCost = "1 Ki"
		feat.CostAmount = 1
		feat.CostMax = 1
	case "step of the wind":
		feat.Source = "Monk 2"
		feat.Level = 2
		feat.ActionType = "Bonus Action"
		feat.ResourceName = "Ki Points"
		feat.ResourceCost = "1 Ki"
		feat.CostAmount = 1
		feat.CostMax = 1
	case "unarmored movement":
		feat.Source = "Monk 2"
		feat.Level = 2
		feat.ActionType = "Passive"
	case "deflect missiles":
		feat.Source = "Monk 3"
		feat.Level = 3
		feat.ActionType = "Reaction"
		feat.ResourceName = "Ki Points"
		feat.ResourceCost = "0–1 Ki"
		feat.CostAmount = 1
		feat.CostMax = 1
	case "shadow arts":
		feat.Source = "Way of Shadow 3"
		feat.Level = 3
		feat.Category = "subclass"
		feat.ActionType = "Action"
		feat.ResourceName = "Ki Points"
		feat.ResourceCost = "2 Ki"
		feat.CostAmount = 2
		feat.CostMax = 2
	case "ki-fueled attack":
		feat.Source = "Monk 3 (TCE)"
		feat.Level = 3
		feat.Category = "optional"
		feat.IsTceOptional = true
		feat.ActionType = "Bonus Action"
		feat.ResourceName = "Ki Points"
		feat.ResourceCost = "Trigger (≥1 Ki spent)"
		feat.CostAmount = 0
		feat.CostMax = 0
	case "quickened healing":
		feat.Source = "Monk 4 (TCE)"
		feat.Level = 4
		feat.Category = "optional"
		feat.IsTceOptional = true
		feat.ActionType = "Action"
		feat.ResourceName = "Ki Points"
		feat.ResourceCost = "2 Ki"
		feat.CostAmount = 2
		feat.CostMax = 2
	case "slow fall":
		feat.Source = "Monk 4"
		feat.Level = 4
		feat.ActionType = "Reaction"
	case "extra attack":
		feat.Source = "Monk 5"
		feat.Level = 5
		feat.ActionType = "Passive"
		if feat.Description == "" {
			feat.Description = "Beginning at 5th level, you can attack twice, instead of once, whenever you take the Attack action on your turn."
		}
	case "stunning strike":
		feat.Source = "Monk 5"
		feat.Level = 5
		feat.ActionType = "On Hit / Trigger"
		feat.ResourceName = "Ki Points"
		feat.ResourceCost = "1 Ki"
		feat.CostAmount = 1
		feat.CostMax = 1
	case "focused aim":
		feat.Source = "Monk 5 (TCE)"
		feat.Level = 5
		feat.Category = "optional"
		feat.IsTceOptional = true
		feat.ActionType = "On Hit / Trigger"
		feat.ResourceName = "Ki Points"
		feat.ResourceCost = "1–3 Ki"
		feat.CostAmount = 1
		feat.CostMax = 3
	default:
		feat.Level = charLevel
		feat.ActionType = inferActionTypeFromBody(body)
	}
	return feat
}

func inferActionTypeFromBody(body string) string {
	low := strings.ToLower(body)
	if strings.Contains(low, "bonus action") {
		return "Bonus Action"
	}
	if strings.Contains(low, "reaction") {
		return "Reaction"
	}
	if strings.Contains(low, "as an action") || strings.Contains(low, "use your action") {
		return "Action"
	}
	return "Passive"
}

func parseMarkdownHeadingBlocks(text string) map[string]string {
	out := make(map[string]string)
	if strings.TrimSpace(text) == "" {
		return out
	}
	lines := strings.Split(text, "\n")
	curKey := ""
	var curLines []string
	flush := func() {
		if curKey != "" {
			out[curKey] = strings.TrimSpace(strings.Join(curLines, "\n"))
		}
		curKey = ""
		curLines = nil
	}
	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if m := reMarkdownHeading.FindStringSubmatch(trimmed); len(m) >= 2 {
			flush()
			curKey = strings.ToLower(strings.TrimSpace(m[1]))
			continue
		}
		if curKey != "" {
			curLines = append(curLines, line)
		}
	}
	flush()
	return out
}

func extractRangeAndDurationFromBlock(desc, lowSpellName string) (rng, dur string) {
	for _, line := range strings.Split(desc, "\n") {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(strings.ToLower(trimmed), "range:") {
			rng = strings.TrimSpace(trimmed[len("range:"):])
		} else if strings.HasPrefix(strings.ToLower(trimmed), "duration:") {
			dur = strings.TrimSpace(trimmed[len("duration:"):])
		}
	}
	if rng == "" || dur == "" {
		switch lowSpellName {
		case "minor illusion":
			return firstNonEmpty(rng, "30 feet"), firstNonEmpty(dur, "1 minute")
		case "darkness":
			return firstNonEmpty(rng, "60 feet"), firstNonEmpty(dur, "Concentration, up to 10 minutes")
		case "darkvision":
			return firstNonEmpty(rng, "Touch"), firstNonEmpty(dur, "8 hours")
		case "pass without trace":
			return firstNonEmpty(rng, "Self"), firstNonEmpty(dur, "Concentration, up to 1 hour")
		case "silence":
			return firstNonEmpty(rng, "120 feet"), firstNonEmpty(dur, "Concentration, up to 10 minutes")
		}
	}
	return rng, dur
}

func canonicalTitle(s string) string {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case "minor illusion":
		return "Minor Illusion"
	case "pass without trace":
		return "Pass without Trace"
	case "darkness":
		return "Darkness"
	case "darkvision":
		return "Darkvision"
	case "silence":
		return "Silence"
	default:
		return strings.TrimSpace(s)
	}
}

func deriveFeatDescription(featVal, section string) string {
	if strings.Contains(strings.ToLower(featVal), "devil's sight") {
		return "Eldritch Invocation (via Eldritch Adept feat): You can see normally in darkness, both magical and nonmagical, to a distance of 120 feet."
	}
	if section != "" {
		return "Granted via " + section
	}
	return ""
}

func firstNonEmpty(a, b string) string {
	if strings.TrimSpace(a) != "" {
		return a
	}
	return b
}
