package character

import (
	"os"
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
