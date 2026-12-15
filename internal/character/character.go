package character

import (
	"crypto/rand"
	"fmt"
	"math"
	"strconv"
	"strings"
)

// AbilityScore represents one of the six D&D 5e ability scores and its saving throw.
type AbilityScore struct {
	Key            string `json:"key"`
	Label          string `json:"label"`
	Abbr           string `json:"abbr"`
	Score          int    `json:"score"`
	ModOverride    string `json:"modOverride,omitempty"`
	SaveProficient bool   `json:"saveProficient"`
	SaveOverride   string `json:"saveOverride,omitempty"`
}

// Skill represents one of the 18 D&D 5e skills.
type Skill struct {
	Key         string `json:"key"`
	Name        string `json:"name"`
	Ability     string `json:"ability"`
	Proficient  bool   `json:"proficient"`
	Expertise   bool   `json:"expertise,omitempty"`
	ModOverride string `json:"modOverride,omitempty"`
}

// Weapon represents a weapon or spell attack entry.
type Weapon struct {
	FoundryID   string `json:"foundryId,omitempty"`
	Name        string `json:"name"`
	AttackBonus string `json:"attackBonus"`
	Damage      string `json:"damage"`
	Notes       string `json:"notes,omitempty"`
}

// EquipmentItem represents a piece of gear in the character's inventory.
type EquipmentItem struct {
	FoundryID string `json:"foundryId,omitempty"`
	Name      string `json:"name"`
	Location  string `json:"location,omitempty"`
	Weight    string `json:"weight,omitempty"`
}

// ExtraInventory represents an additional carried or stored container (e.g. backpack,
// pack mule, cart, chest on a cart). Its item list mirrors the worn/held equipment list,
// and when CountsTowardEncumbrance is set its item weights count against the character's
// load (a backpack does; a cart being pulled does not).
type ExtraInventory struct {
	FoundryID               string          `json:"foundryId,omitempty"`
	FoundryParentID         string          `json:"foundryParentId,omitempty"`
	ContainerWeight         string          `json:"containerWeight,omitempty"`
	Title                   string          `json:"title"`
	CountsTowardEncumbrance bool            `json:"countsTowardEncumbrance"`
	Currency                Currency        `json:"currency,omitempty"`
	Items                   []EquipmentItem `json:"items"`
}

// Currency holds standard D&D coinage.
type Currency struct {
	CP string `json:"cp,omitempty"`
	SP string `json:"sp,omitempty"`
	EP string `json:"ep,omitempty"`
	GP string `json:"gp,omitempty"`
	PP string `json:"pp,omitempty"`
}

// IsUsed reports whether any currency field has a non-empty value.
func (c Currency) IsUsed() bool {
	return strings.TrimSpace(c.CP) != "" ||
		strings.TrimSpace(c.SP) != "" ||
		strings.TrimSpace(c.EP) != "" ||
		strings.TrimSpace(c.GP) != "" ||
		strings.TrimSpace(c.PP) != ""
}

// DeathSaves tracks death saving throw successes and failures (0-3 each).
type DeathSaves struct {
	Successes int `json:"successes,omitempty"`
	Failures  int `json:"failures,omitempty"`
}

// IsUsed reports whether any death save boxes are marked.
func (d DeathSaves) IsUsed() bool {
	return d.Successes > 0 || d.Failures > 0
}

// ClassResource tracks class-specific pools or mechanics (e.g., Ki, Rage, Sorcery Points,
// Channel Divinity, Bardic Inspiration, Superiority Dice, Pact Slots, Invocations).
type ClassResource struct {
	Name     string `json:"name"`
	Current  string `json:"current,omitempty"`
	Max      string `json:"max,omitempty"`
	Recharge string `json:"recharge,omitempty"`
	Die      string `json:"die,omitempty"`
	SaveDC   string `json:"saveDC,omitempty"`
	Notes    string `json:"notes,omitempty"`
}

