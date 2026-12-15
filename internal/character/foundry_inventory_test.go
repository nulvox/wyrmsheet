package character

import (
	"encoding/json"
	"reflect"
	"testing"
)

const nestedFoundryInventory = `{
 "name":"Inventory fixture","type":"character","system":{},
 "items":[
   {"_id":"Outer00000000001","name":"Pack","type":"container","system":{"weight":{"value":2,"units":"lb"},"currency":{"gp":11},"properties":["identified","weightlessContents"],"capacity":{"type":"weight","value":30}}},
   {"_id":"Inner00000000001","name":"Pouch","type":"container","system":{"weight":{"value":1,"units":"lb"},"container":"Outer00000000001","currency":{"sp":5}}},
   {"_id":"Twin000000000001","name":"Pack","type":"container","system":{"weight":{"value":4,"units":"lb"},"currency":{"cp":1}}},
   {"_id":"Loot000000000001","name":"Gloves","type":"loot","system":{"container":"Inner00000000001","quantity":2,"weight":{"value":3,"units":"lb"}}},
   {"_id":"Loot000000000002","name":"Rope","type":"loot","system":{"container":"Twin000000000001","weight":{"value":5,"units":"lb"}}},
   {"_id":"Loot000000000003","name":"Lantern","type":"loot","system":{"weight":{"value":3,"units":"lb"}}},
   {"_id":"Loot000000000004","name":"Bread","type":"loot","system":{"weight":{"value":1,"units":"kg"}}}
 ]
}`

func itemByName(t *testing.T, data []byte, name string) foundryObject {
	t.Helper()
	m, err := readFoundryObject(data)
	if err != nil {
		t.Fatal(err)
	}
	for _, raw := range foundryArray(m["items"]) {
		item := asFoundryObject(raw)
		if item["name"] == name {
			return item
		}
	}
	t.Fatalf("Foundry Item %q was not found", name)
	return nil
}

func TestFoundryNestedInventoryProjection(t *testing.T) {
	c, err := FromJSON([]byte(nestedFoundryInventory))
	if err != nil {
		t.Fatal(err)
	}
	if len(c.Equipment) != 2 || len(c.Inventories) != 3 {
		t.Fatalf("wrong inventory partition: %+v / %+v", c.Equipment, c.Inventories)
	}
	outer, inner, twin := c.Inventories[0], c.Inventories[1], c.Inventories[2]
	if outer.Title != "Pack" || outer.Currency.GP != "11" || outer.CountsTowardEncumbrance ||
		inner.FoundryParentID != outer.FoundryID || inner.Currency.SP != "5" ||
		len(inner.Items) != 1 || inner.Items[0].Name != "Gloves" || inner.Items[0].Weight != "6" ||
		twin.Title != "Pack" || twin.FoundryID == outer.FoundryID || twin.Items[0].Name != "Rope" {
		t.Fatalf("wrong container lookup: %+v %+v %+v", outer, inner, twin)
	}
	if w := c.TotalEquipmentWeight(); w != 16.2 {
		t.Fatalf("want root gear plus carried shells and contents, but not contents nested in a weightless pack: %g", w)
	}
	before, err := c.ToFoundryJSON()
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(decodeFoundryFixture(t, []byte(nestedFoundryInventory)), decodeFoundryFixture(t, before)) {
		t.Fatal("unedited nested inventory round-trip was not lossless")
	}

	// Move the existing item (same ID) to a different container, then change a coin setting
	// and make the outer container count without replacing its other native properties.
	row := c.Inventories[1].Items[0]
	c.Inventories[1].Items = nil
	c.Inventories[2].Items = append(c.Inventories[2].Items, row)
	c.Inventories[0].CountsTowardEncumbrance = true
	c.Inventories[0].Currency.GP = "14"
	c.Inventories[1].Title = "Coin Pouch"
	updated, err := c.ToFoundryJSON()
	if err != nil {
		t.Fatal(err)
	}
	gloves := itemByName(t, updated, "Gloves")
	if foundryItemID(gloves) != row.FoundryID || foundryGet(gloves, "system", "container") != twin.FoundryID ||
		foundryInt(foundryGet(gloves, "system", "quantity")) != 2 {
		t.Fatal("moving gear did not preserve the item ID and its native quantity")
	}
	m, err := readFoundryObject(updated)
	if err != nil {
		t.Fatal(err)
	}
	opened := asFoundryObject(foundryArray(m["items"])[0])
	if foundryInt(foundryGet(opened, "system", "currency", "gp")) != 14 ||
		!reflect.DeepEqual(foundryStringList(foundryGet(opened, "system", "properties")), []string{"identified"}) ||
		foundryInt(foundryGet(opened, "system", "capacity", "value")) != 30 {
		t.Fatalf("native container settings were not preserved: %+v", opened)
	}
	c2, err := FromJSON(updated)
	if err != nil {
		t.Fatal(err)
	}
	if c2.Inventories[1].Title != "Coin Pouch" || len(c2.Inventories[1].Items) != 0 ||
		len(c2.Inventories[2].Items) != 2 || c2.TotalEquipmentWeight() != 23.2 {
		t.Fatal("modified nested inventory did not re-import correctly")
	}
}

