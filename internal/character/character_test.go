package character

import (
	"encoding/json"
	"os"
	"strings"
	"testing"
)

func TestNewCharacterDefaults(t *testing.T) {
	c := NewCharacter()
	if c.ID == "" {
		t.Fatal("expected non-empty ID")
	}
	if c.Version != CurrentVersion {
		t.Fatalf("expected version %q, got %q", CurrentVersion, c.Version)
	}
	if c.Level != 1 {
		t.Fatalf("expected level 1, got %d", c.Level)
	}
	if len(c.Abilities) != 6 {
		t.Fatalf("expected 6 abilities, got %d", len(c.Abilities))
	}
	if len(c.Skills) != 18 {
		t.Fatalf("expected 18 skills, got %d", len(c.Skills))
	}
	if len(c.Spellcasting.Levels) != 10 {
		t.Fatalf("expected 10 spell levels (0-9), got %d", len(c.Spellcasting.Levels))
	}

	// Verify all optional/class-specific sections default to unused and unexpanded on a fresh sheet
	usage := c.OptionalSectionUsage()
	for key, used := range usage {
		if used {
			t.Errorf("expected section %q to be unused on new character", key)
		}
		if c.ExpandedSections[key] {
			t.Errorf("expected section %q to be collapsed on new character", key)
		}
	}
}

func TestPortraitRoundTrip(t *testing.T) {
	c := NewCharacter()
	c.Name = "Portrait Test"
	c.Portrait = "data:image/png;base64,aGVsbG8="
	c.Theme = "forest"

	raw, err := c.ToJSON()
	if err != nil {
		t.Fatalf("ToJSON failed: %v", err)
	}
	if !strings.Contains(string(raw), "\"portrait\"") {
		t.Fatalf("expected portrait field in exported JSON: %s", raw)
	}
	if !strings.Contains(string(raw), "\"theme\"") {
		t.Fatalf("expected theme field in exported JSON: %s", raw)
	}

	decoded, err := FromJSON(raw)
	if err != nil {
		t.Fatalf("FromJSON failed: %v", err)
	}
	if decoded.Portrait != c.Portrait {
		t.Fatalf("portrait mismatch: got %q, want %q", decoded.Portrait, c.Portrait)
	}
	if decoded.Theme != c.Theme {
		t.Fatalf("theme mismatch: got %q, want %q", decoded.Theme, c.Theme)
	}

	// A character without a portrait or theme should omit both fields entirely.
	c2 := NewCharacter()
	raw2, err := c2.ToJSON()
	if err != nil {
		t.Fatalf("ToJSON failed: %v", err)
	}
	if strings.Contains(string(raw2), "\"portrait\"") {
		t.Fatalf("expected portrait field to be omitted when empty: %s", raw2)
	}
	if strings.Contains(string(raw2), "\"theme\"") {
		t.Fatalf("expected theme field to be omitted when empty: %s", raw2)
	}
}

func TestAbilityModifiersAndProficiency(t *testing.T) {
	cases := []struct {
		score int
		mod   int
	}{
		{1, -5},
		{8, -1},
		{9, -1},
		{10, 0},
		{11, 0},
		{12, 1},
		{14, 2},
		{17, 3},
		{20, 5},
		{30, 10},
	}
	for _, tc := range cases {
		if got := AbilityModifier(tc.score); got != tc.mod {
			t.Errorf("AbilityModifier(%d) = %d, want %d", tc.score, got, tc.mod)
		}
	}

	levelCases := []struct {
		level int
		pb    int
	}{
		{1, 2}, {4, 2},
		{5, 3}, {8, 3},
		{9, 4}, {12, 4},
		{13, 5}, {16, 5},
		{17, 6}, {20, 6},
	}
	for _, tc := range levelCases {
		if got := ProficiencyBonusForLevel(tc.level); got != tc.pb {
			t.Errorf("ProficiencyBonusForLevel(%d) = %d, want %d", tc.level, got, tc.pb)
		}
	}
}

func TestBoundaryCollections(t *testing.T) {
	// Test N -> 0 -> 1 transitions for stateful slices (weapons, equipment, classResources, spells)
	c := NewCharacter()
	c.Weapons = append(c.Weapons, Weapon{Name: "Longsword", AttackBonus: "+5", Damage: "1d8+3"})
	if len(c.Weapons) != 1 {
		t.Fatalf("expected 1 weapon")
	}
	c.Weapons = c.Weapons[:0]
	if len(c.Weapons) != 0 {
		t.Fatalf("expected 0 weapons")
	}
	c.Weapons = append(c.Weapons, Weapon{Name: "Shortbow", AttackBonus: "+4", Damage: "1d6+2"})
	if c.Weapons[0].Name != "Shortbow" {
		t.Fatalf("expected Shortbow after 1->0->1 transition, got %q", c.Weapons[0].Name)
	}

	// Class resources 0 -> 1 -> 0 -> 1
	if c.OptionalSectionUsage()["class_resources"] {
		t.Fatal("expected class_resources unused when empty")
	}
	c.ClassResources = append(c.ClassResources, ClassResource{Name: "Ki Points", Current: "4", Max: "4", Recharge: "Short Rest"})
	if !c.OptionalSectionUsage()["class_resources"] {
		t.Fatal("expected class_resources used when 1 resource exists")
	}
	c.ClassResources = nil
	if c.OptionalSectionUsage()["class_resources"] {
		t.Fatal("expected class_resources unused when cleared")
	}
}

