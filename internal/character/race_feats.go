package character

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
)

type raceAliasDef struct {
	Canonical string
	Keywords  []string
}

var standard5eRaces = []raceAliasDef{
	{Canonical: "Human (Variant)", Keywords: []string{"human variant", "human(variant)", "human (variant)", "variant human"}},
	{Canonical: "Human", Keywords: []string{"human"}},
	{Canonical: "Elf (Eladrin)", Keywords: []string{"eladrin", "eledrin", "elf eladrin", "elf eledrin"}},
	{Canonical: "Elf (High)", Keywords: []string{"high elf", "elf (high)", "moon elf", "sun elf"}},
	{Canonical: "Elf (Wood)", Keywords: []string{"wood elf", "elf (wood)"}},
	{Canonical: "Elf (Drow)", Keywords: []string{"drow", "dark elf"}},
	{Canonical: "Elf (Shadar-kai, MTF)", Keywords: []string{"shadar-kai", "shadar kai"}},
	{Canonical: "Elf (Sea, MTF)", Keywords: []string{"sea elf"}},
	{Canonical: "Elf (Pallid, EGW)", Keywords: []string{"pallid elf"}},
	{Canonical: "Elf", Keywords: []string{"elf"}},
	{Canonical: "Dwarf (Hill)", Keywords: []string{"hill dwarf", "dwarf (hill)"}},
	{Canonical: "Dwarf (Mountain)", Keywords: []string{"mountain dwarf", "dwarf (mountain)"}},
	{Canonical: "Dwarf (Duergar, MTF)", Keywords: []string{"duergar", "gray dwarf"}},
	{Canonical: "Dwarf", Keywords: []string{"dwarf"}},
	{Canonical: "Halfling (Lightfoot)", Keywords: []string{"lightfoot", "halfling (lightfoot)"}},
	{Canonical: "Halfling (Stout)", Keywords: []string{"stout halfling", "halfling (stout)"}},
	{Canonical: "Halfling", Keywords: []string{"halfling"}},
	{Canonical: "Gnome (Forest)", Keywords: []string{"forest gnome", "gnome (forest)"}},
	{Canonical: "Gnome (Rock)", Keywords: []string{"rock gnome", "gnome (rock)"}},
	{Canonical: "Gnome (Deep, MTF)", Keywords: []string{"deep gnome", "svirfneblin"}},
	{Canonical: "Gnome", Keywords: []string{"gnome"}},
	{Canonical: "Half-Elf", Keywords: []string{"half-elf", "half elf"}},
	{Canonical: "Half-Orc", Keywords: []string{"half-orc", "half orc"}},
	{Canonical: "Dragonborn", Keywords: []string{"dragonborn"}},
	{Canonical: "Tiefling", Keywords: []string{"tiefling"}},
	{Canonical: "Aasimar (VGM)", Keywords: []string{"aasimar"}},
	{Canonical: "Goliath (VGM)", Keywords: []string{"goliath"}},
	{Canonical: "Tabaxi (VGM)", Keywords: []string{"tabaxi"}},
	{Canonical: "Firbolg (VGM)", Keywords: []string{"firbolg"}},
	{Canonical: "Kenku (VGM)", Keywords: []string{"kenku"}},
	{Canonical: "Tortle (MPMM)", Keywords: []string{"tortle"}},
	{Canonical: "Harengon (MPMM)", Keywords: []string{"harengon"}},
	{Canonical: "Fairy (MPMM)", Keywords: []string{"fairy"}},
	{Canonical: "Warforged (ERLW)", Keywords: []string{"warforged"}},
	{Canonical: "Changeling (ERLW)", Keywords: []string{"changeling"}},
	{Canonical: "Kalashtar (ERLW)", Keywords: []string{"kalashtar"}},
	{Canonical: "Shifter (ERLW)", Keywords: []string{"shifter"}},
	{Canonical: "Dhampir (VRGR)", Keywords: []string{"dhampir"}},
	{Canonical: "Hexblood (VRGR)", Keywords: []string{"hexblood"}},
	{Canonical: "Reborn (VRGR)", Keywords: []string{"reborn"}},
}

type backgroundAliasDef struct {
	Canonical   string
	FeatureName string
	Source      string
	Keywords    []string
	Description string
}

var standard5eBackgrounds = []backgroundAliasDef{
	{
		Canonical:   "Entertainer",
		FeatureName: "By Popular Demand",
		Source:      "Entertainer (PHB)",
		Keywords:    []string{"entertainer", "by popular demand"},
		Description: "You can always find a place to perform, usually in an inn or tavern but possibly with a circus, at a theater, or even in a noble's court. At such a place, you receive free lodging and food of a modest or comfortable standard (depending on the quality of the establishment), as long as you perform each night. In addition, your performance makes you something of a local figure. When strangers recognize you in a town where you have performed, they typically take a liking to you.",
	},
	{
		Canonical:   "Sailor",
		FeatureName: "Ship's Passage",
		Source:      "Sailor (PHB)",
		Keywords:    []string{"sailor", "ship's passage"},
		Description: "When you need to, you can secure free passage on a sailing ship for yourself and your adventuring companions. You might sail on the ship you served on, or another ship you have good relations with (perhaps one captained by a former crewmate). Because you're calling in a favor, you can't be certain of a schedule or route that will meet your every need. Your Dungeon Master will determine how long it takes to get where you need to go. In return for your free passage, you and your companions are expected to assist the crew during the voyage.",
	},
	{
		Canonical:   "Urchin",
		FeatureName: "City Secrets",
		Source:      "Urchin (PHB)",
		Keywords:    []string{"urchin", "city secrets", "knows secret passages"},
		Description: "You know the secret patterns and flow to cities and can find passages through the urban sprawl that others would miss. When you are not in combat, you (and companions you lead) can travel between any two locations in the city twice as fast as your speed would normally allow.",
	},
	{
		Canonical:   "Haunted One",
		FeatureName: "Heart of Darkness",
		Source:      "Haunted One (VRGR)",
		Keywords:    []string{"haunted one", "heart of darkness"},
		Description: "Those who look into your eyes can see that you have faced unimaginable horror and that you are no stranger to darkness. Though they might fear you, commoners will extend you every courtesy and do their utmost to help you. Unless you have shown yourself to be a danger to them, they will even take up arms to fight alongside you, should you find yourself facing an enemy alone.",
	},
	{
		Canonical:   "Acolyte",
		FeatureName: "Shelter of the Faithful",
		Source:      "Acolyte (PHB)",
		Keywords:    []string{"acolyte", "shelter of the faithful"},
		Description: "As an acolyte, you command the respect of those who share your faith, and you can perform the religious ceremonies of your deity. You and your adventuring companions can expect to receive free healing and care at a temple, shrine, or other established presence of your faith.",
	},
	{
		Canonical:   "Charlatan",
		FeatureName: "False Identity",
		Source:      "Charlatan (PHB)",
		Keywords:    []string{"charlatan", "false identity"},
		Description: "You have created a second identity that includes documentation, established acquaintances, and disguises that allow you to assume that persona.",
	},
	{
		Canonical:   "Criminal",
		FeatureName: "Criminal Contact",
		Source:      "Criminal (PHB)",
		Keywords:    []string{"criminal", "criminal contact"},
		Description: "You have a reliable and trustworthy contact who acts as your liaison to a network of other criminals.",
	},
	{
		Canonical:   "Folk Hero",
		FeatureName: "Rustic Hospitality",
		Source:      "Folk Hero (PHB)",
		Keywords:    []string{"folk hero", "rustic hospitality"},
		Description: "Since you come from the ranks of the common folk, you fit in among them with ease. You can find a place to hide, rest, or recuperate among other commoners, unless you have shown yourself to be a danger to them.",
	},
	{
		Canonical:   "Guild Artisan",
		FeatureName: "Guild Membership",
		Source:      "Guild Artisan (PHB)",
		Keywords:    []string{"guild artisan", "guild membership"},
		Description: "As an established and respected member of a guild, you can rely on certain benefits that membership provides.",
	},
	{
		Canonical:   "Hermit",
		FeatureName: "Discovery",
		Source:      "Hermit (PHB)",
		Keywords:    []string{"hermit"},
		Description: "The quiet seclusion of your extended hermitage gave you access to a unique and powerful discovery.",
	},
	{
		Canonical:   "Noble",
		FeatureName: "Position of Privilege",
		Source:      "Noble (PHB)",
		Keywords:    []string{"noble", "position of privilege"},
		Description: "Thanks to your noble birth, people are inclined to think the best of you. You are welcome in high society, and people assume you have the right to be wherever you are.",
	},
	{
		Canonical:   "Outlander",
		FeatureName: "Wanderer",
		Source:      "Outlander (PHB)",
		Keywords:    []string{"outlander", "wanderer"},
		Description: "You have an excellent memory for maps and geography, and you can always recall the general layout of terrain, settlements, and other features around you. In addition, you can find food and fresh water for yourself and up to five other people each day.",
	},
	{
		Canonical:   "Sage",
		FeatureName: "Researcher",
		Source:      "Sage (PHB)",
		Keywords:    []string{"sage", "researcher"},
		Description: "When you attempt to learn or recall a piece of lore, if you do not know that information, you often know where and from whom you can obtain it.",
	},
	{
		Canonical:   "Soldier",
		FeatureName: "Military Rank",
		Source:      "Soldier (PHB)",
		Keywords:    []string{"soldier", "military rank"},
		Description: "You have a military rank from your career as a soldier. Soldiers loyal to your former military organization still recognize your authority and influence.",
	},
}

