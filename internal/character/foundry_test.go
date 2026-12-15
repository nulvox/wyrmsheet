package character

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

const fixtureFoundry = `{
 "name":"Fixture","type":"character","img":"worlds/fixture/private.webp",
 "system":{
   "abilities":{"str":{"value":14,"proficient":1}},"skills":{"ath":{"value":2}},
   "attributes":{"hp":{"value":11,"max":20,"temp":2},"death":{"success":1,"failure":0},"spellcasting":"wis","ac":{"override":15},"movement":{"speeds":{"walk":35}}},
   "details":{"alignment":"Neutral","biography":{"value":"<p>One &amp; two</p>","public":"Other view"}},
   "currency":{"gp":19},"spells":{"spell1":{"value":1,"override":3}},
   "traits":{"languages":{"value":["common"],"custom":"Cant"}},"unknown":{"must":"remain"}
 },
 "items":[
   {"_id":"Class00000000001","name":"Cleric","type":"class","system":{"levels":3,"hd":{"denomination":"d8","spent":1},"advancement":[{"id":"keep"}]}},
   {"_id":"Pack000000000001","name":"Pack","type":"container","system":{"quantity":1,"weight":{"value":2,"units":"lb"}}},
   {"_id":"Loot000000000001","name":"Torch","type":"loot","system":{"container":"Pack000000000001","quantity":3,"weight":{"value":1,"units":"lb"}}},
   {"_id":"Spell00000000001","name":"Bless","type":"spell","system":{"level":1,"prepared":1,"method":"spell","activities":{"keep":{"type":"save"}}}},
   {"_id":"Feat000000000001","name":"Gift","type":"feat","system":{"description":{"value":"<p>Rules</p>"}}}
 ],
 "effects":[{"name":"Keep"}],"prototypeToken":{"texture":{"src":"token.webp"}},
 "ownership":{"default":0},"flags":{"fixture":{"secret":"keep local"}},
 "_stats":{"systemId":"dnd5e","systemVersion":"6.1.2","coreVersion":"14.371"}
}`

func decodeFoundryFixture(t *testing.T, data []byte) any {
	t.Helper()
	var v any
	if err := json.Unmarshal(data, &v); err != nil {
		t.Fatal(err)
	}
	return v
}

func TestFoundryProjectionAndLosslessUneditedExport(t *testing.T) {
	c, err := FromJSON([]byte(fixtureFoundry))
	if err != nil {
		t.Fatal(err)
	}
	if c.Name != "Fixture" || c.Level != 3 || c.Class != "Cleric" || c.HP != "11" || c.MaxHP != "20" ||
		c.Speed != "35" || c.ArmorClass != "15" || c.CampaignNotes != "One & two" || c.Portrait != "" ||
		!c.Abilities[0].SaveProficient || !c.Skills[3].Expertise || c.Currency.GP != "19" ||
		c.Spellcasting.CastingAbility != "wisdom" || c.Spellcasting.Levels[1].Spells[0] != "Bless" ||
		len(c.Equipment) != 0 || len(c.Inventories) != 1 || c.Inventories[0].Title != "Pack" ||
		len(c.Inventories[0].Items) != 1 || c.Inventories[0].Items[0].Weight != "3" ||
		len(c.HitDicePools) != 1 || c.HitDicePools[0].Current != 2 {
		t.Fatalf("wrong projection: %s %s %d, hp %s, speed %s, notes %q, gear %+v", c.Name, c.Class, c.Level, c.HP, c.Speed, c.CampaignNotes, c.Equipment)
	}
	out, err := c.ToFoundryJSON()
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(decodeFoundryFixture(t, []byte(fixtureFoundry)), decodeFoundryFixture(t, out)) {
		t.Fatal("unedited round-trip changed Actor fields")
	}

	// Native persistence and an ordinary edit should preserve unmodeled Actor state.
	c.HP = "17"
	c.CampaignNotes = "<script>not markup</script>"
	c.Inventories[0].Items[0].Weight = "6"
	c.Spellcasting.Levels[1].Spells = append(c.Spellcasting.Levels[1].Spells, "Cure Wounds")
	native, err := c.ToJSON()
	if err != nil {
		t.Fatal(err)
	}
	c, err = FromJSON(native)
	if err != nil {
		t.Fatal(err)
	}
	out, err = c.ToFoundryJSON()
	if err != nil {
		t.Fatal(err)
	}
	m, err := readFoundryObject(out)
	if err != nil {
		t.Fatal(err)
	}
	if foundryText(foundryGet(m, "system", "attributes", "hp", "value")) != "17" ||
		foundryText(foundryGet(m, "system", "details", "biography", "value")) != "<p>&lt;script&gt;not markup&lt;/script&gt;</p>" ||
		foundryGet(m, "system", "unknown", "must") != "remain" || foundryGet(m, "flags", "fixture", "secret") != "keep local" {
		t.Fatal("editable or preserved fields did not round-trip")
	}
	items := foundryArray(m["items"])
	if len(items) != 6 || foundryText(foundryGet(asFoundryObject(items[2]), "system", "weight", "value")) != "2" ||
		foundryGet(asFoundryObject(items[3]), "system", "activities", "keep", "type") != "save" ||
		asFoundryObject(items[5])["name"] != "Cure Wounds" {
		t.Fatal("embedded item properties did not survive edits")
	}
}

func TestFoundryRejectsAnotherSystemAndExportsNativeSheets(t *testing.T) {
	bad := []byte(`{"name":"Other","type":"character","_stats":{"systemId":"pf2e"},"system":{},"items":[]}`)
	if _, err := FromJSON(bad); err == nil {
		t.Fatal("unsupported Foundry system was swallowed as native JSON")
	}
	c := NewCharacter()
	c.Name = "Native Druid"
	c.Class = "Druid"
	c.Level = 3
	c.HP = "20"
	out, err := c.ToFoundryJSON()
	if err != nil {
		t.Fatal(err)
	}
	m, err := FromJSON(out)
	if err != nil || m.Name != c.Name || m.Level != 3 || m.HP != "20" {
		t.Fatalf("native export did not project back: %v", err)
	}
}

func TestFoundryLocalExports(t *testing.T) {
	dir := os.Getenv("WYRMSHEET_FOUNDRY_FIXTURES")
	if dir == "" {
		t.Skip("set WYRMSHEET_FOUNDRY_FIXTURES to an optional local directory of Foundry exports")
	}
	paths, err := filepath.Glob(filepath.Join(dir, "fvtt-Actor-*.json"))
	if err != nil || len(paths) == 0 {
		t.Fatalf("no Actor exports found in %s", dir)
	}
	for i, p := range paths {
		p := p
		t.Run(filepath.Base(p), func(t *testing.T) {
			data, err := os.ReadFile(p)
			if err != nil {
				t.Fatal(err)
			}
			c, err := FromJSON(data)
			if err != nil {
				t.Fatal(err)
			}
			out, err := c.ToFoundryJSON()
			if err != nil {
				t.Fatal(err)
			}
			want, got := decodeFoundryFixture(t, data), decodeFoundryFixture(t, out)
			if !reflect.DeepEqual(want, got) {
				a, b := asFoundryObject(want), asFoundryObject(got)
				for key, v := range a {
					if !reflect.DeepEqual(v, b[key]) {
						t.Errorf("fixture %d changed key %q in unedited round trip", i, key)
					}
				}
				for key := range b {
					if !ownFoundryTest(a, key) {
						t.Errorf("fixture %d added key %q", i, key)
					}
				}
			}
		})
	}
}

func ownFoundryTest(m foundryObject, k string) bool { _, ok := m[k]; return ok }