func TestMythWeaversImportDimaBrokovich(t *testing.T) {
	sampleJSON := []byte(`{"hp":"43","name":"Dima Brokovich","race":"Human Variant","class":"Archfey Warlock 4 (Titania) ","deity":"Tatiana","level":"4","speed":"30","caster":"1","max_hp":"43","player":"e","wisdom":"12","equip1_":"Scroll of Bless","equip2_":"Leather Armor","equip3_":"Dagger x2","equip4_":"Potion of Healing","equip5_":"","equip6_":"","equip7_":"Red dragon crush","equip8_":"Orb Focus","equip9_":"","save_dc":"14","temp_hp":"0","campaign":"CoS: Tyler DM","charisma":"17","equip10_":"Patron's Tome","equip11_":"Cloak of Protection","equip12_":"Donkey + Cart","equip13_":"Broach of Titania","equip14_":"human Flesh coin purse","equip15_":"Component Pouch","equip16_":"Hack Saw","equip17_":"Rations*3","equip18_":"","equip19_":"Ballbearings","equip20_":"Costume Clothes","hit_dice":"5/5d8","strength":"8","alignment":"NG","arcana_cc":"","dexterity":"14","spell_0_1":"Eldritch Blast","spell_0_2":"Prestidigitation","spell_0_3":"Produce Flame*","spell_0_4":"Primal Savagery*","spell_0_5":"Gust*","spell_0_6":"Swordburst","spell_0_7":"","spell_0_8":"","spell_0_9":"","spell_1_1":"Faerie Fire","spell_1_2":"Sleep","spell_1_3":"Detect Magic*","spell_1_4":"Alarm*","spell_1_5":"Identify*","spell_1_6":"Detect Poison and Disease*","spell_1_7":"","spell_1_8":"Hex&","spell_2_1":"Shadow Blade","spell_2_2":"Misty Step&","spell_2_3":"Hold Person","spell_2_4":"","spell_3_1":"Counterspell","spell_3_2":"Blink","arcana_mod":"0","background":"Entertainer","equip7_loc":"X2","initiative":"+2","insight_cc":"1","language_1":"Common","language_2":"Sylvan","nature_mod":"0","spell_0_10":"","spell_0_11":"","spell_0_12":"","spell_0_13":"misty step slot: 1","spell_0_14":"hex slot: 1","spell_0_15":"","spell_0_16":"& faetouched","stealth_cc":"1","wisdom_mod":"1","__txt_bonds":"My instrument is my most treasured possession, and it reminds me of someone I love.","__txt_flaws":"I have trouble keeping my true feelings hidden. My sharp tongue lands me in trouble.","armor_class":"14","currency_ep":"32","currency_gp":"0","currency_sp":"43","history_mod":"0","insight_mod":"+4","stealth_mod":"+5","wisdom_save":"+4","__txt_ideals":"Honesty. Art should reflect the soul; it should come from within and reveal who we really are. (Any)","attack_bonus":"+6","charisma_mod":"3","constitution":"14","equip1_worth":"In Book","equip2_worth":"Worn","equip3_worth":"Belt","equip4_worth":"","equip5_worth":"","equip6_worth":"","equip7_worth":"","equip8_worth":"Hand","equip9_worth":"","intelligence":"10","medicine_mod":"+1","religion_mod":"0","strength_mod":"-1","survival_mod":"+1","weapon_1_dmg":"1d10 force","weapon_2_dmg":"2d10 acid","weapon_3_dmg":"2d8 fire","athletics_mod":"-1","charisma_save":"+6","deception_mod":"+6","dexterity_mod":"2","equip10_worth":"Hand","equip11_worth":"Worn","equip13_worth":"Cloak","equip14_worth":"Belt","equip15_worth":"Belt","equip16_worth":"Bag","equip17_worth":"","equip18_worth":"","equip19_worth":"","equip1_weight":"","equip20_worth":"Worn","equip2_weight":"10","equip3_weight":"1","equip4_weight":"1","equip5_weight":"","equip6_weight":"","equip7_weight":"0.5","equip8_weight":"3","equip9_weight":"","persuasion_cc":"1","proficiency_1":"Stringed Instruments","proficiency_2":"","proficiency_3":"Light Armor","proficiency_5":"Disguise Kit","proficiency_6":"=WEIGHT=","proficiency_8":"Current: 23","spell_2_slots":"","spell_3_slots":"2","strength_save":"-1","weapon_1_name":"Eldritch Blast*2","weapon_2_name":"Primal Savagery","weapon_3_name":"Produce Flame","acrobatics_mod":"+2","dexterity_save":"+2","equip10_weight":"3","equip11_weight":"0","equip13_weight":"0","equip14_weight":"1","equip15_weight":"2","equip16_weight":"1.5","equip17_weight":"6","equip18_weight":"","equip19_weight":"2","equip20_weight":"4","perception_mod":"+1","performance_cc":"1","persuasion_mod":"+6","proficiency_10":"Encumbered: 40lbs","proficiency_12":"Max: 80lbs","wisdom_save_cc":"1","__txt_statblock":"==Dima's Quests==\nCheck church for loot. Behind sun?","casting_ability":"+3","performance_mod":"+6","weapon_1_attack":"+6","weapon_2_attack":"+6","weapon_3_attack":"+6","charisma_save_cc":"1","constitution_mod":"2","intelligence_mod":"0","intimidation_mod":"+6","investigation_cc":"1","spell_1_prepared":"5","__txt_character_1":"4 houses in Vellaki","__txt_character_2":"==Cart Contents==\n10ft Ladder","__txt_other_notes":"== Spellbook1==\nDisguise Self","__txt_personality":"I know a story relevant to almost every situation.","constitution_save":"+2","dexterity_save_cc":"","intelligence_save":"0","investigation_mod":"+3","proficiency_bonus":"3","passive_perception":"11","spell_2_slots_left":"","spell_3_slots_left":"2","animal_handling_mod":"+1","sleight_of_hand_mod":"+2","__txt_features_traits":"== Human Variant","_meta_sheet_data_version":"1"}`)

	if !IsMythWeaversJSON(sampleJSON) {
		t.Fatal("expected IsMythWeaversJSON to return true")
	}

	c, err := FromJSON(sampleJSON)
	if err != nil {
		t.Fatalf("FromJSON failed: %v", err)
	}

	if c.Name != "Dima Brokovich" {
		t.Errorf("Name = %q, want Dima Brokovich", c.Name)
	}
	if c.Class != "Archfey Warlock 4 (Titania)" {
		t.Errorf("Class = %q, want Archfey Warlock 4 (Titania)", c.Class)
	}
	if c.Deity != "Tatiana" {
		t.Errorf("Deity = %q, want Tatiana", c.Deity)
	}
	if c.Level != 4 {
		t.Errorf("Level = %d, want 4", c.Level)
	}
	if c.AbilityMod("charisma") != 3 {
		t.Errorf("Charisma mod = %d, want 3", c.AbilityMod("charisma"))
	}
	if c.AbilityMod("strength") != -1 {
		t.Errorf("Strength mod = %d, want -1", c.AbilityMod("strength"))
	}
	if len(c.Weapons) != 3 {
		t.Errorf("len(Weapons) = %d, want 3", len(c.Weapons))
	}
	if len(c.Equipment) != 16 {
		t.Errorf("len(Equipment) = %d, want 16", len(c.Equipment))
	}
	if c.TotalEquipmentWeight() != 35.0 {
		t.Errorf("TotalEquipmentWeight = %.1f, want 35.0", c.TotalEquipmentWeight())
	}

	// Verify conditional section expansion:
	// Used sections & spell levels 0-3 MUST be expanded; unused spell levels 4-9 & unused optional fields MUST be collapsed
	wantExpanded := map[string]bool{
		"deity":               true,
		"experience_points":   false,
		"death_saves":         false,
		"class_resources":     false,
		"spellcasting":        true,
		"spell_level_0":       true,
		"spell_level_1":       true,
		"spell_level_2":       true,
		"spell_level_3":       true,
		"spell_level_4":       false,
		"spell_level_5":       false,
		"spell_level_6":       false,
		"spell_level_7":       false,
		"spell_level_8":       false,
		"spell_level_9":       false,
		"personality":         true,
		"spellbook_notes":     true,
		"companion_inventory": true,
		"campaign_notes":      true,
		"quests_statblock":    true,
		"private_notes":       false,
	}
	for k, want := range wantExpanded {
		if got := c.ExpandedSections[k]; got != want {
			t.Errorf("ExpandedSections[%q] = %v, want %v", k, got, want)
		}
	}

	// Round-trip via native JSON
	nativeBytes, err := c.ToJSON()
	if err != nil {
		t.Fatalf("ToJSON failed: %v", err)
	}
	c2, err := FromJSON(nativeBytes)
	if err != nil {
		t.Fatalf("FromJSON(native) failed: %v", err)
	}
	if c2.Name != c.Name || len(c2.Spellcasting.Levels[0].Spells) != 9 {
		t.Errorf("native round-trip mismatch: name=%q, cantrips=%d", c2.Name, len(c2.Spellcasting.Levels[0].Spells))
	}

	// Round-trip via Myth-Weavers JSON export
	mwBytes, err := c.ToMythWeaversJSON()
	if err != nil {
		t.Fatalf("ToMythWeaversJSON failed: %v", err)
	}
	c3, err := FromJSON(mwBytes)
	if err != nil {
		t.Fatalf("FromJSON(mwBytes) failed: %v", err)
	}
	if c3.Name != "Dima Brokovich" || c3.Deity != "Tatiana" || c3.Spellcasting.Levels[3].SlotsTotal != "2" {
		t.Errorf("Myth-Weavers round-trip mismatch: %+v", c3)
	}

	// If local ~/Downloads/Dima Brokovich.json exists, verify it parses cleanly too
	if realData, err := os.ReadFile("/home/this/Downloads/Dima Brokovich.json"); err == nil {
		realChar, err := FromJSON(realData)
		if err != nil {
			t.Fatalf("failed to parse real Dima Brokovich.json: %v", err)
		}
		if realChar.Name != "Dima Brokovich" {
			t.Errorf("unexpected name from real file: %q", realChar.Name)
		}
	}
}