type featDef struct {
	Canonical   string
	Source      string
	ActionType  string
	Keywords    []string
	Description string
}

var standard5eFeats = []featDef{
	{
		Canonical:   "Eldritch Adept",
		Source:      "Feat (TCE)",
		ActionType:  "Passive",
		Keywords:    []string{"eldritch adept"},
		Description: "Studying occult lore, you learn one Eldritch Invocation option of your choice from the warlock class. Your spellcasting ability for the invocation is Intelligence, Wisdom, or Charisma (choose when you select this feat). If the invocation has a prerequisite of any kind, you can choose that invocation only if you're a warlock who meets the prerequisite.\n\nWhenever you gain a level, you can replace the invocation with another one from the warlock class.",
	},
	{
		Canonical:   "Fey Touched",
		Source:      "Feat (TCE)",
		ActionType:  "Bonus Action / Action",
		Keywords:    []string{"fey touched", "fey-touched", "faetouched", "fae touched"},
		Description: "Your exposure to the Feywild's magic has changed you, granting you the following benefits:\n\n• Increase your Intelligence, Wisdom, or Charisma score by 1, to a maximum of 20.\n\n• You learn the misty step spell and one 1st-level spell of your choice from the divination or enchantment school of magic. You can cast each of these spells without expending a spell slot. Once you cast either of these spells in this way, you can't cast that spell in this way again until you finish a long rest. You can also cast these spells using spell slots you have of the appropriate level.",
	},
	{
		Canonical:   "Shadow Touched",
		Source:      "Feat (TCE)",
		ActionType:  "Action",
		Keywords:    []string{"shadow touched", "shadow-touched"},
		Description: "Your exposure to the Shadowfell's magic has changed you, granting you the following benefits:\n\n• Increase your Intelligence, Wisdom, or Charisma score by 1, to a maximum of 20.\n\n• You learn the invisibility spell and one 1st-level spell of your choice from the illusion or necromancy school of magic. You can cast each of these spells without expending a spell slot. Once you cast either of these spells in this way, you can't cast that spell in this way again until you finish a long rest. You can also cast these spells using spell slots you have of the appropriate level.",
	},
	{
		Canonical:   "Heavy Armor Master",
		Source:      "Feat (PHB)",
		ActionType:  "Passive (DR 3)",
		Keywords:    []string{"heavy armor master"},
		Description: "You can use your armor to deflect strikes that would kill others. You gain the following benefits:\n\n• Increase your Strength score by 1, to a maximum of 20.\n\n• While you are wearing heavy armor, bludgeoning, piercing, and slashing damage that you take from nonmagical attacks is reduced by 3.",
	},
	{
		Canonical:   "Shield Master",
		Source:      "Feat (PHB)",
		ActionType:  "Bonus Action / Reaction / Passive",
		Keywords:    []string{"shield master"},
		Description: "You use shields not just for protection but also for offense. You gain the following benefits while you are wielding a shield:\n\n• If you take the Attack action on your turn, you can use a bonus action to try to shove a creature within 5 feet of you with your shield.\n\n• If you aren't incapacitated, you can add your shield's AC bonus to any Dexterity saving throw you make against a spell or other harmful effect that targets only you.\n\n• If you are subjected to an effect that allows you to make a Dexterity saving throw to take only half damage, you can use your reaction to take no damage if you succeed on the saving throw, interposing your shield between yourself and the source of the effect.",
	},
	{
		Canonical:   "Magic Initiate",
		Source:      "Feat (PHB)",
		ActionType:  "Action",
		Keywords:    []string{"magic initiate"},
		Description: "Choose a class: bard, cleric, druid, sorcerer, warlock, or wizard. You learn two cantrips of your choice from that class's spell list.\n\nIn addition, choose one 1st-level spell to learn from that same list. Using this feat, you can cast the spell once at its lowest level, and you must finish a long rest before you can cast it in this way again.",
	},
	{
		Canonical:   "Lucky",
		Source:      "Feat (PHB)",
		ActionType:  "Special (Trigger)",
		Keywords:    []string{"lucky"},
		Description: "You have 3 luck points. Whenever you make an attack roll, an ability check, or a saving throw, you can spend one luck point to roll an additional d20 and choose which d20 is used. You can also spend one luck point when an attack roll is made against you. You regain your expended luck points when you finish a long rest.",
	},
	{
		Canonical:   "Telekinetic",
		Source:      "Feat (TCE)",
		ActionType:  "Bonus Action",
		Keywords:    []string{"telekinetic"},
		Description: "You learn to move things with your mind: +1 INT/WIS/CHA, learn the mage hand cantrip (invisible, +30 ft range if already known), and as a bonus action shove one creature within 30 feet 5 feet toward or away from you (STR save vs 8 + PB + ability mod).",
	},
	{
		Canonical:   "Telepathic",
		Source:      "Feat (TCE)",
		ActionType:  "Action / Passive",
		Keywords:    []string{"telepathic"},
		Description: "You awaken the ability to mentally connect with others: +1 INT/WIS/CHA, speak telepathically within 60 feet, and cast detect thoughts 1/Long Rest without components.",
	},
	{
		Canonical:   "War Caster",
		Source:      "Feat (PHB)",
		ActionType:  "Reaction / Passive",
		Keywords:    []string{"war caster"},
		Description: "Advantage on Constitution saving throws to maintain concentration on a spell when taking damage; perform somatic components while holding weapons/shield; use reaction to cast a 1-action single-target spell in place of an opportunity attack.",
	},
	{
		Canonical:   "Sentinel",
		Source:      "Feat (PHB)",
		ActionType:  "Reaction / Passive",
		Keywords:    []string{"sentinel"},
		Description: "Creatures hit by your opportunity attacks have speed reduced to 0 for the turn; creatures provoke opportunity attacks even when taking Disengage; use reaction to make a melee weapon attack against a creature within 5 feet that attacks a target other than you.",
	},
	{
		Canonical:   "Great Weapon Master",
		Source:      "Feat (PHB)",
		ActionType:  "Bonus Action / On Attack",
		Keywords:    []string{"great weapon master"},
		Description: "On a critical hit or reducing a creature to 0 HP with a melee weapon, make one melee weapon attack as a bonus action. Before attacking with a proficient heavy weapon, you can take a -5 penalty to the attack roll for +10 to the attack's damage.",
	},
	{
		Canonical:   "Sharpshooter",
		Source:      "Feat (PHB)",
		ActionType:  "On Attack / Passive",
		Keywords:    []string{"sharpshooter"},
		Description: "Attacking at long range doesn't impose disadvantage; ranged weapon attacks ignore half and three-quarters cover; before attacking with a proficient ranged weapon, you can take a -5 penalty to the attack roll for +10 to the attack's damage.",
	},
	{
		Canonical:   "Polearm Master",
		Source:      "Feat (PHB)",
		ActionType:  "Bonus Action / Reaction",
		Keywords:    []string{"polearm master"},
		Description: "When attacking with a glaive, halberd, quarterstaff, or spear, use a bonus action to make a 1d4 bludgeoning melee attack with the opposite end. Other creatures provoke an opportunity attack from you when they enter the reach you have with those weapons.",
	},
	{
		Canonical:   "Crossbow Expert",
		Source:      "Feat (PHB)",
		ActionType:  "Bonus Action / Passive",
		Keywords:    []string{"crossbow expert"},
		Description: "Ignore loading on proficient crossbows; being within 5 feet of a hostile creature doesn't impose disadvantage on ranged attack rolls; when you use the Attack action and attack with a one-handed weapon, use a bonus action to attack with a hand crossbow.",
	},
	{
		Canonical:   "Observant",
		Source:      "Feat (PHB)",
		ActionType:  "Passive",
		Keywords:    []string{"observant"},
		Description: "+1 INT or WIS; read lips; +5 bonus to passive Wisdom (Perception) and passive Intelligence (Investigation) scores.",
	},
	{
		Canonical:   "Alert",
		Source:      "Feat (PHB)",
		ActionType:  "Passive",
		Keywords:    []string{"alert"},
		Description: "+5 bonus to initiative; can't be surprised while conscious; other creatures don't gain advantage on attack rolls against you as a result of being unseen by you.",
	},
	{
		Canonical:   "Mobile",
		Source:      "Feat (PHB)",
		ActionType:  "Passive",
		Keywords:    []string{"mobile"},
		Description: "Speed increases by 10 feet; Dash ignores difficult terrain; making a melee attack against a creature prevents it from making opportunity attacks against you for the rest of the turn.",
	},
	{
		Canonical:   "Tough",
		Source:      "Feat (PHB)",
		ActionType:  "Passive",
		Keywords:    []string{"tough"},
		Description: "Your hit point maximum increases by an amount equal to twice your level.",
	},
	{
		Canonical:   "Resilient",
		Source:      "Feat (PHB)",
		ActionType:  "Passive",
		Keywords:    []string{"resilient"},
		Description: "Increase the chosen ability score by 1 and gain proficiency in saving throws using the chosen ability.",
	},
}