// FeatureChoiceOption represents one selectable option inside a player-choice feature
// (e.g. Arcane Archer Lore: Prestidigitation vs Druidcraft, or Totem Spirit: Bear vs Eagle).
type FeatureChoiceOption struct {
	Name         string `json:"name"`
	Label        string `json:"label,omitempty"`
	Source       string `json:"source,omitempty"`
	Level        int    `json:"level,omitempty"`
	Category     string `json:"category,omitempty"`
	ActionType   string `json:"actionType,omitempty"`
	ResourceName string `json:"resourceName,omitempty"`
	ResourceCost string `json:"resourceCost,omitempty"`
	CostAmount   int    `json:"costAmount,omitempty"`
	CostMax      int    `json:"costMax,omitempty"`
	Range        string `json:"range,omitempty"`
	Duration     string `json:"duration,omitempty"`
	Description  string `json:"description,omitempty"`
}

// ClassFeature represents a tracked class/subclass feature, ki technique, maneuver,
// invocation, metamagic option, feat, or feature-granted spell (e.g. Way of Shadow's Shadow Arts).
type ClassFeature struct {
	Name            string                `json:"name"`
	Source          string                `json:"source,omitempty"`
	Level           int                   `json:"level,omitempty"`
	Category        string                `json:"category,omitempty"`      // "class", "subclass", "feature_spell", "optional", "feat", "racial", "background"
	IsTceOptional   bool                  `json:"isTceOptional,omitempty"` // True for TCE optional class replacement/addition features
	ActionType      string                `json:"actionType,omitempty"`    // "Action", "Bonus Action", "Reaction", "On Hit / Trigger", "Special", "Passive"
	ResourceName    string                `json:"resourceName,omitempty"`  // Linked ClassResource name (e.g. "Ki Points")
	ResourceCost    string                `json:"resourceCost,omitempty"`  // e.g. "1 Ki", "2 Ki", "1–3 Ki", "0 Ki (Cantrip)"
	CostAmount      int                   `json:"costAmount,omitempty"`    // Default numeric cost deducted on Spend
	CostMax         int                   `json:"costMax,omitempty"`       // Optional max cost for variable-cost features (e.g. 3 for Focused Aim)
	Range           string                `json:"range,omitempty"`
	Duration        string                `json:"duration,omitempty"`
	Description     string                `json:"description,omitempty"`
	ChoicePool      string                `json:"choicePool,omitempty"`      // Optional pool code (e.g. "EI", "PB", "FS:F", "AS", "MV:B", "MM", "ED", "RN", "AI")
	ChoiceCount     int                   `json:"choiceCount,omitempty"`     // Number of choices granted by this feature
	ChoiceOptions   []FeatureChoiceOption `json:"choiceOptions,omitempty"`   // Mutually-exclusive inline options (e.g. Prestidigitation vs Druidcraft)
	SelectedChoices []string              `json:"selectedChoices,omitempty"` // Recorded player choices for this feature
	Collapsed       bool                  `json:"collapsed,omitempty"`
}

// ClassMetric represents a computed class-specific scaling value (e.g. Martial Arts die, Ki Save DC, Sneak Attack).
type ClassMetric struct {
	Key    string `json:"key"`
	Label  string `json:"label"`
	Value  string `json:"value"`
	Detail string `json:"detail,omitempty"`
}

// SpellLevel holds slots and known/prepared spells for a single spell level (0-9).
type SpellLevel struct {
	Level          int      `json:"level"`
	SlotsTotal     string   `json:"slotsTotal,omitempty"`
	SlotsRemaining string   `json:"slotsRemaining,omitempty"`
	PreparedCount  string   `json:"preparedCount,omitempty"`
	Spells         []string `json:"spells"`
}

// IsUsed reports whether this spell level has any slots, prepared count, or non-empty spells.
func (sl SpellLevel) IsUsed() bool {
	if strings.TrimSpace(sl.SlotsTotal) != "" ||
		strings.TrimSpace(sl.SlotsRemaining) != "" ||
		strings.TrimSpace(sl.PreparedCount) != "" {
		return true
	}
	for _, sp := range sl.Spells {
		if strings.TrimSpace(sp) != "" {
			return true
		}
	}
	return false
}