func TestMonkWayOfShadowImportAndFeatureNormalization(t *testing.T) {
	sampleMonkMW := []byte(`{
		"_meta_sheet_data_version": "1",
		"name": "Ohm",
		"race": "Human(variant)",
		"class": "Monk",
		"level": "5",
		"speed": "40",
		"caster": "1",
		"hp": "40",
		"max_hp": "40",
		"armor_class": "17",
		"initiative": "+4",
		"hit_dice": "5d8 / 5",
		"proficiency_bonus": "+3",
		"passive_perception": "+3",
		"attack_bonus": "+6",
		"save_dc": "13",
		"casting_ability": "Wis",
		"strength": "10",
		"dexterity": "18",
		"constitution": "14",
		"intelligence": "10",
		"wisdom": "16",
		"charisma": "8",
		"strength_save_cc": "1",
		"dexterity_save_cc": "1",
		"background": "Haunted One",
		"spell_0_1": "Minor Illusion",
		"spell_1_slots": "5",
		"spell_1_slots_left": "0",
		"spell_2_1": "Silence",
		"spell_2_2": "Darkness",
		"spell_2_3": "Darkvision",
		"spell_2_4": "Pass without Trace",
		"spell_2_5": "2 ki/ea",
		"spell_3_1": "Stunning strike (1ki)",
		"spell_3_2": "Focused Aim (1-3 ki)",
		"__txt_other_notes": "# Minor Illusion\nIllusion cantrip\nCasting Time: 1 action\nRange: 30 feet\nDuration: 1 minute\nCreate sound or image.\n\n# Darkness\nRange: 60 feet\nDuration: Concentration, up to 10 minutes\nMagical darkness.\n\n# Darkvision\nRange: Touch\nDuration: 8 hours\nSee in dark.\n\n# Pass without Trace\nRange: Self\nDuration: Concentration, up to 1 hour\n+10 Stealth.\n\n# Silence\nRange: 120 feet\nDuration: Concentration, up to 10 minutes\nNo sound.",
		"__txt_features_traits": "==Human Variant==\nFeat: Eldritch Adept (Devil's Sight)\n\n==Haunted One==\n# Heart of Darkness\nCommoners help you.\n\n==Monk: Way of the Shadow (Active)==\n# Martial Arts\nUse DEX for monk weapons.\n\n# Flurry of Blows\nImmediately after you take the Attack action on your turn, you can spend 1 ki point to make two unarmed strikes as a bonus action.\n\n# Patient Defense\nYou can spend 1 ki point to take the Dodge action as a bonus action on your turn.\n\n# Step of the Wind\nYou can spend 1 ki point to take the Disengage or Dash action as a bonus action on your turn.\n\n# Deflect Missiles\nReaction to deflect.\n\n# Shadow Arts\nSpend 2 ki points to cast darkness, darkvision, pass without trace, or silence.\n\n# Ki fueled Attack\nBonus action attack after spending ki.\n\n==Mon: Way of the Shadow (Passive)==\n# Unarmored Defense\nAC = 10 + DEX + WIS.\n\n# Ki Points\nMonk ki pool.\n\n#Quickened Healing\nSpend 2 ki points to heal.\n\n#Slow Fall\nReaction to reduce fall damage.\n\n# Unarmored Movement\n+10 feet speed.\n\n# Extra Attack\n\n# Stunning Strike\nSpend 1 ki point on melee hit.\n\n# Focused Aim\nSpend 1 to 3 ki points on miss."
	}`)

	c, err := FromJSON(sampleMonkMW)
	if err != nil {
		t.Fatalf("FromJSON failed: %v", err)
	}

	if c.Name != "Ohm" || c.Class != "Monk" || c.Level != 5 {
		t.Fatalf("unexpected identity: name=%q class=%q level=%d", c.Name, c.Class, c.Level)
	}
	if c.Subclass != "Way of Shadow" {
		t.Errorf("Subclass = %q, want Way of Shadow", c.Subclass)
	}

	// Non-caster Monk spells should be migrated out of Vancian spellcasting into ClassFeatures
	if c.Spellcasting.IsUsed() {
		t.Errorf("expected Vancian Spellcasting to be unused after normalizing Way of Shadow Monk")
	}
	if c.ExpandedSections["spellcasting"] {
		t.Errorf("expected spellcasting section to be collapsed for Monk")
	}
	if !c.ExpandedSections["class_resources"] {
		t.Errorf("expected class_resources section to be expanded for Monk")
	}

	// Verify Ki Points resource
	if len(c.ClassResources) == 0 {
		t.Fatalf("expected Ki Points resource to be populated")
	}
	ki := c.ClassResources[0]
	if ki.Name != "Ki Points" || ki.Max != "5" || ki.Recharge != "Short Rest" || ki.Die != "1d6" || ki.SaveDC != "14" {
		t.Errorf("unexpected Ki resource: %+v", ki)
	}

	// Verify computed Monk metrics
	derived := c.ComputeDerived()
	if derived.DetectedClass != "Monk" || derived.DetectedSubclass != "Way of Shadow" {
		t.Errorf("unexpected detected class/subclass: %q / %q", derived.DetectedClass, derived.DetectedSubclass)
	}
	metricMap := make(map[string]string)
	for _, m := range derived.ClassMetrics {
		metricMap[m.Key] = m.Value
	}
	if metricMap["martial_arts"] != "1d6" {
		t.Errorf("martial_arts = %q, want 1d6", metricMap["martial_arts"])
	}
	if metricMap["ki_save_dc"] != "14" {
		t.Errorf("ki_save_dc = %q, want 14", metricMap["ki_save_dc"])
	}
	if metricMap["unarmored_ac"] != "17" {
		t.Errorf("unarmored_ac = %q, want 17", metricMap["unarmored_ac"])
	}

	// Verify Shadow Arts spells & Ki features are in ClassFeatures
	featByName := make(map[string]ClassFeature)
	for _, f := range c.ClassFeatures {
		featByName[f.Name] = f
	}
	wantFeatures := []struct {
		name     string
		category string
		cost     string
		costAmt  int
	}{
		{"Shadow Arts: Minor Illusion", "feature_spell", "0 Ki (Cantrip)", 0},
		{"Shadow Arts: Darkness", "feature_spell", "2 Ki", 2},
		{"Shadow Arts: Darkvision", "feature_spell", "2 Ki", 2},
		{"Shadow Arts: Pass without Trace", "feature_spell", "2 Ki", 2},
		{"Shadow Arts: Silence", "feature_spell", "2 Ki", 2},
		{"Flurry of Blows", "class", "1 Ki", 1},
		{"Patient Defense", "class", "1 Ki", 1},
		{"Step of the Wind", "class", "1 Ki", 1},
		{"Stunning Strike", "class", "1 Ki", 1},
		{"Focused Aim", "optional", "1–3 Ki", 1},
		{"Quickened Healing", "optional", "2 Ki", 2},
	}
	for _, wf := range wantFeatures {
		got, ok := featByName[wf.name]
		if !ok {
			t.Errorf("missing expected ClassFeature %q", wf.name)
			continue
		}
		if got.Category != wf.category || got.ResourceCost != wf.cost || got.CostAmount != wf.costAmt {
			t.Errorf("ClassFeature %q = %+v, want category=%q cost=%q costAmt=%d", wf.name, got, wf.category, wf.cost, wf.costAmt)
		}
	}

	// Test boundary transitions on ClassFeatures (N -> 0 -> 1) and validation warnings
	c.ClassResources[0].Max = "4"
	warnings := ValidateCharacter(c)
	foundKiWarning := false
	for _, w := range warnings {
		if w == "Ki Points max is 4 (standard for a level 5 Monk is 5)" {
			foundKiWarning = true
		}
	}
	if !foundKiWarning {
		t.Errorf("expected Ki Points max mismatch warning, got %v", warnings)
	}

	c.ClassResources = nil
	c.ClassFeatures = nil
	if c.OptionalSectionUsage()["class_resources"] {
		t.Errorf("expected class_resources unused when both slices are empty")
	}
	c.ClassFeatures = append(c.ClassFeatures, ClassFeature{Name: "Flurry of Blows", CostAmount: 1})
	if !c.OptionalSectionUsage()["class_resources"] {
		t.Errorf("expected class_resources used when 1 ClassFeature exists")
	}
}