// DetectRace identifies the character's canonical 5e race/subrace from c.Race and c.FeaturesTraits.
func (c *Character) DetectRace() string {
	rawRace := strings.ToLower(strings.TrimSpace(c.Race))
	rawFeat := strings.ToLower(c.FeaturesTraits)

	if rawRace != "" {
		for _, r := range standard5eRaces {
			if rawRace == strings.ToLower(r.Canonical) {
				return r.Canonical
			}
			for _, kw := range r.Keywords {
				if strings.Contains(rawRace, kw) {
					return r.Canonical
				}
			}
		}
	}
	for _, r := range standard5eRaces {
		for _, kw := range r.Keywords {
			if len(kw) >= 6 && strings.Contains(rawFeat, kw) {
				return r.Canonical
			}
		}
	}
	return strings.TrimSpace(c.Race)
}

// DetectBackground identifies the character's canonical 5e background from c.Background and c.FeaturesTraits.
func (c *Character) DetectBackground() string {
	rawBg := strings.ToLower(strings.TrimSpace(c.Background))
	rawFeat := strings.ToLower(c.FeaturesTraits)

	for _, bg := range standard5eBackgrounds {
		if rawBg == strings.ToLower(bg.Canonical) {
			return bg.Canonical
		}
		for _, kw := range bg.Keywords {
			if rawBg != "" && strings.Contains(rawBg, kw) {
				return bg.Canonical
			}
		}
	}
	for _, bg := range standard5eBackgrounds {
		for _, kw := range bg.Keywords {
			if len(kw) >= 6 && strings.Contains(rawFeat, kw) {
				return bg.Canonical
			}
		}
	}
	return strings.TrimSpace(c.Background)
}

// DetectFeats identifies 5e feats referenced across FeaturesTraits, ClassFeatures, and Spellcasting notes.
func (c *Character) DetectFeats() []string {
	var combined strings.Builder
	combined.WriteString(strings.ToLower(c.FeaturesTraits))
	combined.WriteString("\n")
	for _, cf := range c.ClassFeatures {
		if cf.Category == "feat" || cf.Category == "feature_spell" {
			combined.WriteString(strings.ToLower(cf.Name))
			combined.WriteString("\n")
		}
	}
	for _, cr := range c.ClassResources {
		combined.WriteString(strings.ToLower(cr.Name))
		combined.WriteString("\n")
	}
	for _, sl := range c.Spellcasting.Levels {
		for _, sp := range sl.Spells {
			combined.WriteString(strings.ToLower(sp))
			combined.WriteString("\n")
		}
	}
	haystack := combined.String()

	seen := make(map[string]bool)
	var detected []string
	for _, ft := range standard5eFeats {
		for _, kw := range ft.Keywords {
			if containsWholeWord(haystack, kw) {
				if !seen[ft.Canonical] {
					seen[ft.Canonical] = true
					detected = append(detected, ft.Canonical)
				}
				break
			}
		}
	}

	// Infer Magic Initiate on non-caster characters (like an Arcane Archer Fighter) who have multiple cantrips + 1st-level spells in FeaturesTraits
	clsName, _, _ := c.DetectClassAndSubclass()
	if !seen["Magic Initiate"] && clsName == "Fighter" && !c.IsSlotSpellcaster() {
		if strings.Contains(haystack, "sword burst") && strings.Contains(haystack, "message") && strings.Contains(haystack, "grease") {
			seen["Magic Initiate"] = true
			detected = append(detected, "Magic Initiate")
		}
	}

	return detected
}

