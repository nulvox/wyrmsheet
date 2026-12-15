package main

import (
	"encoding/json"
	"errors"
	"syscall/js"

	"wyrmsheet/internal/character"
)

var errMissingArg = errors.New("missing required argument")

func errorResult(err error) string {
	result := map[string]string{"error": err.Error()}
	out, _ := json.Marshal(result)
	return string(out)
}

func toJSArray(strs []string) []any {
	result := make([]any, len(strs))
	for i, s := range strs {
		result[i] = s
	}
	return result
}

func buildEnvelope(c *character.Character, sourceFormat string) (string, error) {
	c.SyncExpandedSections()
	warnings := character.ValidateCharacter(c)
	data, err := c.ToJSON()
	if err != nil {
		return "", err
	}
	result := map[string]any{
		"character":    string(data),
		"warnings":     toJSArray(warnings),
		"usage":        c.OptionalSectionUsage(),
		"computed":     c.ComputeDerived(),
		"sourceFormat": sourceFormat,
	}
	out, err := json.Marshal(result)
	if err != nil {
		return "", err
	}
	return string(out), nil
}

func createCharacter() js.Func {
	return js.FuncOf(func(_ js.Value, _ []js.Value) any {
		c := character.NewCharacter()
		env, err := buildEnvelope(c, "wyrmsheet")
		if err != nil {
			return errorResult(err)
		}
		return env
	})
}

func updateCharacter() js.Func {
	return js.FuncOf(func(_ js.Value, args []js.Value) any {
		if len(args) < 1 {
			return errorResult(errMissingArg)
		}
		c, err := character.FromJSON([]byte(args[0].String()))
		if err != nil {
			return errorResult(err)
		}
		env, err := buildEnvelope(c, "wyrmsheet")
		if err != nil {
			return errorResult(err)
		}
		return env
	})
}

func importCharacter() js.Func {
	return js.FuncOf(func(_ js.Value, args []js.Value) any {
		if len(args) < 1 {
			return errorResult(errMissingArg)
		}
		rawBytes := []byte(args[0].String())
		format := "wyrmsheet"
		if character.IsFoundryJSON(rawBytes) {
			format = "foundry"
		} else if character.IsMythWeaversJSON(rawBytes) {
			format = "mythweavers"
		}
		c, err := character.FromJSON(rawBytes)
		if err != nil {
			return errorResult(err)
		}
		env, err := buildEnvelope(c, format)
		if err != nil {
			return errorResult(err)
		}
		return env
	})
}

func exportCharacter() js.Func {
	return js.FuncOf(func(_ js.Value, args []js.Value) any {
		if len(args) < 1 {
			return errorResult(errMissingArg)
		}
		c, err := character.FromJSON([]byte(args[0].String()))
		if err != nil {
			return errorResult(err)
		}
		format := "wyrmsheet"
		if len(args) >= 2 && args[1].Type() == js.TypeString && args[1].String() != "" {
			format = args[1].String()
		}
		var data []byte
		if format == "mythweavers" {
			data, err = c.ToMythWeaversJSON()
		} else if format == "foundry" {
			data, err = c.ToFoundryJSON()
		} else {
			data, err = json.MarshalIndent(c, "", "  ")
		}
		if err != nil {
			return errorResult(err)
		}
		return string(data)
	})
}

func validateCharacterJS() js.Func {
	return js.FuncOf(func(_ js.Value, args []js.Value) any {
		if len(args) < 1 {
			return errorResult(errMissingArg)
		}
		c, err := character.FromJSON([]byte(args[0].String()))
		if err != nil {
			return errorResult(err)
		}
		warnings := character.ValidateCharacter(c)
		out, _ := json.Marshal(warnings)
		return string(out)
	})
}

func normalizeClassFeaturesJS() js.Func {
	return js.FuncOf(func(_ js.Value, args []js.Value) any {
		if len(args) < 1 {
			return errorResult(errMissingArg)
		}
		c, err := character.FromJSON([]byte(args[0].String()))
		if err != nil {
			return errorResult(err)
		}
		c.NormalizeNonCasterSpellsAndFeatures()
		env, err := buildEnvelope(c, "wyrmsheet")
		if err != nil {
			return errorResult(err)
		}
		return env
	})
}

func parseMythWeaversURLJS() js.Func {
	return js.FuncOf(func(_ js.Value, args []js.Value) any {
		if len(args) < 1 {
			return errorResult(errMissingArg)
		}
		id, err := character.ParseMythWeaversSheetID(args[0].String())
		if err != nil {
			return errorResult(err)
		}
		res := map[string]string{
			"sheetId": id,
			"apiUrl":  "https://www.myth-weavers.com/api/sheets/" + id + "/data",
		}
		out, _ := json.Marshal(res)
		return string(out)
	})
}

func main() {
	js.Global().Set("createCharacter", createCharacter())
	js.Global().Set("updateCharacter", updateCharacter())
	js.Global().Set("importCharacter", importCharacter())
	js.Global().Set("exportCharacter", exportCharacter())
	js.Global().Set("validateCharacter", validateCharacterJS())
	js.Global().Set("normalizeClassFeatures", normalizeClassFeaturesJS())
	js.Global().Set("parseMythWeaversURL", parseMythWeaversURLJS())
	js.Global().Get("console").Call("log", "Wyrmsheet WASM loaded")

	select {}
}