func TestAll5eClassesProgressionAndValidation(t *testing.T) {
	classCases := []struct {
		rawClass         string
		rawSubclass      string
		level            int
		wantClass        string
		wantSubclass     string
		wantSlotCaster   bool
		wantMetricKey    string
		wantMetricVal    string
		wantResourceName string
	}{
		{"Artificer", "Battle Smith", 7, "Artificer", "Battle Smith", true, "infused_items", "3 max", "Flash of Genius"},
		{"Barbarian", "Path of the Totem Warrior", 9, "Barbarian", "Path of the Totem Warrior", false, "rage_damage", "+3", "Rage"},
		{"Bard", "College of Lore", 5, "Bard", "College of Lore", true, "song_of_rest", "1d6", "Bardic Inspiration"},
		{"Cleric", "Twilight Domain", 6, "Cleric", "Twilight Domain", true, "channel_divinity", "2 / Short Rest", "Channel Divinity"},
		{"Druid", "Circle of the Moon", 6, "Druid", "Circle of the Moon", true, "wild_shape", "2 / Short Rest (CR 2)", "Wild Shape"},
		{"Fighter", "Battle Master", 11, "Fighter", "Battle Master", false, "attacks", "3", "Superiority Dice"},
		{"Fighter", "Eldritch Knight", 5, "Fighter", "Eldritch Knight", true, "attacks", "2", "Second Wind"},
		{"Monk", "Way of the Open Hand", 6, "Monk", "Way of the Open Hand", false, "unarmored_move", "+15 ft", "Wholeness of Body"},
		{"Paladin", "Oath of Devotion", 6, "Paladin", "Oath of Devotion", true, "lay_on_hands", "30 HP", "Lay on Hands Pool"},
		{"Ranger", "Gloom Stalker", 6, "Ranger", "Gloom Stalker", true, "favored_foe", "1d6 (3 / Long Rest)", "Favored Foe"},
		{"Rogue", "Soulknife", 5, "Rogue", "Soulknife", false, "sneak_attack", "3d6", ""},
		{"Rogue", "Arcane Trickster", 5, "Rogue", "Arcane Trickster", true, "sneak_attack", "3d6", ""},
		{"Sorcerer", "Aberrant Mind", 5, "Sorcerer", "Aberrant Mind", true, "sorcery_points", "5 / Long Rest", "Sorcery Points"},
		{"Warlock", "The Hexblade", 5, "Warlock", "The Hexblade", true, "pact_slots", "2 × 3rd-level", "Pact Magic Slots"},
		{"Wizard", "Bladesinging", 5, "Wizard", "Bladesinging", true, "arcane_recovery", "Up to 3 slot levels", "Arcane Recovery"},
	}

	for _, tc := range classCases {
		c := NewCharacter()
		c.Class = tc.rawClass
		c.Subclass = tc.rawSubclass
		c.Level = tc.level
		c.ProficiencyBonus = ProficiencyBonusForLevel(tc.level)

		gotClass, gotSub, _ := c.DetectClassAndSubclass()
		if gotClass != tc.wantClass || gotSub != tc.wantSubclass {
			t.Errorf("DetectClassAndSubclass(%q, %q) = (%q, %q), want (%q, %q)",
				tc.rawClass, tc.rawSubclass, gotClass, gotSub, tc.wantClass, tc.wantSubclass)
		}
		if gotCaster := c.IsSlotSpellcaster(); gotCaster != tc.wantSlotCaster {
			t.Errorf("IsSlotSpellcaster(%q, %q) = %v, want %v", tc.rawClass, tc.rawSubclass, gotCaster, tc.wantSlotCaster)
		}

		derived := c.ComputeDerived()
		foundMetric := false
		for _, m := range derived.ClassMetrics {
			if m.Key == tc.wantMetricKey {
				foundMetric = true
				if m.Value != tc.wantMetricVal {
					t.Errorf("%s L%d metric %q = %q, want %q", tc.wantClass, tc.level, tc.wantMetricKey, m.Value, tc.wantMetricVal)
				}
			}
		}
		if !foundMetric {
			t.Errorf("%s L%d missing expected metric %q in %+v", tc.wantClass, tc.level, tc.wantMetricKey, derived.ClassMetrics)
		}

		if tc.wantResourceName != "" {
			foundRes := false
			for _, r := range derived.RecommendedResources {
				if r.Name == tc.wantResourceName {
					foundRes = true
				}
			}
			if !foundRes {
				t.Errorf("%s L%d missing expected recommended resource %q in %+v", tc.wantClass, tc.level, tc.wantResourceName, derived.RecommendedResources)
			}
		}
	}

	// Test resource validation warnings for negative, >max, Sorcery Points, and Lay on Hands
	pal := NewCharacter()
	pal.Class = "Paladin"
	pal.Level = 5
	pal.ProficiencyBonus = 3
	pal.ClassResources = []ClassResource{
		{Name: "Lay on Hands Pool", Current: "30", Max: "20"},
		{Name: "Channel Divinity", Current: "-1", Max: "1"},
	}
	warnings := ValidateCharacter(pal)
	if len(warnings) < 3 {
		t.Errorf("expected at least 3 resource warnings for Paladin, got %v", warnings)
	}
}