// Spellcasting holds all spellcasting stats and spell levels (0-9).
type Spellcasting struct {
	IsCaster         bool         `json:"isCaster"`
	CastingAbility   string       `json:"castingAbility,omitempty"`
	SpellSaveDC      string       `json:"spellSaveDC,omitempty"`
	SpellAttackBonus string       `json:"spellAttackBonus,omitempty"`
	Levels           []SpellLevel `json:"levels"`
}

// IsUsed reports whether the character uses spellcasting at all.
func (s Spellcasting) IsUsed() bool {
	if s.IsCaster ||
		strings.TrimSpace(s.CastingAbility) != "" ||
		strings.TrimSpace(s.SpellSaveDC) != "" ||
		strings.TrimSpace(s.SpellAttackBonus) != "" {
		return true
	}
	for _, lvl := range s.Levels {
		if lvl.IsUsed() {
			return true
		}
	}
	return false
}

// Personality holds roleplay traits, ideals, bonds, and flaws.
type Personality struct {
	Traits string `json:"traits,omitempty"`
	Ideals string `json:"ideals,omitempty"`
	Bonds  string `json:"bonds,omitempty"`
	Flaws  string `json:"flaws,omitempty"`
}

// IsUsed reports whether any personality field is populated.
func (p Personality) IsUsed() bool {
	return strings.TrimSpace(p.Traits) != "" ||
		strings.TrimSpace(p.Ideals) != "" ||
		strings.TrimSpace(p.Bonds) != "" ||
		strings.TrimSpace(p.Flaws) != ""
}

// Character represents a full D&D 5e character sheet.
type Character struct {
	Version string `json:"version"`
	ID      string `json:"id"`

	// Core identity
	Name       string `json:"name"`
	Class      string `json:"class"`
	Subclass   string `json:"subclass,omitempty"`
	Level      int    `json:"level"`
	Race       string `json:"race"`
	Background string `json:"background"`
	Alignment  string `json:"alignment"`
	Player     string `json:"player"`
	Campaign   string `json:"campaign"`
	// Theme holds the per-sheet color theme id (e.g. "forest", "ocean"). Themes
	// are scoped to each character sheet rather than the page as a whole, so
	// every sheet can carry its own palette (including side-by-side in split view).
	Theme string `json:"theme,omitempty"`
	// Portrait holds an optional character portrait embedded as a base64
	// data URL (e.g. "data:image/png;base64,…") so it round-trips with the
	// sheet JSON without any external image files.
	Portrait string `json:"portrait,omitempty"`

	// Optional identity fields (only shown when used & expanded)
	Deity            string `json:"deity,omitempty"`
	ExperiencePoints string `json:"experiencePoints,omitempty"`

	// Combat & vitals
	ArmorClass string `json:"armorClass"`
	Initiative string `json:"initiative"`
	Speed      string `json:"speed"`
	HP         string `json:"hp"`
	MaxHP      string `json:"maxHp"`
	TempHP     string `json:"tempHp"`
	HitDice    string `json:"hitDice"`
	// HitDicePools tracks hit dice per die size (multiclass characters can mix
	// pools, e.g. Fighter d10 + Ranger d8). SyncHitDice migrates the legacy
	// free-form HitDice string into these pools and keeps HitDice as a derived
	// summary for round-trip export.
	HitDicePools []HitDicePool `json:"hitDicePools,omitempty"`
	// ClassLevels tracks per-class levels for multiclass builds (e.g. Fighter 3
	// + Rogue 2). When any rows exist they drive Level/ProficiencyBonus via
	// SyncClassLevels; with no rows the legacy free-form Class/Level fields win.
	ClassLevels       []ClassLevel `json:"classLevels,omitempty"`
	ProficiencyBonus  int          `json:"proficiencyBonus"`
	PassivePerception string       `json:"passivePerception"`
	AttackBonus       string       `json:"attackBonus,omitempty"`
	DeathSaves        DeathSaves   `json:"deathSaves"`

	// Core stats
	Abilities []AbilityScore `json:"abilities"`
	Skills    []Skill        `json:"skills"`

	// Combat & gear
	Weapons       []Weapon         `json:"weapons"`
	Equipment     []EquipmentItem  `json:"equipment"`
	Inventories   []ExtraInventory `json:"inventories,omitempty"`
	Currency      Currency         `json:"currency"`
	Proficiencies []string         `json:"proficiencies"`
	Languages     []string         `json:"languages"`

	// Features & traits
	FeaturesTraits string `json:"featuresTraits"`

	// Class-specific & conditional sections (hidden unless used and expanded)
	ClassResources     []ClassResource `json:"classResources"`
	ClassFeatures      []ClassFeature  `json:"classFeatures,omitempty"`
	Spellcasting       Spellcasting    `json:"spellcasting"`
	Personality        Personality     `json:"personality"`
	SpellbookNotes     string          `json:"spellbookNotes,omitempty"`
	CompanionInventory string          `json:"companionInventory,omitempty"`
	CampaignNotes      string          `json:"campaignNotes,omitempty"`
	QuestsStatblock    string          `json:"questsStatblock,omitempty"`
	PrivateNotes       string          `json:"privateNotes,omitempty"`

	// UI state tracking which conditional sections are expanded
	ExpandedSections map[string]bool `json:"expandedSections"`

	// Preserved Myth-Weavers raw keys for lossless round-trip export
	RawMythWeavers          map[string]string `json:"rawMythWeavers,omitempty"`
	RawFoundry              FoundryActor      `json:"rawFoundry,omitempty"`
	FoundryInventoryVersion int               `json:"foundryInventoryVersion,omitempty"`
}

