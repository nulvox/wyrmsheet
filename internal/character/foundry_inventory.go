package character

import (
	"math"
	"slices"
	"strconv"
	"strings"
)

const foundryInventoryProjection = 1

func isFoundryContainer(item foundryObject) bool {
	return item["type"] == "container" || item["type"] == "backpack"
}

func isFoundryGear(item foundryObject) bool {
	switch item["type"] {
	case "equipment", "consumable", "loot", "tool", "weapon":
		return true
	default:
		return false
	}
}

func foundryWeightFactor(system foundryObject) float64 {
	if foundryText(foundryGet(system, "weight", "units")) == "kg" {
		return 2.2046226218
	}
	return 1
}

func foundryInventoryWeight(system foundryObject) string {
	weight := foundryText(foundryGet(system, "weight", "value"))
	if weight == "" {
		weight = foundryText(system["weight"])
	}
	n, err := strconv.ParseFloat(weight, 64)
	if err != nil || math.IsNaN(n) || math.IsInf(n, 0) {
		return weight
	}
	quantity := max(1, foundryInt(system["quantity"]))
	return foundryText(math.Round(n*float64(quantity)*foundryWeightFactor(system)*1e6) / 1e6)
}

func setFoundryInventoryWeight(item foundryObject, value string) bool {
	w, ok := foundryNumeric(value)
	if !ok || value == "" {
		return false
	}
	base, err := strconv.ParseFloat(foundryText(w), 64)
	if err != nil || base < 0 {
		return false
	}
	sys := asFoundryObject(item["system"])
	n := base / (float64(max(1, foundryInt(sys["quantity"]))) * foundryWeightFactor(sys))
	if asFoundryObject(sys["weight"]) != nil {
		foundrySet(item, n, "system", "weight", "value")
	} else {
		foundrySet(item, n, "system", "weight")
	}
	return true
}

func foundryCurrency(system foundryObject) Currency {
	coins := asFoundryObject(system["currency"])
	read := func(key string) string {
		n := foundryText(coins[key])
		if n == "0" {
			return ""
		}
		return n
	}
	return Currency{CP: read("cp"), SP: read("sp"), EP: read("ep"), GP: read("gp"), PP: read("pp")}
}

func setFoundryCurrency(item foundryObject, before, now Currency) bool {
	changed := false
	for _, coin := range []struct{ key, old, next string }{
		{"cp", before.CP, now.CP}, {"sp", before.SP, now.SP}, {"ep", before.EP, now.EP},
		{"gp", before.GP, now.GP}, {"pp", before.PP, now.PP},
	} {
		if coin.old == coin.next {
			continue
		}
		raw := coin.next
		if strings.TrimSpace(raw) == "" {
			raw = "0"
		}
		if n, ok := foundryInteger(raw); ok && n >= 0 {
			foundrySet(item, n, "system", "currency", coin.key)
			changed = true
		}
	}
	return changed
}

func foundryWeightless(system foundryObject) bool {
	return slices.Contains(foundryStringList(system["properties"]), "weightlessContents") ||
		foundryGet(system, "capacity", "weightless") == true
}

func setFoundryWeightless(item foundryObject, weightless bool) {
	sys := asFoundryObject(item["system"])
	// Preserve unrelated native properties in their original order.
	props := make([]any, 0)
	for _, p := range foundryArray(sys["properties"]) {
		if p != "weightlessContents" {
			props = append(props, p)
		}
	}
	if weightless {
		props = append(props, "weightlessContents")
	}
	foundrySet(item, props, "system", "properties")
	if foundryGet(sys, "capacity", "weightless") != nil {
		foundrySet(item, weightless, "system", "capacity", "weightless")
	}
}

// projectFoundryInventories keeps the primary list separate from every container,
// including empty ones. The shell belongs to its own Wyrmsheet group, while
// weight calculation counts that shell in its containing inventory.
func projectFoundryInventories(c *Character, items []any) {
	c.FoundryInventoryVersion = foundryInventoryProjection
	boxes := make(map[string]int)
	for _, raw := range items {
		it := asFoundryObject(raw)
		id := foundryItemID(it)
		if !isFoundryContainer(it) || id == "" {
			continue
		}
		sys := asFoundryObject(it["system"])
		boxes[id] = len(c.Inventories)
		c.Inventories = append(c.Inventories, ExtraInventory{
			Title: foundryText(it["name"]), FoundryID: id,
			FoundryParentID: foundryText(sys["container"]), ContainerWeight: foundryInventoryWeight(sys),
			CountsTowardEncumbrance: !foundryWeightless(sys), Currency: foundryCurrency(sys),
			Items: []EquipmentItem{},
		})
	}
	for _, raw := range items {
		item := asFoundryObject(raw)
		if !isFoundryGear(item) {
			continue
		}
		sys := asFoundryObject(item["system"])
		row := EquipmentItem{Name: foundryText(item["name"]), FoundryID: foundryItemID(item), Weight: foundryInventoryWeight(sys)}
		if idx, ok := boxes[foundryText(sys["container"])]; ok {
			c.Inventories[idx].Items = append(c.Inventories[idx].Items, row)
		} else {
			c.Equipment = append(c.Equipment, row)
		}
	}
}

type inventoryPlacement struct {
	row       EquipmentItem
	container string
}