func TestMythWeaversURLParsingAndAPIEnvelopeImport(t *testing.T) {
	validURLs := []struct {
		input string
		want  string
	}{
		{"https://www.myth-weavers.com/sheets/?id=2530223", "2530223"},
		{"https://www.myth-weavers.com/sheets/#id=2530223", "2530223"},
		{"https://www.myth-weavers.com/sheet.html#id=2530223", "2530223"},
		{"https://www.myth-weavers.com/sheetview.php?sheetid=2530223", "2530223"},
		{"https://www.myth-weavers.com/api/sheets/2530223/data", "2530223"},
		{"https://www.myth-weavers.com/sheets/?id=23c7ad1d-98ab-4983-b173-68582f853fe6", "23c7ad1d-98ab-4983-b173-68582f853fe6"},
		{"2530223", "2530223"},
		{"  23c7ad1d-98ab-4983-b173-68582f853fe6  ", "23c7ad1d-98ab-4983-b173-68582f853fe6"},
	}
	for _, tc := range validURLs {
		got, err := ParseMythWeaversSheetID(tc.input)
		if err != nil || got != tc.want {
			t.Errorf("ParseMythWeaversSheetID(%q) = (%q, %v), want (%q, nil)", tc.input, got, err, tc.want)
		}
	}

	invalidURLs := []string{
		"",
		"   ",
		"https://example.com/sheets/?id=2530223",
		"javascript:alert(1)",
		"https://www.myth-weavers.com/sheets/",
		"https://www.myth-weavers.com/sheets/?id=not-a-valid-id",
	}
	for _, bad := range invalidURLs {
		if got, err := ParseMythWeaversSheetID(bad); err == nil {
			t.Errorf("expected error for invalid URL %q, got %q", bad, got)
		}
	}

	// Full /api/sheets/<id>/data envelope
	apiEnvelope := []byte(`{
		"data": {
			"id": "23c7ad1d-98ab-4983-b173-68582f853fe6",
			"legacy_id": 2530223,
			"name": "Ohm",
			"sheet_template": {
				"id": 12,
				"name": "Dungeons & Dragons 5e",
				"path": "dnd5e"
			},
			"sheet_data": {
				"_meta_sheet_data_version": "1",
				"class": "Monk",
				"level": "5",
				"dexterity": "18",
				"wisdom": "16",
				"hp": "40",
				"max_hp": "40"
			}
		},
		"can_view": true
	}`)
	if !IsMythWeaversJSON(apiEnvelope) {
		t.Fatal("expected IsMythWeaversJSON to return true for /api/sheets/<id>/data envelope")
	}
	c, err := FromJSON(apiEnvelope)
	if err != nil {
		t.Fatalf("FromJSON(apiEnvelope) failed: %v", err)
	}
	if c.Name != "Ohm" || c.Class != "Monk" || c.Level != 5 {
		t.Errorf("unexpected parsed character from API envelope: name=%q class=%q level=%d", c.Name, c.Class, c.Level)
	}

	// Private sheet envelope should return an error
	privateEnvelope := []byte(`{"data": null, "can_view": false}`)
	if _, err := FromJSON(privateEnvelope); err == nil {
		t.Error("expected error for private Myth-Weavers envelope")
	}

	// Non-5e Myth-Weavers template should return an error
	pfEnvelope := []byte(`{
		"data": {
			"name": "Valeros",
			"sheet_template": {"name": "Pathfinder", "path": "pf1e"},
			"sheet_data": {"_meta_sheet_data_version": "1"}
		},
		"can_view": true
	}`)
	if _, err := FromJSON(pfEnvelope); err == nil {
		t.Error("expected error for unsupported Pathfinder Myth-Weavers template")
	}
}

func TestFourSavedCharactersRacialTraitsAndFeats(t *testing.T) {
	cases := []struct {
		file             string
		wantClass        string
		wantSubclass     string
		wantRace         string
		wantBackground   string
		wantFeats        []string
		wantResources    []string
		wantFeatureNames []string
		wantIsCaster     bool
	}{
		{
			file:           "../../testdata/Dima_Brokovich.wyrmsheet.json",
			wantClass:      "Warlock",
			wantSubclass:   "The Archfey",
			wantRace:       "Human (Variant)",
			wantBackground: "Entertainer",
			wantFeats:      []string{"Eldritch Adept", "Fey Touched"},
			wantResources:  []string{"Fey Touched: Misty Step", "Fey Touched: Hex", "Pact Magic Slots", "Fey Presence"},
			wantFeatureNames: []string{
				"Eldritch Adept (Devil's Sight)",
				"Fey Touched",
				"Fey Touched: Misty Step",
				"Fey Touched: Hex",
				"By Popular Demand",
				"Fey Presence",
				"Pact Boon: Pact of the Tome",
				"Invocation: Book of Ancient Secrets",
				"Invocation: Aspect of the Moon",
				"Invocation: Far Scribe",
			},
			wantIsCaster: true,
		},
		{
			file:           "../../testdata/Frederick.wyrmsheet.json",
			wantClass:      "Cleric",
			wantSubclass:   "Life Domain",
			wantRace:       "Human (Variant)",
			wantBackground: "Sailor",
			wantFeats:      []string{"Heavy Armor Master", "Shield Master"},
			wantResources:  []string{"Channel Divinity"},
			wantFeatureNames: []string{
				"Heavy Armor Master",
				"Shield Master",
				"Ship's Passage",
				"Disciple of Life",
				"Channel Divinity: Preserve Life",
			},
			wantIsCaster: true,
		},
		{
			file:           "../../testdata/Kriegar.wyrmsheet.json",
			wantClass:      "Fighter",
			wantSubclass:   "Arcane Archer",
			wantRace:       "Elf (Eladrin)",
			wantBackground: "Urchin",
			wantFeats:      []string{"Magic Initiate"},
			wantResources:  []string{"Second Wind", "Action Surge", "Arcane Shot", "Fey Step", "Magic Initiate: Grease"},
			wantFeatureNames: []string{
				"Fey Step (Eladrin)",
				"Darkvision (60 ft)",
				"Fey Ancestry",
				"Trance",
				"City Secrets",
				"Magic Initiate",
				"Fighting Style: Archery",
				"Arcane Shot: Shadow Arrow",
				"Arcane Shot: Grasping Arrow",
				"Arcane Archer Lore: Prestidigitation",
				"Magic Initiate: Sword Burst",
				"Magic Initiate: Message",
				"Magic Initiate: Grease",
			},
			wantIsCaster: false,
		},
		{
			file:           "../../testdata/Ohm.wyrmsheet.json",
			wantClass:      "Monk",
			wantSubclass:   "Way of Shadow",
			wantRace:       "Human (Variant)",
			wantBackground: "Haunted One",
			wantFeats:      []string{"Eldritch Adept"},
			wantResources:  []string{"Ki Points"},
			wantFeatureNames: []string{
				"Eldritch Adept (Devil's Sight)",
				"Heart of Darkness",
				"Shadow Arts: Darkness",
				"Shadow Arts: Pass without Trace",
				"Flurry of Blows",
				"Stunning Strike",
				"Focused Aim",
			},
			wantIsCaster: false,
		},
	}

	for _, tc := range cases {
		raw, err := os.ReadFile(tc.file)
		if err != nil {
			t.Fatalf("failed to read %s: %v", tc.file, err)
		}
		c, err := FromJSON(raw)
		if err != nil {
			t.Fatalf("FromJSON(%s) failed: %v", tc.file, err)
		}

		// Idempotency check: running NormalizeNonCasterSpellsAndFeatures again should not duplicate resources or features
		beforeRes := len(c.ClassResources)
		beforeFeats := len(c.ClassFeatures)
		c.NormalizeNonCasterSpellsAndFeatures()
		if len(c.ClassResources) != beforeRes || len(c.ClassFeatures) != beforeFeats {
			t.Errorf("%s idempotency mismatch: resources %d->%d, features %d->%d",
				tc.file, beforeRes, len(c.ClassResources), beforeFeats, len(c.ClassFeatures))
		}

		d := c.ComputeDerived()
		if d.DetectedClass != tc.wantClass || d.DetectedSubclass != tc.wantSubclass {
			t.Errorf("%s class/subclass = (%q, %q), want (%q, %q)",
				tc.file, d.DetectedClass, d.DetectedSubclass, tc.wantClass, tc.wantSubclass)
		}
		if d.DetectedRace != tc.wantRace {
			t.Errorf("%s DetectedRace = %q, want %q", tc.file, d.DetectedRace, tc.wantRace)
		}
		if d.DetectedBackground != tc.wantBackground {
			t.Errorf("%s DetectedBackground = %q, want %q", tc.file, d.DetectedBackground, tc.wantBackground)
		}
		if len(d.DetectedFeats) != len(tc.wantFeats) {
			t.Errorf("%s DetectedFeats = %v, want %v", tc.file, d.DetectedFeats, tc.wantFeats)
		}
		if c.Spellcasting.IsCaster != tc.wantIsCaster {
			t.Errorf("%s Spellcasting.IsCaster = %v, want %v", tc.file, c.Spellcasting.IsCaster, tc.wantIsCaster)
		}

		resMap := make(map[string]bool)
		for _, r := range c.ClassResources {
			resMap[r.Name] = true
		}
		for _, wr := range tc.wantResources {
			if !resMap[wr] {
				t.Errorf("%s missing expected resource %q in %+v", tc.file, wr, c.ClassResources)
			}
		}

		featMap := make(map[string]bool)
		for _, f := range c.ClassFeatures {
			featMap[f.Name] = true
		}
		for _, wf := range tc.wantFeatureNames {
			if !featMap[wf] {
				t.Errorf("%s missing expected feature %q", tc.file, wf)
			}
		}
	}
}