// ComputeRaceBackgroundAndFeatProgression populates d.DetectedRace, d.DetectedBackground, d.DetectedFeats,
// and appends rules-aware metrics and recommended resource trackers for racial traits and feats.
func (c *Character) ComputeRaceBackgroundAndFeatProgression(d *DerivedStats) {
	raceName := c.DetectRace()
	bgName := c.DetectBackground()
	feats := c.DetectFeats()

	d.DetectedRace = raceName
	d.DetectedBackground = bgName
	d.DetectedFeats = feats

	pb := c.EffectiveProficiencyBonus()
	intMod := c.AbilityMod("intelligence")
	chaMod := c.AbilityMod("charisma")

	// 1. Racial traits & resources (e.g. Eladrin Fey Step)
	if raceName == "Elf (Eladrin)" {
		feyStepDC := 8 + pb + chaMod
		if intMod > chaMod {
			feyStepDC = 8 + pb + intMod
		}
		d.ClassMetrics = append(d.ClassMetrics,
			ClassMetric{Key: "fey_step", Label: "Fey Step", Value: "30 ft Teleport", Detail: "1 / Short Rest (Bonus Action)"},
		)
		d.RecommendedResources = append(d.RecommendedResources, ClassResource{
			Name:     "Fey Step",
			Current:  "1",
			Max:      "1",
			Recharge: "Short Rest",
			SaveDC:   strconv.Itoa(feyStepDC),
			Notes:    "Bonus Action: teleport up to 30 ft to an unoccupied space you can see (Eladrin)",
		})
	}

	// 2. Feats & feat-granted resources / metrics
	for _, ftName := range feats {
		switch ftName {
		case "Heavy Armor Master":
			d.ClassMetrics = append(d.ClassMetrics,
				ClassMetric{Key: "heavy_armor_master", Label: "Heavy Armor DR", Value: "-3 B/P/S dmg", Detail: "Nonmagical attacks in heavy armor"},
			)
		case "Shield Master":
			d.ClassMetrics = append(d.ClassMetrics,
				ClassMetric{Key: "shield_master", Label: "Shield Master", Value: "Shove & Evasion", Detail: "Bonus shove · +Shield DEX save · 0 dmg reaction"},
			)
		case "Eldritch Adept":
			invChoice := c.detectEldritchAdeptInvocation()
			val := "1 Invocation"
			if invChoice != "" {
				val = invChoice
			}
			d.ClassMetrics = append(d.ClassMetrics,
				ClassMetric{Key: "eldritch_adept", Label: "Eldritch Adept", Value: val, Detail: "Feat (TCE)"},
			)
		case "Fey Touched":
			ftSpell := c.detectFeyTouchedSpell()
			d.ClassMetrics = append(d.ClassMetrics,
				ClassMetric{Key: "fey_touched", Label: "Fey Touched", Value: "Misty Step + " + ftSpell, Detail: "1/Long Rest each (free) + slots"},
			)
			d.RecommendedResources = append(d.RecommendedResources,
				ClassResource{
					Name:     "Fey Touched: Misty Step",
					Current:  "1",
					Max:      "1",
					Recharge: "Long Rest",
					Notes:    "Bonus Action: 1 free cast per Long Rest without expending a spell slot",
				},
				ClassResource{
					Name:     "Fey Touched: " + ftSpell,
					Current:  "1",
					Max:      "1",
					Recharge: "Long Rest",
					Notes:    "1 free cast per Long Rest without expending a spell slot",
				},
			)
		case "Shadow Touched":
			d.RecommendedResources = append(d.RecommendedResources,
				ClassResource{
					Name:     "Shadow Touched: Invisibility",
					Current:  "1",
					Max:      "1",
					Recharge: "Long Rest",
					Notes:    "Action: 1 free cast per Long Rest without expending a spell slot",
				},
			)
		case "Magic Initiate":
			miSpell := "1st-Level Spell"
			if strings.Contains(strings.ToLower(c.FeaturesTraits), "grease") {
				miSpell = "Grease"
			}
			d.RecommendedResources = append(d.RecommendedResources, ClassResource{
				Name:     "Magic Initiate: " + miSpell,
				Current:  "1",
				Max:      "1",
				Recharge: "Long Rest",
				Notes:    "1 free cast at 1st level per Long Rest",
			})
		case "Lucky":
			d.RecommendedResources = append(d.RecommendedResources, ClassResource{
				Name:     "Luck Points",
				Current:  "3",
				Max:      "3",
				Recharge: "Long Rest",
				Notes:    "Spend 1 point to roll an additional d20 on attack, check, save, or enemy attack",
			})
		}
	}
}

var reEldritchAdeptParen = regexp.MustCompile(`(?i)eldritch\s+adept\s*\(\s*([^)]+?)\s*\)`)

func (c *Character) detectEldritchAdeptInvocation() string {
	if m := reEldritchAdeptParen.FindStringSubmatch(c.FeaturesTraits); len(m) >= 2 {
		return strings.TrimSpace(m[1])
	}
	for _, cf := range c.ClassFeatures {
		if m := reEldritchAdeptParen.FindStringSubmatch(cf.Name); len(m) >= 2 {
			return strings.TrimSpace(m[1])
		}
	}
	return ""
}

func (c *Character) detectFeyTouchedSpell() string {
	for _, sl := range c.Spellcasting.Levels {
		for _, sp := range sl.Spells {
			low := strings.ToLower(strings.TrimSpace(sp))
			if strings.Contains(low, "misty step") || strings.Contains(low, "faetouched") || strings.Contains(low, "fey touched") {
				continue
			}
			if strings.HasSuffix(low, "&") {
				clean := strings.TrimSpace(strings.TrimSuffix(sp, "&"))
				if clean != "" {
					return clean
				}
			}
			if strings.HasSuffix(low, "slot: 1") {
				clean := strings.TrimSpace(strings.TrimSuffix(low, "slot: 1"))
				if clean != "" && clean != "misty step" {
					return titleCaseWords(clean)
				}
			}
		}
	}
	return "Hex"
}

func titleCaseWords(s string) string {
	words := strings.Fields(s)
	for i, w := range words {
		if len(w) > 0 {
			words[i] = strings.ToUpper(w[:1]) + strings.ToLower(w[1:])
		}
	}
	return strings.Join(words, " ")
}

var (
	reFeyTouchedSlotNote = regexp.MustCompile(`(?i)^([a-z\s]+?)\s+slot\s*:\s*(\d+)$`)
	reFeyTouchedLegend   = regexp.MustCompile(`(?i)^&\s*(?:fae\s*touched|fey\s*touched)$`)
	reLootLineInSpells   = regexp.MustCompile(`(?i)(?:\d+\s*(?:gold|gp|sp|ep|pp|platinum|silver|pieces|lbs)|broken blade|gemstones|stuffbs|cart|mule)`)
)

// NormalizeCharacterFeaturesAndResources performs rules-aware normalization for all character classes,
// races, backgrounds, feats, invocations, pact boons, and misplaced Myth-Weavers spell/loot entries.
func (c *Character) NormalizeCharacterFeaturesAndResources() {
	clsName, subName, _ := c.DetectClassAndSubclass()
	if c.Subclass == "" && subName != "" {
		c.Subclass = subName
	}
	raceName := c.DetectRace()
	bgName := c.DetectBackground()
	feats := c.DetectFeats()

	// 1. Handle Monk non-caster spell normalization
	if clsName == "Monk" && !c.IsSlotSpellcaster() {
		c.normalizeMonkSpellsAndResources(subName)
	}

	// 2. Handle Fighter (Arcane Archer / non-caster) pseudo-spells & misplaced loot in spell levels
	if clsName == "Fighter" && !c.IsSlotSpellcaster() {
		c.normalizeNonCasterFighterSpellsAndLoot(subName, raceName)
	}

	// 3. Handle Fey Touched pseudo-cantrip tracking notes (e.g. Dima's "misty step slot: 1", "hex slot: 1", "& faetouched")
	c.normalizeFeyTouchedSpellNotes(feats)

	// 4. Extract structured `# Feature` and plain-text features/invocations/feats/racial traits
	c.extractMarkdownFeaturesFromText(clsName, subName)
	c.normalizeDetectedRacialBackgroundAndFeats(clsName, subName, raceName, bgName, feats)
	c.annotateExistingTceOptionalFeatures()

	// 5. Ensure recommended resources exist for detected class, subclass, race, and feats
	d := c.ComputeDerived()
	for _, rec := range d.RecommendedResources {
		c.ensureRecommendedResource(rec)
	}

	// Re-sync expanded sections
	if c.ExpandedSections == nil {
		c.ExpandedSections = make(map[string]bool)
	}
	for k, used := range c.OptionalSectionUsage() {
		c.ExpandedSections[k] = used
	}
}