// NewCharacter creates a new D&D 5e character with sensible level-1 defaults.
func NewCharacter() *Character {
	c := &Character{
		Version:          CurrentVersion,
		ID:               generateID(),
		Level:            1,
		Speed:            "30",
		ProficiencyBonus: 2,
		Abilities:        DefaultAbilities(),
		Skills:           DefaultSkills(),
		Weapons:          []Weapon{},
		Equipment:        []EquipmentItem{},
		Inventories:      []ExtraInventory{},
		Proficiencies:    []string{},
		Languages:        []string{"Common"},
		ClassResources:   []ClassResource{},
		ClassFeatures:    []ClassFeature{},
		HitDicePools:     []HitDicePool{},
		ClassLevels:      []ClassLevel{},
		Spellcasting: Spellcasting{
			IsCaster: false,
			Levels:   DefaultSpellLevels(),
		},
		ExpandedSections: make(map[string]bool),
	}
	c.SyncExpandedSections()
	return c
}

// AbilityModifier calculates the 5e modifier for an ability score: floor((score - 10) / 2).
func AbilityModifier(score int) int {
	return int(math.Floor(float64(score-10) / 2.0))
}

// ProficiencyBonusForLevel returns the standard 5e proficiency bonus for a character level (1-20).
func ProficiencyBonusForLevel(level int) int {
	if level < 1 {
		return 2
	}
	if level > 20 {
		level = 20
	}
	return 2 + (level-1)/4
}

// FormatSigned formats an integer modifier with an explicit "+" for >= 0 (e.g. "+3", "+0", "-1").
func FormatSigned(mod int) string {
	if mod >= 0 {
		return fmt.Sprintf("+%d", mod)
	}
	return fmt.Sprintf("%d", mod)
}

// AbilityMod returns the effective modifier for the given ability key.
func (c *Character) AbilityMod(key string) int {
	for _, a := range c.Abilities {
		if a.Key == key {
			if s := strings.TrimSpace(a.ModOverride); s != "" {
				if v, err := strconv.Atoi(strings.TrimPrefix(s, "+")); err == nil {
					return v
				}
			}
			return AbilityModifier(a.Score)
		}
	}
	return 0
}