func TestExtraInventoryEncumbrance(t *testing.T) {
	c := NewCharacter()
	if len(c.Inventories) != 0 {
		t.Fatalf("expected 0 inventories on new character, got %d", len(c.Inventories))
	}
	if c.TotalEquipmentWeight() != 0 {
		t.Fatalf("expected 0 weight, got %v", c.TotalEquipmentWeight())
	}

	// 0 -> 1 inventory that counts toward encumbrance.
	c.Inventories = append(c.Inventories, ExtraInventory{
		Title:                   "Backpack",
		CountsTowardEncumbrance: true,
		Items: []EquipmentItem{
			{Name: "Rope", Weight: "5"},
			{Name: "Torch", Weight: "1"},
		},
	})
	if got := c.TotalEquipmentWeight(); got != 6 {
		t.Errorf("TotalEquipmentWeight with encumbering backpack = %v, want 6", got)
	}
	if got := c.Inventories[0].InventoryTotalWeight(); got != 6 {
		t.Errorf("InventoryTotalWeight = %v, want 6", got)
	}
	d := c.ComputeDerived()
	if len(d.InventoryWeights) != 1 || d.InventoryWeights[0] != 6 {
		t.Errorf("derived InventoryWeights = %v, want [6]", d.InventoryWeights)
	}

	// Toggle encumbrance off: the inventory's weight must drop out of the total.
	c.Inventories[0].CountsTowardEncumbrance = false
	if got := c.TotalEquipmentWeight(); got != 0 {
		t.Errorf("TotalEquipmentWeight with non-encumbering backpack = %v, want 0", got)
	}
	d = c.ComputeDerived()
	if len(d.InventoryWeights) != 1 || d.InventoryWeights[0] != 6 {
		t.Errorf("derived InventoryWeights should still report raw weight, got %v", d.InventoryWeights)
	}

	// Toggle back on, add a second inventory (cart) that does not encumber,
	// and confirm only the backpack contributes.
	c.Inventories[0].CountsTowardEncumbrance = true
	c.Inventories = append(c.Inventories, ExtraInventory{
		Title:                   "Cart",
		CountsTowardEncumbrance: false,
		Currency:                Currency{GP: "25"},
		Items:                   []EquipmentItem{{Name: " Chest of coins", Weight: "10"}},
	})
	if got := c.TotalEquipmentWeight(); got != 6 {
		t.Errorf("TotalEquipmentWeight with cart excluded = %v, want 6", got)
	}

	// 1 -> 0 -> 1 boundary: removing all inventories clears derived weights.
	c.Inventories = c.Inventories[:0]
	if got := c.TotalEquipmentWeight(); got != 0 {
		t.Errorf("TotalEquipmentWeight after clearing inventories = %v, want 0", got)
	}
	d = c.ComputeDerived()
	if len(d.InventoryWeights) != 0 {
		t.Errorf("derived InventoryWeights after clearing = %v, want empty", d.InventoryWeights)
	}
	c.Inventories = append(c.Inventories, ExtraInventory{Title: "Sack", CountsTowardEncumbrance: true})
	if got := c.Inventories[0].InventoryTotalWeight(); got != 0 {
		t.Errorf("empty inventory weight = %v, want 0", got)
	}

	// JSON round-trip preserves inventories, flags, currency, and items.
	c.Inventories = append(c.Inventories, ExtraInventory{
		Title:                   "Cart",
		CountsTowardEncumbrance: false,
		Currency:                Currency{GP: "25"},
		Items:                   []EquipmentItem{{Name: "Chest of coins", Weight: "10"}},
	})
	data, err := c.ToJSON()
	if err != nil {
		t.Fatalf("ToJSON failed: %v", err)
	}
	c2, err := FromJSON(data)
	if err != nil {
		t.Fatalf("FromJSON failed: %v", err)
	}
	if len(c2.Inventories) != 2 {
		t.Fatalf("round-tripped inventories = %d, want 2", len(c2.Inventories))
	}
	if c2.Inventories[0].Title != "Sack" || !c2.Inventories[0].CountsTowardEncumbrance {
		t.Errorf("round-tripped inventory 0 = %+v", c2.Inventories[0])
	}
	if c2.Inventories[1].Title != "Cart" || c2.Inventories[1].CountsTowardEncumbrance {
		t.Errorf("round-tripped inventory 1 = %+v", c2.Inventories[1])
	}
	if c2.Inventories[1].Currency.GP != "25" {
		t.Errorf("round-tripped cart currency GP = %q, want 25", c2.Inventories[1].Currency.GP)
	}
	if got := c2.TotalEquipmentWeight(); got != 0 {
		t.Errorf("round-tripped TotalEquipmentWeight = %v, want 0 (cart excluded)", got)
	}

	// Legacy character JSON without an inventories key must load cleanly.
	legacy := []byte(`{"version":"1.0","id":"x","name":"Legacy","level":1}`)
	c3, err := FromJSON(legacy)
	if err != nil {
		t.Fatalf("FromJSON legacy failed: %v", err)
	}
	if c3.Inventories == nil {
		t.Error("expected non-nil empty inventories after legacy import")
	}
}

func TestParseHitDiceString(t *testing.T) {
	cases := []struct {
		in   string
		want []HitDicePool
	}{
		{"", nil},
		{"5d8", []HitDicePool{{Die: "d8", Current: 5, Max: 5}}},
		{"5/5d8", []HitDicePool{{Die: "d8", Current: 5, Max: 5}}},
		{"5 d10", []HitDicePool{{Die: "d10", Current: 5, Max: 5}}},
		{"5d8 / 5", []HitDicePool{{Die: "d8", Current: 5, Max: 5}}},
		{"3/5d8", []HitDicePool{{Die: "d8", Current: 3, Max: 5}}},
		{"3/5d8 / 2/3d10", []HitDicePool{{Die: "d8", Current: 3, Max: 5}, {Die: "d10", Current: 2, Max: 3}}},
		{"5d8 / 5d10", []HitDicePool{{Die: "d8", Current: 5, Max: 5}, {Die: "d10", Current: 5, Max: 5}}},
		{"1d6", []HitDicePool{{Die: "d6", Current: 1, Max: 1}}},
		{"7/9d9", []HitDicePool{{Die: "d9", Current: 7, Max: 9}}},
		{"9/7d9", []HitDicePool{{Die: "d9", Current: 7, Max: 7}}}, // current clamped to max
		{"none", nil},
	}
	for _, tc := range cases {
		got := ParseHitDiceString(tc.in)
		if len(got) != len(tc.want) {
			t.Errorf("ParseHitDiceString(%q) = %+v, want %+v", tc.in, got, tc.want)
			continue
		}
		for i := range got {
			if got[i] != tc.want[i] {
				t.Errorf("ParseHitDiceString(%q)[%d] = %+v, want %+v", tc.in, i, got[i], tc.want[i])
			}
		}
	}
}