func (c *Character) ensureRecommendedResource(rec ClassResource) {
	target := strings.ToLower(strings.TrimSpace(rec.Name))
	for i := range c.ClassResources {
		existing := strings.ToLower(strings.TrimSpace(c.ClassResources[i].Name))
		if existing == target || (strings.Contains(existing, "ki") && strings.Contains(target, "ki")) {
			if c.ClassResources[i].Max == "" {
				c.ClassResources[i].Max = rec.Max
			}
			if c.ClassResources[i].Current == "" {
				c.ClassResources[i].Current = rec.Current
			}
			if c.ClassResources[i].Recharge == "" {
				c.ClassResources[i].Recharge = rec.Recharge
			}
			if c.ClassResources[i].Die == "" && rec.Die != "" {
				c.ClassResources[i].Die = rec.Die
			}
			if c.ClassResources[i].SaveDC == "" && rec.SaveDC != "" {
				c.ClassResources[i].SaveDC = rec.SaveDC
			}
			return
		}
	}
	c.ClassResources = append(c.ClassResources, rec)
}

func (c *Character) annotateExistingTceOptionalFeatures() {
	for i := range c.ClassFeatures {
		f := &c.ClassFeatures[i]
		srcLow := strings.ToLower(f.Source)
		if (f.Category == "optional" && strings.Contains(srcLow, "(tce)") && !strings.HasPrefix(srcLow, "eldritch invocations")) ||
			strings.HasSuffix(srcLow, "(tce)") && (strings.Contains(strings.ToLower(f.Name), "versatility") ||
				strings.Contains(strings.ToLower(f.Name), "harness divine power") ||
				strings.Contains(strings.ToLower(f.Name), "dedicated weapon") ||
				strings.Contains(strings.ToLower(f.Name), "ki-fueled attack") ||
				strings.Contains(strings.ToLower(f.Name), "quickened healing") ||
				strings.Contains(strings.ToLower(f.Name), "focused aim") ||
				strings.Contains(strings.ToLower(f.Name), "deft explorer") ||
				strings.Contains(strings.ToLower(f.Name), "favored foe") ||
				strings.Contains(strings.ToLower(f.Name), "steady aim") ||
				strings.Contains(strings.ToLower(f.Name), "cantrip formulas")) {
			f.IsTceOptional = true
		}
	}
}

func (c *Character) normalizeFeyTouchedSpellNotes(feats []string) {
	hasFeyTouched := false
	for _, f := range feats {
		if f == "Fey Touched" {
			hasFeyTouched = true
			break
		}
	}
	if !hasFeyTouched || len(c.Spellcasting.Levels) == 0 {
		return
	}

	ftSpell := c.detectFeyTouchedSpell()

	// Clean pseudo-cantrip entries ("misty step slot: 1", "hex slot: 1", "& faetouched") from Level 0 cantrips
	lvl0 := &c.Spellcasting.Levels[0]
	var cleanCantrips []string
	for _, sp := range lvl0.Spells {
		trimmed := strings.TrimSpace(sp)
		if trimmed == "" {
			continue
		}
		if m := reFeyTouchedSlotNote.FindStringSubmatch(trimmed); len(m) >= 3 {
			spName := strings.ToLower(strings.TrimSpace(m[1]))
			remUses := strings.TrimSpace(m[2])
			if spName == "misty step" {
				c.ensureRecommendedResource(ClassResource{
					Name:     "Fey Touched: Misty Step",
					Current:  remUses,
					Max:      "1",
					Recharge: "Long Rest",
					Notes:    "Bonus Action: 1 free cast per Long Rest without expending a spell slot",
				})
				continue
			}
			if spName == strings.ToLower(ftSpell) {
				c.ensureRecommendedResource(ClassResource{
					Name:     "Fey Touched: " + ftSpell,
					Current:  remUses,
					Max:      "1",
					Recharge: "Long Rest",
					Notes:    "1 free cast per Long Rest without expending a spell slot",
				})
				continue
			}
		}
		if reFeyTouchedLegend.MatchString(trimmed) {
			continue
		}
		cleanCantrips = append(cleanCantrips, trimmed)
	}
	lvl0.Spells = cleanCantrips

	// Add Fey Touched feature spells to ClassFeatures
	c.upsertClassFeature(ClassFeature{
		Name:         "Fey Touched: Misty Step",
		Source:       "Feat: Fey Touched (TCE)",
		Level:        1,
		Category:     "feature_spell",
		ActionType:   "Bonus Action",
		ResourceName: "Fey Touched: Misty Step",
		ResourceCost: "1 Free/Long Rest (or Slot)",
		CostAmount:   1,
		CostMax:      1,
		Range:        "Self",
		Duration:     "Instantaneous",
		Description:  "2nd-level conjuration\nCasting Time: Bonus Action\nRange: Self\nComponents: V\nDuration: Instantaneous\n\nBriefly surrounded by silvery mist, you teleport up to 30 feet to an unoccupied space that you can see.\n\nGranted by Fey Touched: You can cast this spell once without expending a spell slot (regained on a Long Rest), or using spell slots you have of 2nd level or higher.",
		Collapsed:    true,
	})
	if strings.EqualFold(ftSpell, "Hex") {
		c.upsertClassFeature(ClassFeature{
			Name:         "Fey Touched: Hex",
			Source:       "Feat: Fey Touched (TCE)",
			Level:        1,
			Category:     "feature_spell",
			ActionType:   "Bonus Action",
			ResourceName: "Fey Touched: Hex",
			ResourceCost: "1 Free/Long Rest (or Slot)",
			CostAmount:   1,
			CostMax:      1,
			Range:        "90 feet",
			Duration:     "Conc, up to 1 hour",
			Description:  "1st-level enchantment\nCasting Time: Bonus Action\nRange: 90 feet\nComponents: V, S, M (the petrified eye of a newt)\nDuration: Conc, up to 1 hour\n\nYou place a curse on a creature that you can see within range. Until the spell ends, you deal an extra 1d6 necrotic damage to the target whenever you hit it with an attack. Also, choose one ability when you cast the spell. The target has disadvantage on ability checks made with the chosen ability.\n\nIf the target drops to 0 hit points before this spell ends, you can use a bonus action on a subsequent turn of yours to curse a new creature.\n\nGranted by Fey Touched: You can cast this spell once without expending a spell slot (regained on a Long Rest), or using spell slots you have.",
			Collapsed:    true,
		})
	}
}