// migrateFlatFoundryInventories upgrades sheets saved by the first Foundry PR.
// Relocate only existing ID-linked gear rows, retaining local edits and native
// inventory lists. A projection marker prevents repeating it after local deletion.
func migrateFlatFoundryInventories(c *Character) {
	if len(c.RawFoundry) == 0 || c.FoundryInventoryVersion != 0 {
		return
	}
	data, err := readFoundryObject(c.RawFoundry)
	if err != nil {
		return
	}
	c.FoundryInventoryVersion = foundryInventoryProjection
	var source Character
	projectFoundryInventories(&source, foundryArray(data["items"]))
	if len(source.Inventories) == 0 {
		return
	}
	boxes := make(map[string]int)
	placements := make(map[string]inventoryPlacement)
	for i := range source.Inventories {
		box := &source.Inventories[i]
		boxes[box.FoundryID] = i
		for _, row := range box.Items {
			if row.FoundryID != "" {
				placements[row.FoundryID] = inventoryPlacement{row: row, container: box.FoundryID}
			}
		}
		box.Items = []EquipmentItem{}
	}
	var loose []EquipmentItem
	for _, row := range c.Equipment {
		if idx, ok := boxes[row.FoundryID]; ok {
			source.Inventories[idx].Title = row.Name
			source.Inventories[idx].ContainerWeight = row.Weight
		} else if placement, ok := placements[row.FoundryID]; ok {
			idx := boxes[placement.container]
			if row.Location == source.Inventories[idx].Title {
				row.Location = ""
			}
			source.Inventories[idx].Items = append(source.Inventories[idx].Items, row)
		} else {
			loose = append(loose, row)
		}
	}
	if loose == nil {
		loose = []EquipmentItem{}
	}
	c.Equipment = loose
	c.Inventories = append(c.Inventories, source.Inventories...)
}

// applyFoundryInventories saves native containers first so every new item
// can reference its stable generated parent ID. The raw Actor still owns
// fields that Wyrmsheet doesn't represent, including capacity and sorting.
func applyFoundryInventories(c, before *Character, byID map[string]foundryObject, appendItem func(foundryObject)) bool {
	changed := false
	previousBoxes := make(map[string]ExtraInventory)
	previousRows := make(map[string]inventoryPlacement)
	for _, row := range before.Equipment {
		if row.FoundryID != "" {
			previousRows[row.FoundryID] = inventoryPlacement{row: row}
		}
	}
	for _, inv := range before.Inventories {
		previousBoxes[inv.FoundryID] = inv
		for _, row := range inv.Items {
			if row.FoundryID != "" {
				previousRows[row.FoundryID] = inventoryPlacement{row: row, container: inv.FoundryID}
			}
		}
	}

	// IDs are allocated per export for newly created lists. Foundry retains them
	// in the Actor JSON, and live sync rebinds those IDs after a successful write.
	newIDs := make(map[string]string)
	boxItems := make([]foundryObject, len(c.Inventories))
	for i, inv := range c.Inventories {
		if existing := byID[inv.FoundryID]; isFoundryContainer(existing) {
			boxItems[i] = existing
			newIDs[inv.FoundryID] = inv.FoundryID
			continue
		}
		if strings.TrimSpace(inv.Title) == "" && len(inv.Items) == 0 && !inv.Currency.IsUsed() && inv.ContainerWeight == "" {
			continue
		}
		title := strings.TrimSpace(inv.Title)
		if title == "" {
			title = "Inventory"
		}
		it := newFoundryItem(title, "container", foundryObject{"quantity": 1, "weight": map[string]any{"value": 0, "units": "lb"}})
		boxItems[i] = it
		if inv.FoundryID != "" {
			newIDs[inv.FoundryID] = foundryItemID(it)
		}
		appendItem(it)
		changed = true
	}

	saveRow := func(row EquipmentItem, parentID string) {
		if strings.TrimSpace(row.Name) == "" {
			return
		}
		if it := byID[row.FoundryID]; isFoundryGear(it) {
			if it["type"] != "weapon" && it["name"] != row.Name {
				it["name"] = row.Name
				changed = true
			}
			prev := previousRows[row.FoundryID]
			if prev.container != parentID {
				var dest any
				if parentID != "" {
					dest = parentID
				}
				foundrySet(it, dest, "system", "container")
				changed = true
			}
			if prev.row.Weight != row.Weight && setFoundryInventoryWeight(it, row.Weight) {
				changed = true
			}
			return
		}
		// ID-less native rows and rows copied as standalone sheets create new items.
		sys := foundryObject{"quantity": 1, "weight": map[string]any{"value": 0, "units": "lb"}}
		if parentID != "" {
			sys["container"] = parentID
		}
		it := newFoundryItem(row.Name, "loot", sys)
		setFoundryInventoryWeight(it, row.Weight)
		appendItem(it)
		changed = true
	}

	for _, row := range c.Equipment {
		saveRow(row, "")
	}
	for i, inv := range c.Inventories {
		it := boxItems[i]
		if it == nil {
			continue
		}
		id := foundryItemID(it)
		old, existing := previousBoxes[id]
		if strings.TrimSpace(inv.Title) != "" && foundryText(it["name"]) != inv.Title {
			it["name"] = inv.Title
			changed = true
		}
		if (!existing || old.CountsTowardEncumbrance != inv.CountsTowardEncumbrance) &&
			foundryWeightless(asFoundryObject(it["system"])) == inv.CountsTowardEncumbrance {
			setFoundryWeightless(it, !inv.CountsTowardEncumbrance)
			changed = true
		}
		if old.Currency != inv.Currency && setFoundryCurrency(it, old.Currency, inv.Currency) {
			changed = true
		}
		if old.ContainerWeight != inv.ContainerWeight && setFoundryInventoryWeight(it, inv.ContainerWeight) {
			changed = true
		}
		if (!existing || old.FoundryParentID != inv.FoundryParentID) && inv.FoundryParentID != "" {
			if parent := newIDs[inv.FoundryParentID]; parent != "" && parent != id {
				foundrySet(it, parent, "system", "container")
				changed = true
			}
		}
		for _, row := range inv.Items {
			saveRow(row, id)
		}
	}
	return changed
}