func TestHitDiceMigrationAndRest(t *testing.T) {
	// Legacy native JSON with a free-form hitDice string migrates to pools on load.
	legacy := []byte(`{"version":"1.0","id":"hd-1","name":"Legacy","level":5,"hitDice":"5/5d8"}`)
	c, err := FromJSON(legacy)
	if err != nil {
		t.Fatalf("FromJSON failed: %v", err)
	}
	if len(c.HitDicePools) != 1 {
		t.Fatalf("expected 1 migrated pool, got %+v", c.HitDicePools)
	}
	if c.HitDicePools[0] != (HitDicePool{Die: "d8", Current: 5, Max: 5}) {
		t.Errorf("migrated pool = %+v", c.HitDicePools[0])
	}
	if c.HitDice != "5/5d8" {
		t.Errorf("legacy summary = %q, want 5/5d8", c.HitDice)
	}
	if c.TotalHitDice() != 5 {
		t.Errorf("TotalHitDice = %d, want 5", c.TotalHitDice())
	}

	// Spending decrements the pool and keeps the summary in sync.
	if !c.SpendHitDie("d8") {
		t.Error("SpendHitDie(d8) = false, want true")
	}
	if c.HitDicePools[0].Current != 4 || c.HitDice != "4/5d8" {
		t.Errorf("after spend: pool=%+v summary=%q", c.HitDicePools[0], c.HitDice)
	}
	// Exhaust the pool; further spends must fail.
	for i := 0; i < 4; i++ {
		if !c.SpendHitDie("d8") {
			t.Fatalf("SpendHitDie failed at iteration %d", i)
		}
	}
	if c.SpendHitDie("d8") {
		t.Error("SpendHitDie succeeded on an empty pool")
	}
	if c.SpendHitDie("D10") {
		t.Error("SpendHitDie on a nonexistent die size should return false")
	}

	// Long rest restores every pool to max.
	c.RestoreHitDice()
	if c.HitDicePools[0].Current != 5 || c.HitDice != "5/5d8" {
		t.Errorf("after restore: pool=%+v summary=%q", c.HitDicePools[0], c.HitDice)
	}

	// Mixed pools survive a JSON round-trip and stay normalized.
	c.HitDicePools = append(c.HitDicePools, HitDicePool{Die: "1D10", Current: 99, Max: 3})
	data, err := c.ToJSON()
	if err != nil {
		t.Fatalf("ToJSON failed: %v", err)
	}
	c2, err := FromJSON(data)
	if err != nil {
		t.Fatalf("FromJSON failed: %v", err)
	}
	if len(c2.HitDicePools) != 2 {
		t.Fatalf("round-tripped pools = %+v", c2.HitDicePools)
	}
	if c2.HitDicePools[1] != (HitDicePool{Die: "d10", Current: 3, Max: 3}) {
		t.Errorf("round-tripped mixed pool = %+v (want die normalized & current clamped)", c2.HitDicePools[1])
	}
	if c2.HitDice != "5/5d8 / 3/3d10" {
		t.Errorf("round-tripped summary = %q", c2.HitDice)
	}

	// Removing all pools clears the legacy string too (0 -> 1 -> 0 boundary).
	// (The UI clears char.hitDice alongside the pools so migration cannot
	// resurrect the old string.)
	c2.HitDicePools = nil
	c2.HitDice = ""
	c2.SyncHitDice()
	if c2.HitDice != "" {
		t.Errorf("summary after clearing pools = %q, want empty", c2.HitDice)
	}

	// Validation warns when total hit dice diverges from character level.
	warnings := ValidateCharacter(c)
	found := false
	for _, w := range warnings {
		if strings.Contains(w, "Total hit dice (8) differs from character level (5)") {
			found = true
		}
	}
	if !found {
		t.Errorf("expected level-mismatch warning, got %v", warnings)
	}
}

func TestHitDiceMythWeaversImport(t *testing.T) {
	// Myth-Weavers hit_dice strings of every legacy shape migrate to pools.
	cases := []struct {
		raw  string
		want []HitDicePool
	}{
		{"5/5d8", []HitDicePool{{Die: "d8", Current: 5, Max: 5}}},
		{"5d8", []HitDicePool{{Die: "d8", Current: 5, Max: 5}}},
		{"5 d10", []HitDicePool{{Die: "d10", Current: 5, Max: 5}}},
		{"5d8 / 5", []HitDicePool{{Die: "d8", Current: 5, Max: 5}}},
		{"3/5d8 / 2/3d10", []HitDicePool{{Die: "d8", Current: 3, Max: 5}, {Die: "d10", Current: 2, Max: 3}}},
	}
	for _, tc := range cases {
		mw := []byte(`{"name":"Test","class":"Fighter 5","level":"5","_meta_sheet_data_version":"1","hit_dice":"` + tc.raw + `"}`)
		c, err := FromJSON(mw)
		if err != nil {
			t.Fatalf("FromJSON(%q) failed: %v", tc.raw, err)
		}
		if len(c.HitDicePools) != len(tc.want) {
			t.Errorf("hit_dice %q -> pools %+v, want %+v", tc.raw, c.HitDicePools, tc.want)
			continue
		}
		for i := range tc.want {
			if c.HitDicePools[i] != tc.want[i] {
				t.Errorf("hit_dice %q pool %d = %+v, want %+v", tc.raw, i, c.HitDicePools[i], tc.want[i])
			}
		}
		// Myth-Weavers export round-trips the derived summary back out.
		out, err := c.ToMythWeaversJSON()
		if err != nil {
			t.Fatalf("ToMythWeaversJSON failed: %v", err)
		}
		var back map[string]string
		if err := json.Unmarshal(out, &back); err != nil {
			t.Fatalf("export JSON invalid: %v", err)
		}
		if back["hit_dice"] != c.HitDiceSummary() {
			t.Errorf("exported hit_dice = %q, want %q", back["hit_dice"], c.HitDiceSummary())
		}
	}
}

func TestClassLevelsSync(t *testing.T) {
	c := NewCharacter()
	if len(c.ClassLevels) != 0 {
		t.Fatalf("expected 0 class levels on new character, got %d", len(c.ClassLevels))
	}
	if c.Level != 1 {
		t.Fatalf("expected level 1, got %d", c.Level)
	}

	// Legacy mode: with no rows the free-form Level stays the source of truth.
	c.Level = 7
	c.SyncClassLevels()
	if c.Level != 7 {
		t.Errorf("legacy level changed by sync: %d", c.Level)
	}

	// Rows become the source of truth for total level & proficiency bonus.
	c.ClassLevels = []ClassLevel{{Name: "Fighter", Levels: 3}, {Name: "Rogue", Levels: 2}}
	c.SyncClassLevels()
	if c.Level != 5 {
		t.Errorf("derived level = %d, want 5", c.Level)
	}
	if c.ProficiencyBonus != 3 {
		t.Errorf("derived PB = %d, want 3", c.ProficiencyBonus)
	}
	if c.TotalClassLevels() != 5 {
		t.Errorf("TotalClassLevels = %d, want 5", c.TotalClassLevels())
	}

	// Negative and over-cap rows are clamped on sync.
	c.ClassLevels[0].Levels = -4
	c.ClassLevels[1].Levels = 25
	c.SyncClassLevels()
	if c.ClassLevels[0].Levels != 0 || c.ClassLevels[1].Levels != 20 {
		t.Errorf("clamped rows = %+v", c.ClassLevels)
	}
	if c.Level != 20 {
		t.Errorf("derived level after clamp = %d, want 20", c.Level)
	}

	// JSON round-trip preserves rows and the derived level.
	data, err := c.ToJSON()
	if err != nil {
		t.Fatalf("ToJSON failed: %v", err)
	}
	c2, err := FromJSON(data)
	if err != nil {
		t.Fatalf("FromJSON failed: %v", err)
	}
	if len(c2.ClassLevels) != 2 {
		t.Fatalf("round-tripped class levels = %+v", c2.ClassLevels)
	}
	if c2.ClassLevels[0].Name != "Fighter" || c2.ClassLevels[0].Levels != 0 {
		t.Errorf("round-tripped row 0 = %+v", c2.ClassLevels[0])
	}
	if c2.Level != 20 {
		t.Errorf("round-tripped level = %d, want 20", c2.Level)
	}

	// Removing all rows returns to legacy mode; level keeps its last derived value.
	c2.ClassLevels = nil
	c2.SyncClassLevels()
	if c2.Level != 20 {
		t.Errorf("level after clearing rows = %d, want unchanged 20", c2.Level)
	}
}