func (c *Character) normalizeNonCasterFighterSpellsAndLoot(subName, raceName string) {
	if !c.Spellcasting.IsUsed() {
		return
	}

	var migratedLoot []string
	for lvlIdx := range c.Spellcasting.Levels {
		sl := &c.Spellcasting.Levels[lvlIdx]
		var remaining []string
		for _, rawSp := range sl.Spells {
			sp := strings.TrimSpace(rawSp)
			if sp == "" {
				continue
			}
			low := strings.ToLower(sp)
			if strings.Contains(low, "prestidigitation") {
				for i := len(c.ClassFeatures) - 1; i >= 0; i-- {
					if strings.EqualFold(c.ClassFeatures[i].Name, "Druidcraft") {
						c.ClassFeatures = append(c.ClassFeatures[:i], c.ClassFeatures[i+1:]...)
					}
				}
				c.upsertClassFeature(ClassFeature{
					Name:         "Arcane Archer Lore: Prestidigitation",
					Source:       "Arcane Archer 3 (XGE)",
					Level:        3,
					Category:     "feature_spell",
					ActionType:   "Action",
					ResourceCost: "Cantrip",
					Range:        "10 feet",
					Duration:     "Up to 1 hour",
					Description:  "Transmutation cantrip\nCasting Time: Action\nRange: 10 feet\nComponents: V, S\nDuration: Up to 1 hour\n\nThis spell is a minor magical trick that novice spellcasters use for practice. You create a harmless sensory effect, light/snuff a small flame, clean/soil up to 1 cubic foot, chill/warm/flavor up to 1 cubic foot for 1 hour, make a small mark/symbol for 1 hour, or create a tiny trinket/illusory image until the end of your next turn.",
					Collapsed:    true,
				})
				continue
			}
			if strings.Contains(low, "misty step") {
				c.upsertClassFeature(ClassFeature{
					Name:         "Fey Step (Eladrin)",
					Source:       "Elf (Eladrin)",
					Level:        1,
					Category:     "racial",
					ActionType:   "Bonus Action",
					ResourceName: "Fey Step",
					ResourceCost: "1 Use",
					CostAmount:   1,
					CostMax:      1,
					Range:        "Self (30 feet)",
					Duration:     "Instantaneous",
					Description:  "As a bonus action, you can magically teleport up to 30 feet to an unoccupied space you can see (cast Misty Step). Once you use this trait, you can't do so again until you finish a short or long rest.",
					Collapsed:    true,
				})
				continue
			}
			if strings.HasPrefix(low, "sheild") || strings.HasPrefix(low, "shield") {
				continue
			}
			if reLootLineInSpells.MatchString(low) {
				migratedLoot = append(migratedLoot, sp)
				continue
			}
			remaining = append(remaining, sp)
		}
		sl.Spells = remaining
		if len(sl.Spells) == 0 {
			sl.SlotsTotal = ""
			sl.SlotsRemaining = ""
			sl.PreparedCount = ""
		}
	}

	if len(migratedLoot) > 0 {
		block := "==Party Cart & Treasure==\n" + strings.Join(migratedLoot, "\n")
		if strings.TrimSpace(c.CompanionInventory) == "" {
			c.CompanionInventory = block
		} else if !strings.Contains(c.CompanionInventory, migratedLoot[0]) {
			c.CompanionInventory = strings.TrimSpace(c.CompanionInventory) + "\n\n" + block
		}
	}

	anySpellsLeft := false
	for _, sl := range c.Spellcasting.Levels {
		if sl.IsUsed() {
			anySpellsLeft = true
			break
		}
	}
	if !anySpellsLeft {
		c.Spellcasting.IsCaster = false
		c.Spellcasting.CastingAbility = ""
		c.Spellcasting.SpellSaveDC = ""
		c.Spellcasting.SpellAttackBonus = ""
	}
}