// EffectiveProficiencyBonus returns the character's proficiency bonus, falling back to level-based calculation.
func (c *Character) EffectiveProficiencyBonus() int {
	if c.ProficiencyBonus > 0 {
		return c.ProficiencyBonus
	}
	return ProficiencyBonusForLevel(c.Level)
}

// SaveMod calculates the saving throw modifier for an ability.
func (c *Character) SaveMod(a AbilityScore) int {
	if s := strings.TrimSpace(a.SaveOverride); s != "" {
		if v, err := strconv.Atoi(strings.TrimPrefix(s, "+")); err == nil {
			return v
		}
	}
	mod := c.AbilityMod(a.Key)
	if a.SaveProficient {
		mod += c.EffectiveProficiencyBonus()
	}
	return mod
}

// SkillMod calculates the modifier for a skill.
func (c *Character) SkillMod(sk Skill) int {
	if s := strings.TrimSpace(sk.ModOverride); s != "" {
		if v, err := strconv.Atoi(strings.TrimPrefix(s, "+")); err == nil {
			return v
		}
	}
	mod := c.AbilityMod(sk.Ability)
	prof := c.EffectiveProficiencyBonus()
	if sk.Expertise {
		mod += prof * 2
	} else if sk.Proficient {
		mod += prof
	}
	return mod
}

// ComputedPassivePerception returns 10 + Perception skill modifier.
func (c *Character) ComputedPassivePerception() int {
	for _, sk := range c.Skills {
		if sk.Key == "perception" {
			return 10 + c.SkillMod(sk)
		}
	}
	return 10 + c.AbilityMod("wisdom")
}

// sumItemWeights sums the numeric weights of an equipment item list.
func sumItemWeights(items []EquipmentItem) float64 {
	var total float64
	for _, item := range items {
		w := strings.TrimSpace(item.Weight)
		if w == "" {
			continue
		}
		if v, err := strconv.ParseFloat(w, 64); err == nil && v > 0 {
			total += v
		}
	}
	return total
}

// InventoryTotalWeight returns the summed numeric weight of an extra inventory's items.
func (inv ExtraInventory) InventoryTotalWeight() float64 {
	return math.Round(sumItemWeights(inv.Items)*100) / 100
}

// TotalEquipmentWeight sums numeric weights from the character's worn/held equipment,
// plus the contents of any extra inventories marked as counting toward encumbrance.
func (c *Character) TotalEquipmentWeight() float64 {
	total := sumItemWeights(c.Equipment)
	byID := make(map[string]ExtraInventory)
	for _, inv := range c.Inventories {
		if inv.FoundryID != "" {
			byID[inv.FoundryID] = inv
		}
	}
	carried := func(id string) bool {
		visited := make(map[string]bool)
		for id != "" && !visited[id] {
			visited[id] = true
			parent, ok := byID[id]
			if !ok {
				break
			}
			if !parent.CountsTowardEncumbrance {
				return false
			}
			id = parent.FoundryParentID
		}
		return true
	}
	for _, inv := range c.Inventories {
		if !carried(inv.FoundryParentID) {
			continue
		}
		if shell, err := strconv.ParseFloat(strings.TrimSpace(inv.ContainerWeight), 64); err == nil &&
			shell > 0 && !math.IsInf(shell, 0) {
			total += shell
		}
		if inv.CountsTowardEncumbrance {
			total += sumItemWeights(inv.Items)
		}
	}
	return math.Round(total*100) / 100
}