func TestFoundryNativeInventoriesUseContainerItemsAndReferences(t *testing.T) {
	c := NewCharacter()
	c.Name = "Inventor"
	c.Equipment = []EquipmentItem{{Name: "Lantern", Weight: "2"}}
	c.Inventories = []ExtraInventory{
		{Title: "Pack", CountsTowardEncumbrance: true, ContainerWeight: "2", Items: []EquipmentItem{{Name: "Rope", Weight: "5"}}},
		{Title: "Cart", CountsTowardEncumbrance: false, Currency: Currency{GP: "25"}, Items: []EquipmentItem{{Name: "Cargo", Weight: "40"}}},
		{Title: "Empty Chest", CountsTowardEncumbrance: false},
	}
	data, err := c.ToFoundryJSON()
	if err != nil {
		t.Fatal(err)
	}
	for _, pair := range []struct{ box, item string }{{"Pack", "Rope"}, {"Cart", "Cargo"}} {
		b, i := itemByName(t, data, pair.box), itemByName(t, data, pair.item)
		if b["type"] != "container" || foundryGet(i, "system", "container") != foundryItemID(b) {
			t.Fatalf("expected a real Foundry container and child link for %s", pair.box)
		}
	}
	c2, err := FromJSON(data)
	if err != nil {
		t.Fatal(err)
	}
	if len(c2.Inventories) != 3 || c2.Inventories[1].Currency.GP != "25" || c2.Inventories[1].CountsTowardEncumbrance ||
		len(c2.Inventories[2].Items) != 0 || c2.TotalEquipmentWeight() != 9 {
		t.Fatalf("native inventories did not survive round-trip: %+v, %g", c2.Inventories, c2.TotalEquipmentWeight())
	}
}

func TestFoundryLegacyFlattenedSheetMigratesWithoutLosingEdits(t *testing.T) {
	c := NewCharacter()
	c.Name = "Old sheet"
	c.RawFoundry = json.RawMessage(nestedFoundryInventory)
	c.Equipment = []EquipmentItem{
		{FoundryID: "Outer00000000001", Name: "Pack", Weight: "2"},
		{FoundryID: "Loot000000000001", Name: "Renamed Gloves", Location: "Pouch", Weight: "7"},
		{Name: "Handmade entry", Location: "Mine", Weight: "2"},
	}
	c.Inventories = []ExtraInventory{{Title: "My independent stash", Items: []EquipmentItem{{Name: "Keep me"}}}}
	raw, err := c.ToJSON()
	if err != nil {
		t.Fatal(err)
	}
	migrated, err := FromJSON(raw)
	if err != nil {
		t.Fatal(err)
	}
	if len(migrated.Equipment) != 1 || migrated.Equipment[0].Name != "Handmade entry" ||
		len(migrated.Inventories) != 4 || migrated.Inventories[0].Title != "My independent stash" ||
		migrated.Inventories[2].Items[0].Name != "Renamed Gloves" || migrated.Inventories[2].Items[0].Weight != "7" ||
		migrated.Inventories[2].Items[0].Location != "" {
		t.Fatalf("legacy migration lost user edits: %+v / %+v", migrated.Equipment, migrated.Inventories)
	}
	raw, err = migrated.ToJSON()
	if err != nil {
		t.Fatal(err)
	}
	again, err := FromJSON(raw)
	if err != nil || len(again.Inventories) != 4 {
		t.Fatal("migration ran again on a normalized sheet")
	}
}