func TestClassLevelsSyncHitDicePools(t *testing.T) {
	// Empty boundary: with no rows tracked, pools stay fully manual.
	c := NewCharacter()
	c.SyncClassLevels()
	if len(c.HitDicePools) != 0 {
		t.Fatalf("expected no pools with zero rows, got %+v", c.HitDicePools)
	}

	// Known-class rows create pools with the class die size, one die per level.
	c.ClassLevels = []ClassLevel{{Name: "Fighter", Levels: 3}, {Name: "Rogue", Levels: 2}}
	c.SyncClassLevels()
	if len(c.HitDicePools) != 2 {
		t.Fatalf("expected 2 pools, got %+v", c.HitDicePools)
	}
	// New pools are ordered by ascending die size: d8 before d10.
	if c.HitDicePools[0].Die != "d8" || c.HitDicePools[0].Max != 2 || c.HitDicePools[0].Current != 2 {
		t.Errorf("pool 0 = %+v, want d8 2/2", c.HitDicePools[0])
	}
	if c.HitDicePools[1].Die != "d10" || c.HitDicePools[1].Max != 3 || c.HitDicePools[1].Current != 3 {
		t.Errorf("pool 1 = %+v, want d10 3/3", c.HitDicePools[1])
	}
	if c.HitDice != "2/2d8 / 3/3d10" {
		t.Errorf("legacy hitDice summary = %q, want %q", c.HitDice, "2/2d8 / 3/3d10")
	}

	// Rows sharing a die size sum into one pool (Fighter d10 + Paladin d10).
	// Pools for die sizes no longer covered by any row (the Rogue d8 from the
	// previous step) are left untouched as manual pools.
	c.ClassLevels = []ClassLevel{{Name: "Fighter", Levels: 3}, {Name: "Paladin", Levels: 2}}
	c.SyncClassLevels()
	if len(c.HitDicePools) != 2 {
		t.Fatalf("expected stale d8 pool to survive plus one d10 pool, got %+v", c.HitDicePools)
	}
	if c.HitDicePools[0].Die != "d8" || c.HitDicePools[0].Max != 2 || c.HitDicePools[0].Current != 2 {
		t.Errorf("stale d8 pool = %+v, want untouched 2/2", c.HitDicePools[0])
	}
	if c.HitDicePools[1].Die != "d10" || c.HitDicePools[1].Max != 5 || c.HitDicePools[1].Current != 5 {
		t.Errorf("summed pool = %+v, want d10 5/5", c.HitDicePools[1])
	}

	// Class names match case-insensitively and tolerate surrounding whitespace.
	c.ClassLevels = []ClassLevel{{Name: "  fighter ", Levels: 1}}
	c.SyncClassLevels()
	if len(c.HitDicePools) != 2 || c.HitDicePools[1].Die != "d10" || c.HitDicePools[1].Max != 1 {
		t.Errorf("case-insensitive row = %+v, want d10 pool resized to 1/1", c.HitDicePools)
	}

	// Unknown class rows never create pools.
	c.ClassLevels = []ClassLevel{{Name: "Blood Hunter", Levels: 3}}
	c.HitDicePools = nil
	c.SyncClassLevels()
	if len(c.HitDicePools) != 0 {
		t.Errorf("unknown class created pools: %+v", c.HitDicePools)
	}

	// Spent dice are preserved across resizes.
	c.ClassLevels = []ClassLevel{{Name: "Barbarian", Levels: 2}}
	c.SyncClassLevels()
	if len(c.HitDicePools) != 1 || c.HitDicePools[0].Die != "d12" || c.HitDicePools[0].Max != 2 {
		t.Fatalf("barbarian pool = %+v, want d12 2/2", c.HitDicePools)
	}
	if !c.SpendHitDie("d12") {
		t.Fatalf("SpendHitDie(d12) failed on %+v", c.HitDicePools)
	}
	if c.HitDicePools[0].Current != 1 {
		t.Fatalf("after spend = %+v, want current 1", c.HitDicePools)
	}
	c.ClassLevels[0].Levels = 4
	c.SyncClassLevels()
	if c.HitDicePools[0].Max != 4 || c.HitDicePools[0].Current != 3 {
		t.Errorf("resized pool = %+v, want d12 3/4 (1 spent)", c.HitDicePools)
	}

	// Zero-level rows shrink the pool to zero without dropping it.
	c.ClassLevels[0].Levels = 0
	c.SyncClassLevels()
	if c.HitDicePools[0].Max != 0 || c.HitDicePools[0].Current != 0 {
		t.Errorf("zeroed pool = %+v, want d12 0/0", c.HitDicePools)
	}

	// Pools for die sizes not covered by any tracked row are left untouched.
	c.HitDicePools = []HitDicePool{{Die: "d4", Current: 2, Max: 2}}
	c.ClassLevels = []ClassLevel{{Name: "Wizard", Levels: 1}}
	c.SyncClassLevels()
	if len(c.HitDicePools) != 2 {
		t.Fatalf("expected manual d4 pool to survive, got %+v", c.HitDicePools)
	}
	if c.HitDicePools[0].Die != "d4" || c.HitDicePools[0].Max != 2 || c.HitDicePools[0].Current != 2 {
		t.Errorf("manual d4 pool was modified: %+v", c.HitDicePools[0])
	}
	if c.HitDicePools[1].Die != "d6" || c.HitDicePools[1].Max != 1 || c.HitDicePools[1].Current != 1 {
		t.Errorf("wizard pool = %+v, want d6 1/1", c.HitDicePools[1])
	}

	// Legacy mode: clearing all rows leaves the pools untouched.
	c.ClassLevels = nil
	c.SyncClassLevels()
	if len(c.HitDicePools) != 2 {
		t.Fatalf("pools changed after clearing rows: %+v", c.HitDicePools)
	}

	// JSON round-trip preserves the synced pools.
	data, err := c.ToJSON()
	if err != nil {
		t.Fatalf("ToJSON failed: %v", err)
	}
	c2, err := FromJSON(data)
	if err != nil {
		t.Fatalf("FromJSON failed: %v", err)
	}
	if len(c2.HitDicePools) != 2 {
		t.Fatalf("round-tripped pools = %+v", c2.HitDicePools)
	}
	if c2.HitDicePools[0].Die != "d4" || c2.HitDicePools[1].Die != "d6" {
		t.Errorf("round-tripped pool order/dies = %+v", c2.HitDicePools)
	}
	if c2.HitDice != c.HitDice {
		t.Errorf("round-tripped hitDice summary = %q, want %q", c2.HitDice, c.HitDice)
	}
}