// OptionalSectionUsage returns a map of optional/class-specific section IDs to whether they contain data.
func (c *Character) OptionalSectionUsage() map[string]bool {
	usage := map[string]bool{
		"deity":               strings.TrimSpace(c.Deity) != "",
		"experience_points":   strings.TrimSpace(c.ExperiencePoints) != "",
		"death_saves":         c.DeathSaves.IsUsed(),
		"class_resources":     len(c.ClassResources) > 0 || len(c.ClassFeatures) > 0,
		"spellcasting":        c.Spellcasting.IsUsed(),
		"personality":         c.Personality.IsUsed(),
		"spellbook_notes":     strings.TrimSpace(c.SpellbookNotes) != "",
		"companion_inventory": strings.TrimSpace(c.CompanionInventory) != "",
		"campaign_notes":      strings.TrimSpace(c.CampaignNotes) != "",
		"quests_statblock":    strings.TrimSpace(c.QuestsStatblock) != "",
		"private_notes":       strings.TrimSpace(c.PrivateNotes) != "",
	}
	for _, lvl := range c.Spellcasting.Levels {
		key := fmt.Sprintf("spell_level_%d", lvl.Level)
		usage[key] = lvl.IsUsed()
	}
	return usage
}

// SyncExpandedSections initializes ExpandedSections for any key not yet explicitly set,
// defaulting to true if and only if that optional section or spell level is currently used.
func (c *Character) SyncExpandedSections() {
	if c.ExpandedSections == nil {
		c.ExpandedSections = make(map[string]bool)
	}
	for key, used := range c.OptionalSectionUsage() {
		if _, exists := c.ExpandedSections[key]; !exists {
			c.ExpandedSections[key] = used
		}
	}
}

// DerivedStats holds computed 5e modifiers and totals for UI rendering.
type DerivedStats struct {
	AbilityMods       map[string]string `json:"abilityMods"`
	SaveMods          map[string]string `json:"saveMods"`
	SkillMods         map[string]string `json:"skillMods"`
	ProficiencyBonus  int               `json:"proficiencyBonus"`
	PassivePerception int               `json:"passivePerception"`
	TotalWeight       float64           `json:"totalWeight"`
	MaxCarryWeight    int               `json:"maxCarryWeight"`
	// InventoryWeights holds the raw summed item weight of each extra inventory,
	// parallel to Character.Inventories (regardless of the encumbrance toggle).
	InventoryWeights     []float64       `json:"inventoryWeights,omitempty"`
	DetectedClass        string          `json:"detectedClass,omitempty"`
	DetectedSubclass     string          `json:"detectedSubclass,omitempty"`
	SubclassTitle        string          `json:"subclassTitle,omitempty"`
	DetectedRace         string          `json:"detectedRace,omitempty"`
	DetectedBackground   string          `json:"detectedBackground,omitempty"`
	DetectedFeats        []string        `json:"detectedFeats,omitempty"`
	ClassMetrics         []ClassMetric   `json:"classMetrics,omitempty"`
	RecommendedResources []ClassResource `json:"recommendedResources,omitempty"`
}

// ComputeDerived calculates all derived modifiers, passives, and encumbrance totals.
func (c *Character) ComputeDerived() DerivedStats {
	d := DerivedStats{
		AbilityMods:       make(map[string]string, len(c.Abilities)),
		SaveMods:          make(map[string]string, len(c.Abilities)),
		SkillMods:         make(map[string]string, len(c.Skills)),
		ProficiencyBonus:  c.EffectiveProficiencyBonus(),
		PassivePerception: c.ComputedPassivePerception(),
		TotalWeight:       c.TotalEquipmentWeight(),
	}
	if len(c.Inventories) > 0 {
		d.InventoryWeights = make([]float64, len(c.Inventories))
		for i, inv := range c.Inventories {
			d.InventoryWeights[i] = inv.InventoryTotalWeight()
		}
	}
	for _, a := range c.Abilities {
		d.AbilityMods[a.Key] = FormatSigned(c.AbilityMod(a.Key))
		d.SaveMods[a.Key] = FormatSigned(c.SaveMod(a))
		if a.Key == "strength" {
			d.MaxCarryWeight = a.Score * 15
		}
	}
	for _, sk := range c.Skills {
		d.SkillMods[sk.Key] = FormatSigned(c.SkillMod(sk))
	}
	c.ComputeClassProgression(&d)
	return d
}

func generateID() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:])
}