func (c *Character) normalizeDetectedRacialBackgroundAndFeats(clsName, subName, raceName, bgName string, feats []string) {
	pb := c.EffectiveProficiencyBonus()
	chaMod := c.AbilityMod("charisma")
	spellDC := 8 + pb + chaMod

	// 1. Add missing canonical feats
	// 1. Add missing canonical feats (and attach their choice pools + recorded choices)
	lowTraits := strings.ToLower(c.FeaturesTraits)
	for _, ftName := range feats {
		for _, def := range standard5eFeats {
			if def.Canonical != ftName {
				continue
			}
			featCard := ClassFeature{
				Name:        def.Canonical,
				Source:      def.Source,
				Level:       1,
				Category:    "feat",
				ActionType:  def.ActionType,
				Description: def.Description,
				Collapsed:   true,
			}
			switch ftName {
			case "Eldritch Adept":
				featCard.ChoicePool = "EI"
				featCard.ChoiceCount = 1
				if inv := c.detectEldritchAdeptInvocation(); inv != "" {
					featCard.Name = fmt.Sprintf("Eldritch Adept (%s)", inv)
					featCard.SelectedChoices = []string{inv}
					if strings.EqualFold(inv, "Devil's Sight") {
						featCard.Description = "Studying occult lore, you learn one Eldritch Invocation option of your choice from the warlock class:\n\n• Devil's Sight (PHB): You can see normally in darkness, both magical and nonmagical, to a distance of 120 feet.\n\nWhenever you gain a level, you can replace the invocation with another one from the warlock class."
						c.upsertClassFeature(ClassFeature{
							Name:        "Invocation: Devil's Sight",
							Source:      "Eldritch Invocations (PHB) · via Eldritch Adept",
							Level:       1,
							Category:    "optional",
							ActionType:  "Passive",
							Description: "You can see normally in darkness, both magical and nonmagical, to a distance of 120 feet.",
							Collapsed:   true,
						})
					}
					for i := range c.ClassFeatures {
						if strings.EqualFold(c.ClassFeatures[i].Name, featCard.Name) || strings.EqualFold(c.ClassFeatures[i].Name, "Eldritch Adept") {
							c.ClassFeatures[i].Name = featCard.Name
							c.ClassFeatures[i].Description = featCard.Description
							c.ClassFeatures[i].Source = featCard.Source
							c.ClassFeatures[i].ChoicePool = "EI"
							c.ClassFeatures[i].ChoiceCount = 1
							c.ClassFeatures[i].SelectedChoices = []string{inv}
						}
					}
				}
			case "Fey Touched":
				featCard.ChoicePool = "SPELL:FEY_TOUCHED"
				featCard.ChoiceCount = 1
				if ftSpell := c.detectFeyTouchedSpell(); ftSpell != "" {
					featCard.SelectedChoices = []string{ftSpell}
				}
			case "Shadow Touched":
				featCard.ChoicePool = "SPELL:SHADOW_TOUCHED"
				featCard.ChoiceCount = 1
			case "Magic Initiate":
				featCard.ChoicePool = "SPELL:MAGIC_INITIATE"
				featCard.ChoiceCount = 3
				var miSelected []string
				if strings.Contains(lowTraits, "sword burst") {
					miSelected = append(miSelected, "Sword Burst")
				}
				if strings.Contains(lowTraits, "message") {
					miSelected = append(miSelected, "Message")
				}
				if strings.Contains(lowTraits, "grease") {
					miSelected = append(miSelected, "Grease")
				}
				for _, cf := range c.ClassFeatures {
					if strings.HasPrefix(cf.Name, "Magic Initiate: ") {
						spNm := strings.TrimSpace(strings.TrimPrefix(cf.Name, "Magic Initiate: "))
						miSelected = mergeUniqueChoices(miSelected, []string{spNm})
					}
				}
				featCard.SelectedChoices = miSelected
			case "Fighting Initiate":
				featCard.ChoicePool = "FS:F"
				featCard.ChoiceCount = 1
			case "Martial Adept":
				featCard.ChoicePool = "MV:B"
				featCard.ChoiceCount = 2
			case "Metamagic Adept":
				featCard.ChoicePool = "MM"
				featCard.ChoiceCount = 2
			}
			c.upsertClassFeature(featCard)
		}
	}

	// 2. Add missing canonical racial traits (including Human (Variant) Feat choice)
	if raceName == "Human (Variant)" {
		var variantFeatChoices []string
		if len(feats) > 0 {
			variantFeatChoices = []string{feats[0]}
		}
		for i := range c.ClassFeatures {
			if c.ClassFeatures[i].Category == "racial" && strings.EqualFold(c.ClassFeatures[i].Name, "Feat") {
				c.ClassFeatures[i].Name = "Variant Human: Feat"
			}
		}
		c.upsertClassFeature(ClassFeature{
			Name:            "Variant Human: Feat",
			Source:          "Human (Variant, PHB)",
			Level:           1,
			Category:        "racial",
			ActionType:      "Passive",
			ChoicePool:      "FEAT",
			ChoiceCount:     1,
			SelectedChoices: variantFeatChoices,
			Description:     "You gain one feat of your choice.",
			Collapsed:       true,
		})
	}
	if raceName == "Elf (Eladrin)" {
		c.upsertClassFeature(ClassFeature{
			Name:         "Fey Step (Eladrin)",
			Source:       "Elf (Eladrin)",
			Level:        1,
			Category:     "racial",
			ActionType:   "Bonus Action",
			ResourceName: "Fey Step",
			ResourceCost: "1 Use",
			CostAmount:   1,
			CostMax:      1,
			Range:        "Self (30 feet)",
			Duration:     "Instantaneous",
			Description:  "As a bonus action, you can magically teleport up to 30 feet to an unoccupied space you can see (cast Misty Step). Once you use this trait, you can't do so again until you finish a short or long rest.",
			Collapsed:    true,
		})
		c.upsertClassFeature(ClassFeature{
			Name:        "Darkvision (60 ft)",
			Source:      "Elf (PHB)",
			Level:       1,
			Category:    "racial",
			ActionType:  "Passive",
			Description: "Accustomed to twilit forests and the night sky, you have superior vision in dark and dim conditions. You can see in dim light within 60 feet of you as if it were bright light, and in darkness as if it were dim light. You can't discern color in darkness, only shades of gray.",
			Collapsed:   true,
		})
		c.upsertClassFeature(ClassFeature{
			Name:        "Fey Ancestry",
			Source:      "Elf (PHB)",
			Level:       1,
			Category:    "racial",
			ActionType:  "Passive",
			Description: "You have advantage on saving throws against being charmed, and magic can't put you to sleep.",
			Collapsed:   true,
		})
		c.upsertClassFeature(ClassFeature{
			Name:        "Trance",
			Source:      "Elf (PHB)",
			Level:       1,
			Category:    "racial",
			ActionType:  "Passive",
			Description: "Elves don't need to sleep. Instead, they meditate deeply, remaining semiconscious, for 4 hours a day. After resting in this way, you gain the same benefit that a human does from 8 hours of sleep.",
			Collapsed:   true,
		})
	}

	// 3. Add missing canonical background feature
	for _, bg := range standard5eBackgrounds {
		if bg.Canonical == bgName {
			c.upsertClassFeature(ClassFeature{
				Name:        bg.FeatureName,
				Source:      bg.Source,
				Level:       1,
				Category:    "background",
				ActionType:  "Passive",
				Description: bg.Description,
				Collapsed:   true,
			})
			break
		}
	}

	// 4. Add Warlock Pact Boon, Patron features, and Invocations referenced in FeaturesTraits
	if clsName == "Warlock" {
		if subName == "The Archfey" {
			c.upsertClassFeature(ClassFeature{
				Name:         "Fey Presence",
				Source:       "The Archfey 1",
				Level:        1,
				Category:     "subclass",
				ActionType:   "Action",
				ResourceName: "Fey Presence",
				ResourceCost: "1 Use",
				CostAmount:   1,
				CostMax:      1,
				Range:        "Self (10-foot cube)",
				Duration:     "Until end of your next turn",
				Description:  fmt.Sprintf("Starting at 1st level, your patron bestows upon you the ability to project the beguiling and fearsome presence of the fey. As an action, you can cause each creature in a 10-foot cube originating from you to make a Wisdom saving throw against your warlock spell save DC (%d). The creatures that fail their saving throws are all charmed or frightened by you (your choice) until the end of your next turn.\n\nOnce you use this feature, you can't use it again until you finish a short or long rest.", spellDC),
				Collapsed:    true,
			})
		}
		if strings.Contains(lowTraits, "pact of the tome") {
			c.upsertClassFeature(ClassFeature{
				Name:        "Pact Boon: Pact of the Tome",
				Source:      "Warlock 3",
				Level:       3,
				Category:    "class",
				ActionType:  "Passive",
				Description: "Your patron gives you a grimoire called a Book of Shadows. When you gain this feature, choose three cantrips from any class's spell list (Produce Flame, Primal Savagery, Gust). While the book is on your person, you can cast those cantrips at will. They don't count against your number of cantrips known. Any cantrip you cast with this feature is considered a warlock cantrip for you.",
				Collapsed:   true,
			})
			c.upsertClassFeature(ClassFeature{
				Name:            "Pact Boon",
				Source:          "Warlock 3",
				Level:           3,
				Category:        "class",
				ActionType:      "Passive",
				ChoicePool:      "PB",
				ChoiceCount:     1,
				SelectedChoices: []string{"Pact of the Tome"},
				Description:     "At 3rd level, your otherworldly patron bestows a gift upon you for your loyal service. You gain one of the following features of your choice: Pact of the Chain, Pact of the Blade, Pact of the Tome, or Pact of the Talisman.",
				Collapsed:       true,
			})
		}
		var selectedInvs []string
		if strings.Contains(lowTraits, "book of ancient secrets") {
			selectedInvs = append(selectedInvs, "Book of Ancient Secrets")
			c.upsertClassFeature(ClassFeature{
				Name:        "Invocation: Book of Ancient Secrets",
				Source:      "Eldritch Invocations (PHB)",
				Level:       3,
				Category:    "optional",
				ActionType:  "Ritual",
				Description: "Prerequisite: Pact of the Tome.\nYou can now inscribe magical rituals in your Book of Shadows. Choose two 1st-level spells that have the ritual tag from any class's spell list. With your Book of Shadows in hand, you can cast the chosen spells as rituals. On your adventures, you can add other ritual spells to your Book of Shadows if the spell's level is equal to or less than half your warlock level (rounded up), taking 2 hours and 50 gp per level of the spell.",
				Collapsed:   true,
			})
		}
		if strings.Contains(lowTraits, "aspect of the moon") {
			selectedInvs = append(selectedInvs, "Aspect of the Moon")
			c.upsertClassFeature(ClassFeature{
				Name:        "Invocation: Aspect of the Moon",
				Source:      "Eldritch Invocations (XGE)",
				Level:       3,
				Category:    "optional",
				ActionType:  "Passive",
				Description: "Prerequisite: Pact of the Tome.\nYou no longer need to sleep and can't be forced to sleep by any means. To gain the benefits of a long rest, you can spend all 8 hours doing light activity, such as reading your Book of Shadows and keeping watch.",
				Collapsed:   true,
			})
		}
		if strings.Contains(lowTraits, "far scribe") {
			selectedInvs = append(selectedInvs, "Far Scribe")
			c.upsertClassFeature(ClassFeature{
				Name:         "Invocation: Far Scribe",
				Source:       "Eldritch Invocations (TCE)",
				Level:        5,
				Category:     "optional",
				ActionType:   "Action",
				ResourceCost: "At-Will (Sending)",
				Range:        "Unlimited",
				Duration:     "1 round",
				Description:  fmt.Sprintf("Prerequisite: 5th level, Pact of the Tome.\nA new page appears in your Book of Shadows. With your permission, a creature can use its action to write its name on that page, which can contain a number of names equal to your proficiency bonus (%d).\n\nYou can cast the sending spell, targeting a creature whose name is on the page, without using a spell slot and without using material components. To do so, you must write the message on the page. The target hears the message in their mind, and if the target replies, their message appears on the page, rather than in your mind. The writing disappears after 1 minute.", pb),
				Collapsed:    true,
			})
		}
		if len(selectedInvs) > 0 {
			invCount := 2
			if c.Level >= 5 {
				invCount = 3
			}
			c.upsertClassFeature(ClassFeature{
				Name:            "Eldritch Invocations",
				Source:          "Warlock 2",
				Level:           2,
				Category:        "class",
				ActionType:      "Passive",
				ChoicePool:      "EI",
				ChoiceCount:     invCount,
				SelectedChoices: selectedInvs,
				Description:     "In your study of occult lore, you have unearthed eldritch invocations, fragments of forbidden knowledge that imbue you with an abiding magical ability.\n\nAt 2nd level, you gain two eldritch invocations of your choice. When you gain certain warlock levels, you gain additional invocations of your choice, as shown in the Invocations Known column of the Warlock table.",
				Collapsed:       true,
			})
		}
	}

	// 5. Add Fighter Fighting Style, Arcane Shot options, and inline feature spells referenced in FeaturesTraits
	if clsName == "Fighter" {
		if strings.Contains(lowTraits, "archery") {
			c.upsertClassFeature(ClassFeature{
				Name:        "Fighting Style: Archery",
				Source:      "Fighter 1 (PHB)",
				Level:       1,
				Category:    "optional",
				ActionType:  "Passive",
				Description: "You gain a +2 bonus to attack rolls you make with ranged weapons.",
				Collapsed:   true,
			})
			c.upsertClassFeature(ClassFeature{
				Name:            "Fighting Style",
				Source:          "Fighter 1",
				Level:           1,
				Category:        "class",
				ActionType:      "Passive",
				ChoicePool:      "FS:F",
				ChoiceCount:     1,
				SelectedChoices: []string{"Archery"},
				Description:     "You adopt a particular style of fighting as your specialty. Choose one of the following options. You can't take the same Fighting Style option more than once, even if you get to choose again.",
				Collapsed:       true,
			})
		}
		var selectedShots []string
		if strings.Contains(lowTraits, "shadow arrow") {
			selectedShots = append(selectedShots, "Shadow Arrow")
			c.upsertClassFeature(ClassFeature{
				Name:         "Arcane Shot: Shadow Arrow",
				Source:       "Arcane Archer 3 (XGE)",
				Level:        3,
				Category:     "optional",
				ActionType:   "On Hit / Trigger",
				ResourceName: "Arcane Shot",
				ResourceCost: "1 Shot",
				CostAmount:   1,
				CostMax:      1,
				Description:  "You weave illusion magic into your arrow, causing it to occlude your foe's vision with shadows. The creature hit by the arrow takes an extra 2d6 psychic damage, and it must succeed on a Wisdom saving throw against your Arcane Shot save DC or be unable to see anything farther than 5 feet away until the start of your next turn.\n\nThe psychic damage increases to 4d6 when you reach 18th level in this class.",
				Collapsed:    true,
			})
		}
		if strings.Contains(lowTraits, "grasping arrow") {
			selectedShots = append(selectedShots, "Grasping Arrow")
			c.upsertClassFeature(ClassFeature{
				Name:         "Arcane Shot: Grasping Arrow",
				Source:       "Arcane Archer 3 (XGE)",
				Level:        3,
				Category:     "optional",
				ActionType:   "On Hit / Trigger",
				ResourceName: "Arcane Shot",
				ResourceCost: "1 Shot",
				CostAmount:   1,
				CostMax:      1,
				Description:  "When this arrow strikes its target, conjuration magic creates grasping, poisonous brambles, which wrap around the target. The creature hit by the arrow takes an extra 2d6 poison damage, its speed is reduced by 10 feet, and it takes 2d6 slashing damage the first time on each turn it moves 1 foot or more without teleporting. The target or any creature that can reach it can use its action to remove the brambles with a successful Strength (Athletics) check against your Arcane Shot save DC. Otherwise, the brambles last for 1 minute or until you use this option again.",
				Collapsed:    true,
			})
		}
		if len(selectedShots) > 0 {
			c.upsertClassFeature(ClassFeature{
				Name:            "Arcane Shot",
				Source:          "Arcane Archer 3 (XGE)",
				Level:           3,
				Category:        "subclass",
				ActionType:      "Passive",
				ChoicePool:      "AS",
				ChoiceCount:     2,
				SelectedChoices: selectedShots,
				Collapsed:       true,
			})
			c.upsertClassFeature(ClassFeature{
				Name:            "Arcane Shot Options",
				Source:          "Arcane Archer 3 (XGE)",
				Level:           3,
				Category:        "subclass",
				ActionType:      "Passive",
				ChoicePool:      "AS",
				ChoiceCount:     2,
				SelectedChoices: selectedShots,
				Collapsed:       true,
			})
		}
		if subName == "Arcane Archer" && (strings.Contains(lowTraits, "prestidigitation") || strings.Contains(lowTraits, "predesttidiation")) {
			for i := len(c.ClassFeatures) - 1; i >= 0; i-- {
				if strings.EqualFold(c.ClassFeatures[i].Name, "Druidcraft") || strings.EqualFold(c.ClassFeatures[i].Name, "Arcane Archer Lore: Druidcraft") {
					c.ClassFeatures = append(c.ClassFeatures[:i], c.ClassFeatures[i+1:]...)
				}
			}
			c.upsertClassFeature(ClassFeature{
				Name:         "Arcane Archer Lore: Prestidigitation",
				Source:       "Arcane Archer 3 (XGE)",
				Level:        3,
				Category:     "feature_spell",
				ActionType:   "Action",
				ResourceCost: "Cantrip",
				Range:        "10 feet",
				Duration:     "Up to 1 hour",
				Description:  "Transmutation cantrip\nCasting Time: Action\nRange: 10 feet\nComponents: V, S\nDuration: Up to 1 hour\n\nThis spell is a minor magical trick that novice spellcasters use for practice. You create a harmless sensory effect, light/snuff a small flame, clean/soil up to 1 cubic foot, chill/warm/flavor up to 1 cubic foot for 1 hour, make a small mark/symbol for 1 hour, or create a tiny trinket/illusory image until the end of your next turn.",
				Collapsed:    true,
			})
			c.upsertClassFeature(ClassFeature{
				Name:            "Arcane Archer Lore",
				Source:          "Arcane Archer 3 (XGE)",
				Level:           3,
				Category:        "subclass",
				ActionType:      "Passive",
				ChoiceCount:     1,
				SelectedChoices: []string{"Prestidigitation"},
				Collapsed:       true,
			})
		}
		if strings.Contains(lowTraits, "sword burst") {
			c.upsertClassFeature(ClassFeature{
				Name:         "Magic Initiate: Sword Burst",
				Source:       "Feat: Magic Initiate (TCE)",
				Level:        1,
				Category:     "feature_spell",
				ActionType:   "Action",
				ResourceCost: "Cantrip",
				Range:        "Self (5-foot radius)",
				Duration:     "Instantaneous",
				Description:  "Conjuration cantrip\nCasting Time: Action\nRange: Self (5-foot radius)\nComponents: V\nDuration: Instantaneous\n\nYou create a momentary circle of spectral blades that sweep around you. All other creatures within 5 feet of you must succeed on a Dexterity saving throw or take 2d6 force damage (at 5th level; 1d6 at 1st, 3d6 at 11th, 4d6 at 17th).",
				Collapsed:    true,
			})
		}
		if strings.Contains(lowTraits, "message:") {
			c.upsertClassFeature(ClassFeature{
				Name:         "Magic Initiate: Message",
				Source:       "Feat: Magic Initiate (PHB)",
				Level:        1,
				Category:     "feature_spell",
				ActionType:   "Action",
				ResourceCost: "Cantrip",
				Range:        "120 feet",
				Duration:     "1 round",
				Description:  "Transmutation cantrip\nCasting Time: Action\nRange: 120 feet\nComponents: V, S, M (a short piece of copper wire)\nDuration: 1 round\n\nYou point your finger toward a creature within range and whisper a message. The target (and only the target) hears the message and can reply in a whisper that only you can hear.",
				Collapsed:    true,
			})
		}
		if strings.Contains(lowTraits, "grease:") {
			c.upsertClassFeature(ClassFeature{
				Name:         "Magic Initiate: Grease",
				Source:       "Feat: Magic Initiate (PHB)",
				Level:        1,
				Category:     "feature_spell",
				ActionType:   "Action",
				ResourceName: "Magic Initiate: Grease",
				ResourceCost: "1/Long Rest",
				CostAmount:   1,
				CostMax:      1,
				Range:        "60 feet",
				Duration:     "1 minute",
				Description:  "1st-level conjuration\nCasting Time: Action\nRange: 60 feet\nComponents: V, S, M (a bit of pork rind or butter)\nDuration: 1 minute\n\nSlick grease covers the ground in a 10-foot square centered on a point within range and turns it into difficult terrain for the duration.\n\nWhen the grease appears, each creature standing in its area must succeed on a Dexterity saving throw or fall prone. A creature that enters the area or ends its turn there must also succeed on a Dexterity saving throw or fall prone.",
				Collapsed:    true,
			})
		}
	}
}
