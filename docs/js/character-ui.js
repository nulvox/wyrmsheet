"use strict";

var CharacterUI = (function () {
    // Track sections temporarily opened by the user in this session before they type into them.
    // Keyed by char.id -> { sectionKey: true }
    var sessionOpened = {};
    // Track feature filter & editing state per character
    var featureFilterState = {};
    var editingFeatures = {};

    var CLASS_RESOURCE_PRESETS = [
        { name: "Ki Points", current: "5", max: "5", recharge: "Short Rest", die: "1d6", saveDC: "14", notes: "Flurry of Blows, Patient Defense, Step of the Wind, Stunning Strike" },
        { name: "Rage", current: "3", max: "3", recharge: "Long Rest", die: "+2", notes: "+2 melee STR damage, physical resistance" },
        { name: "Bardic Inspiration", current: "3", max: "3", recharge: "Short Rest", die: "1d8", notes: "Bonus Action inspiration die" },
        { name: "Channel Divinity", current: "1", max: "1", recharge: "Short Rest", notes: "Cleric / Paladin sacred channel" },
        { name: "Wild Shape", current: "2", max: "2", recharge: "Short Rest", notes: "Druid beast transformation" },
        { name: "Action Surge", current: "1", max: "1", recharge: "Short Rest", notes: "Fighter extra action" },
        { name: "Second Wind", current: "1", max: "1", recharge: "Short Rest", die: "1d10+5", notes: "Fighter Bonus Action self-heal" },
        { name: "Arcane Shot", current: "2", max: "2", recharge: "Short Rest", die: "2d6", saveDC: "14", notes: "Arcane Archer magical arrow options" },
        { name: "Superiority Dice", current: "4", max: "4", recharge: "Short Rest", die: "1d8", notes: "Battle Master maneuvers" },
        { name: "Lay on Hands Pool", current: "25", max: "25", recharge: "Long Rest", notes: "5 × Paladin level healing pool" },
        { name: "Sorcery Points", current: "5", max: "5", recharge: "Long Rest", notes: "Font of Magic & Metamagic" },
        { name: "Pact Magic Slots", current: "2", max: "2", recharge: "Short Rest", die: "3rd level", notes: "Warlock Pact Magic slots" },
        { name: "Fey Presence", current: "1", max: "1", recharge: "Short Rest", saveDC: "14", notes: "Archfey Warlock 10-ft cube charm/fear" },
        { name: "Fey Step", current: "1", max: "1", recharge: "Short Rest", notes: "Eladrin Bonus Action 30-ft teleport" },
        { name: "Fey Touched: Misty Step", current: "1", max: "1", recharge: "Long Rest", notes: "Fey Touched feat 1/LR free cast" },
        { name: "Fey Touched: 1st-Level Spell", current: "1", max: "1", recharge: "Long Rest", notes: "Fey Touched feat 1/LR free cast" },
        { name: "Luck Points", current: "3", max: "3", recharge: "Long Rest", notes: "Lucky feat d20 rerolls" },
        { name: "Arcane Recovery", current: "1", max: "1", recharge: "Long Rest", notes: "Wizard slot recovery on short rest" },
        { name: "Flash of Genius", current: "3", max: "3", recharge: "Long Rest", notes: "Artificer Reaction +INT mod to check/save" }
    ];

    var OPTIONAL_SECTION_META = [
        { key: "deity", label: "Deity / Patron" },
        { key: "experience_points", label: "Experience Points (XP)" },
        { key: "death_saves", label: "Death Saves" },
        { key: "class_resources", label: "Class Features & Resources (Ki, Rage, Sorcery…)" },
        { key: "spellcasting", label: "Spellcasting & Spellbook" },
        { key: "spellbook_notes", label: "Tome / Grimoire / Scrolls" },
        { key: "companion_inventory", label: "Companion / Mount / Cart" },
        { key: "personality", label: "Personality, Ideals, Bonds & Flaws" },
        { key: "quests_statblock", label: "Quests & Statblock" },
        { key: "campaign_notes", label: "Campaign & Session Notes" },
        { key: "private_notes", label: "Private Notes" }
    ];

    function markOpened(charId, key, val) {
        if (!sessionOpened[charId]) {
            sessionOpened[charId] = {};
        }
        if (val) {
            sessionOpened[charId][key] = true;
        } else {
            delete sessionOpened[charId][key];
        }
    }

    function isOpened(charId, key) {
        return !!(sessionOpened[charId] && sessionOpened[charId][key]);
    }

    function isSectionActive(char, meta, key) {
        var used = !!(meta && meta.usage && meta.usage[key]);
        return used || isOpened(char.id, key);
    }

    function isSectionExpanded(char, key) {
        return !!(char.expandedSections && char.expandedSections[key]);
    }

    function toggleSection(char, container, key) {
        if (!char.expandedSections) char.expandedSections = {};
        var next = !char.expandedSections[key];
        char.expandedSections[key] = next;
        if (!next) {
            // If collapsing an empty section, remove its temporary session-open flag so it hides cleanly
            markOpened(char.id, key, false);
        }
        var meta = saveCharacter(char);
        renderCharacterSheetInto(char, container, meta);
    }

    function activateOptionalSection(char, container, key) {
        if (!char.expandedSections) char.expandedSections = {};
        char.expandedSections[key] = true;
        markOpened(char.id, key, true);
        if (key === "spellcasting") {
            char.spellcasting.isCaster = true;
            if (!char.expandedSections["spell_level_0"]) {
                char.expandedSections["spell_level_0"] = true;
                markOpened(char.id, "spell_level_0", true);
            }
        }
        var meta = saveCharacter(char);
        if (key === "class_resources" && (!char.classResources || char.classResources.length === 0) && (!char.classFeatures || char.classFeatures.length === 0)) {
            if (meta && meta.computed && meta.computed.detectedClass) {
                sync5eCatalogToCharacter(char, container, meta);
                return;
            }
        }
        renderCharacterSheetInto(char, container, meta);
    }

    function saveCharacter(char) {
        var jsonStr = JSON.stringify(char);
        var result = updateCharacter(jsonStr);
        var parsed = JSON.parse(result);
        if (parsed.error) {
            console.error("updateCharacter error:", parsed.error);
            return null;
        }
        var updated = JSON.parse(parsed.character);
        Object.assign(char, updated);
        characters[char.id] = char;
        Storage.saveCharacter(char);
        updateLiveComputedDOM(char, parsed);
        return parsed;
    }

    function updateLiveComputedDOM(char, meta) {
        if (!meta || !meta.computed) return;
        var root = document.querySelector('[data-char-root="' + char.id + '"]');
        if (!root) return;

        var pbBadge = root.querySelector('[data-computed="proficiency-bonus"]');
        if (pbBadge) {
            pbBadge.textContent = "+" + meta.computed.proficiencyBonus;
        }

        var ppInput = root.querySelector('[data-computed="passive-perception"]');
        if (ppInput && document.activeElement !== ppInput && !char.passivePerception) {
            ppInput.placeholder = String(meta.computed.passivePerception);
        }

        var weightBadge = root.querySelector('[data-computed="total-weight"]');
        if (weightBadge) {
            weightBadge.textContent = meta.computed.totalWeight + " / " + meta.computed.maxCarryWeight + " lbs";
        }

        (meta.computed.inventoryWeights || []).forEach(function (w, i) {
            var el = root.querySelector('[data-inv-weight="' + i + '"]');
            if (el) el.textContent = w + " lbs";
        });

        Object.keys(meta.computed.abilityMods || {}).forEach(function (k) {
            var el = root.querySelector('[data-ability-mod="' + k + '"]');
            if (el) el.textContent = meta.computed.abilityMods[k];
        });

        Object.keys(meta.computed.saveMods || {}).forEach(function (k) {
            var el = root.querySelector('[data-save-mod="' + k + '"]');
            if (el) el.textContent = meta.computed.saveMods[k];
        });

        Object.keys(meta.computed.skillMods || {}).forEach(function (k) {
            var el = root.querySelector('[data-skill-mod="' + k + '"]');
            if (el) el.textContent = meta.computed.skillMods[k];
        });

        (meta.computed.classMetrics || []).forEach(function (m) {
            var el = root.querySelector('[data-class-metric="' + m.key + '"]');
            if (el) el.textContent = m.value;
        });

        renderWarningsBanner(root, meta.warnings || []);
    }

    function renderWarningsBanner(root, warnings) {
        var box = root.querySelector(".warnings-box");
        if (!box) return;
        box.innerHTML = "";
        if (!warnings || warnings.length === 0) {
            box.style.display = "none";
            return;
        }
        box.style.display = "";
        var ul = document.createElement("ul");
        warnings.forEach(function (w) {
            var li = document.createElement("li");
            li.textContent = w;
            ul.appendChild(li);
        });
        box.appendChild(ul);
    }

    function createFieldGroup(label, value, placeholder, onChange, opts) {
        opts = opts || {};
        var wrap = document.createElement("div");
        wrap.className = "field-group" + (opts.className ? " " + opts.className : "");

        var lbl = document.createElement("label");
        lbl.textContent = label;
        wrap.appendChild(lbl);

        var input;
        if (opts.options) {
            // Dropdown mode: render a <select> instead of a free-form input.
            input = document.createElement("select");
            if (opts.placeholder) {
                var emptyOpt = document.createElement("option");
                emptyOpt.value = "";
                emptyOpt.textContent = opts.placeholder;
                input.appendChild(emptyOpt);
            }
            var groups = new Map();
            opts.options.forEach(function (option) {
                var spec = typeof option === "string" ? { value: option, label: option } : option;
                var o = document.createElement("option");
                o.value = spec.value;
                o.textContent = spec.label;
                var parent = input;
                if (spec.group) {
                    if (!groups.has(spec.group)) {
                        var group = document.createElement("optgroup");
                        group.label = spec.group;
                        groups.set(spec.group, group);
                        input.appendChild(group);
                    }
                    parent = groups.get(spec.group);
                }
                parent.appendChild(o);
            });
            if (opts.ariaLabel) input.setAttribute("aria-label", opts.ariaLabel);
            input.value = value !== undefined && value !== null ? value : "";
            input.addEventListener("change", function () {
                onChange(input.value);
            });
        } else {
            input = document.createElement("input");
            input.type = opts.type || "text";
            if (opts.min !== undefined) input.min = opts.min;
            if (opts.max !== undefined) input.max = opts.max;
            input.value = value !== undefined && value !== null ? value : "";
            input.placeholder = placeholder || "";
            if (opts.dataComputed) {
                input.setAttribute("data-computed", opts.dataComputed);
            }
            input.addEventListener("input", function () {
                onChange(input.value);
            });
        }
        wrap.appendChild(input);
        return wrap;
    }

    function buildCollapsibleSection(char, container, key, title, summaryText, isUsed, renderBodyFn) {
        var expanded = isSectionExpanded(char, key);
        var section = document.createElement("section");
        section.className = "sheet-section conditional-section" + (expanded ? " expanded" : " collapsed") + (isUsed ? " is-used" : " is-empty");
        section.setAttribute("data-section-key", key);

        var header = document.createElement("div");
        header.className = "section-header-bar";

        var toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "section-collapse-toggle";
        toggleBtn.setAttribute("aria-expanded", expanded ? "true" : "false");

        var chevron = document.createElement("span");
        chevron.className = "chevron";
        chevron.textContent = expanded ? "\u25be" : "\u25b8";
        toggleBtn.appendChild(chevron);

        var h2 = document.createElement("h2");
        h2.textContent = title;
        toggleBtn.appendChild(h2);

        if (summaryText) {
            var badge = document.createElement("span");
            badge.className = "section-summary-badge";
            badge.textContent = summaryText;
            toggleBtn.appendChild(badge);
        }

        toggleBtn.addEventListener("click", function () {
            toggleSection(char, container, key);
        });

        header.appendChild(toggleBtn);
        section.appendChild(header);

        // Extraneous/class-specific fields are ONLY rendered & visible if expanded!
        if (expanded) {
            var body = document.createElement("div");
            body.className = "section-body";
            renderBodyFn(body);
            section.appendChild(body);
        }

        container.appendChild(section);
    }

    // Downscale an image data URL so embedded portraits stay small in JSON,
    // localStorage, and share links. Images already at or below maxDim are
    // kept as-is when the original payload is smaller than the re-encode.
    function downscaleImage(dataUrl, maxDim, callback) {
        var img = new Image();
        img.onload = function () {
            var w = img.naturalWidth, h = img.naturalHeight;
            if (!w || !h) {
                callback(dataUrl);
                return;
            }
            var scale = Math.min(1, maxDim / Math.max(w, h));
            var cw = Math.max(1, Math.round(w * scale));
            var ch = Math.max(1, Math.round(h * scale));
            var canvas = document.createElement("canvas");
            canvas.width = cw;
            canvas.height = ch;
            var ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, cw, ch);
            var out;
            try {
                out = canvas.toDataURL("image/png");
            } catch (e) {
                out = dataUrl;
            }
            if (dataUrl.length <= out.length && dataUrl.length < 65536) {
                out = dataUrl;
            }
            callback(out);
        };
        img.onerror = function () {
            callback(dataUrl);
        };
        img.src = dataUrl;
    }

    // Portrait widget for the identity section: pick an image file, embed it
    // as a base64 data URL on char.portrait, or remove it.
    function createPortraitWidget(char) {
        var wrap = document.createElement("div");
        wrap.className = "portrait-widget";

        var img = document.createElement("img");
        img.className = "portrait-img";
        img.alt = "Character portrait";

        var fileInput = document.createElement("input");
        fileInput.type = "file";
        fileInput.accept = "image/*";
        fileInput.className = "portrait-file-input";
        fileInput.tabIndex = -1;
        fileInput.setAttribute("aria-hidden", "true");

        var actions = document.createElement("div");
        actions.className = "portrait-actions";

        var setBtn = document.createElement("button");
        setBtn.type = "button";
        setBtn.className = "btn btn-small";

        var removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "btn btn-small btn-danger";
        removeBtn.textContent = "Remove Portrait";

        var hint = document.createElement("span");
        hint.className = "portrait-hint";
        hint.textContent = "Embedded in the sheet JSON as base64; downscaled to 256px.";

        function refresh() {
            if (char.portrait) {
                img.src = char.portrait;
                img.style.display = "";
                setBtn.textContent = "Change Portrait";
                removeBtn.style.display = "";
            } else {
                img.src = "";
                img.style.display = "none";
                setBtn.textContent = "Set Portrait";
                removeBtn.style.display = "none";
            }
        }

        setBtn.addEventListener("click", function () {
            fileInput.click();
        });

        fileInput.addEventListener("change", function () {
            var file = fileInput.files && fileInput.files[0];
            fileInput.value = "";
            if (!file) return;
            if (!file.type || file.type.indexOf("image/") !== 0) {
                if (typeof Share !== "undefined" && Share.showToast) {
                    Share.showToast("Portrait must be an image file.");
                }
                return;
            }
            var reader = new FileReader();
            reader.onload = function (e) {
                downscaleImage(e.target.result, 256, function (dataUrl) {
                    char.portrait = dataUrl;
                    refresh();
                    saveCharacter(char);
                    if (typeof Share !== "undefined" && Share.showToast) {
                        Share.showToast("Portrait updated");
                    }
                });
            };
            reader.onerror = function () {
                if (typeof Share !== "undefined" && Share.showToast) {
                    Share.showToast("Could not read the selected image.");
                }
            };
            reader.readAsDataURL(file);
        });

        removeBtn.addEventListener("click", function () {
            char.portrait = "";
            refresh();
            saveCharacter(char);
        });

        actions.appendChild(setBtn);
        actions.appendChild(removeBtn);
        actions.appendChild(hint);

        wrap.appendChild(img);
        wrap.appendChild(actions);

        refresh();
        return wrap;
    }

    function renderIdentitySection(char, container, meta) {
        var section = document.createElement("section");
        section.className = "sheet-section identity-section";

        section.appendChild(createPortraitWidget(char));

        var topRow = document.createElement("div");
        topRow.className = "identity-grid";

        var nameField = createFieldGroup("Character Name", char.name, "Character Name", function (v) {
            char.name = v;
            TabManager.renameTab(char.id, char.name || "Unnamed");
            saveCharacter(char);
        }, { className: "field-name" });

        var classField = createFieldGroup("Class", char.class, "e.g. Monk, Warlock, Fighter", function (v) {
            char.class = v;
            saveCharacter(char);
        }, { className: "field-class" });
        if (typeof ClassCatalogData !== "undefined" && ClassCatalogData.classes) {
            var classListId = "class-datalist-" + char.id;
            var classDl = document.createElement("datalist");
            classDl.id = classListId;
            Object.keys(ClassCatalogData.classes).sort().forEach(function (cName) {
                var opt = document.createElement("option");
                opt.value = cName;
                classDl.appendChild(opt);
            });
            classField.querySelector("input").setAttribute("list", classListId);
            classField.appendChild(classDl);
        }

        var detectedCls = (meta && meta.computed && meta.computed.detectedClass) || "";
        var detectedSub = (meta && meta.computed && meta.computed.detectedSubclass) || "";
        var subTitle = (meta && meta.computed && meta.computed.subclassTitle) || "Subclass / Specialization";
        // When the class is known from the catalog, offer the official
        // subclasses as a dropdown instead of a free-form write-in.
        var subOptions = null;
        if (detectedCls && typeof ClassCatalogData !== "undefined" && ClassCatalogData.classes[detectedCls]) {
            subOptions = (ClassCatalogData.classes[detectedCls].subclasses || []).map(function (sc) {
                return sc.name;
            });
            var currentSubVal = char.subclass || detectedSub || "";
            if (currentSubVal && subOptions.indexOf(currentSubVal) === -1) {
                // Preserve custom/homebrew subclass values as a selectable option.
                subOptions = [currentSubVal].concat(subOptions);
            }
        }
        var subField = createFieldGroup(
            subTitle,
            char.subclass || detectedSub,
            detectedCls ? ("Choose " + subTitle + "…") : "e.g. Way of Shadow",
            function (v) {
                char.subclass = v;
                saveCharacter(char);
            },
            { className: "field-subclass", options: subOptions, placeholder: "— None —" }
        );

        var levelField = createFieldGroup("Level", char.level, "1", function (v) {
            var n = parseInt(v, 10);
            if (!isNaN(n)) {
                char.level = n;
                char.proficiencyBonus = Math.max(2, 2 + Math.floor((Math.min(20, Math.max(1, n)) - 1) / 4));
                saveCharacter(char);
            }
        }, { type: "number", min: 1, max: 20, className: "field-level" });
        if ((char.classLevels || []).length > 0) {
            // With class-level rows tracked, total level is derived from them.
            var lvlInput = levelField.querySelector("input");
            lvlInput.disabled = true;
            lvlInput.title = "Derived from the Class Levels bar (sum of class levels)";
        }

        var raceField = createFieldGroup("Race / Species", char.race, "e.g. Human (Variant), Elf (Eladrin)", function (v) {
            char.race = v;
            saveCharacter(char);
        });
        if (typeof ClassCatalogData !== "undefined" && ClassCatalogData.races) {
            var raceListId = "race-datalist-" + char.id;
            var raceDl = document.createElement("datalist");
            raceDl.id = raceListId;
            Object.keys(ClassCatalogData.races).sort().forEach(function (rName) {
                var opt = document.createElement("option");
                opt.value = rName;
                raceDl.appendChild(opt);
            });
            raceField.querySelector("input").setAttribute("list", raceListId);
            raceField.appendChild(raceDl);
        }

        var bgField = createFieldGroup("Background", char.background, "e.g. Entertainer, Sailor, Urchin", function (v) {
            char.background = v;
            saveCharacter(char);
        });
        if (typeof ClassCatalogData !== "undefined" && ClassCatalogData.backgrounds) {
            var bgListId = "bg-datalist-" + char.id;
            var bgDl = document.createElement("datalist");
            bgDl.id = bgListId;
            Object.keys(ClassCatalogData.backgrounds).sort().forEach(function (bName) {
                var opt = document.createElement("option");
                opt.value = bName;
                bgDl.appendChild(opt);
            });
            bgField.querySelector("input").setAttribute("list", bgListId);
            bgField.appendChild(bgDl);
        }

        var alignField = createFieldGroup("Alignment", char.alignment, "e.g. NG", function (v) {
            char.alignment = v;
            saveCharacter(char);
        });

        var playerField = createFieldGroup("Player", char.player, "Player Name", function (v) {
            char.player = v;
            saveCharacter(char);
        });

        var campaignField = createFieldGroup("Campaign", char.campaign, "Campaign / Table", function (v) {
            char.campaign = v;
            saveCharacter(char);
        });

        topRow.appendChild(nameField);
        topRow.appendChild(classField);
        topRow.appendChild(subField);
        topRow.appendChild(levelField);
        topRow.appendChild(raceField);
        topRow.appendChild(bgField);
        topRow.appendChild(alignField);
        topRow.appendChild(playerField);
        topRow.appendChild(campaignField);

        var themeField = createFieldGroup("Theme", Theme.sheetChoice(char), "", function (v) {
            char.theme = v;
            saveCharacter(char);
            Theme.applySheetTheme(container, char);
            Theme.updateCharacterSheets(char);
        }, { className: "field-theme", ariaLabel: "Sheet theme", options: Theme.sheetOptions() });
        topRow.appendChild(themeField);

        // Extraneous identity fields: Deity/Patron and XP — only shown inside header if active AND expanded
        if (isSectionActive(char, meta, "deity") && isSectionExpanded(char, "deity")) {
            var deityWrap = createFieldGroup("Deity / Patron", char.deity, "Deity or Patron", function (v) {
                char.deity = v;
                saveCharacter(char);
            }, { className: "field-optional-inline" });
            var hideDeityBtn = document.createElement("button");
            hideDeityBtn.type = "button";
            hideDeityBtn.className = "inline-collapse-btn";
            hideDeityBtn.title = "Collapse Deity / Patron field";
            hideDeityBtn.textContent = "\u25be";
            hideDeityBtn.addEventListener("click", function () {
                toggleSection(char, container, "deity");
            });
            deityWrap.querySelector("label").appendChild(hideDeityBtn);
            topRow.appendChild(deityWrap);
        }

        if (isSectionActive(char, meta, "experience_points") && isSectionExpanded(char, "experience_points")) {
            var xpWrap = createFieldGroup("Experience Points", char.experiencePoints, "0 XP", function (v) {
                char.experiencePoints = v;
                saveCharacter(char);
            }, { className: "field-optional-inline" });
            var hideXpBtn = document.createElement("button");
            hideXpBtn.type = "button";
            hideXpBtn.className = "inline-collapse-btn";
            hideXpBtn.title = "Collapse XP field";
            hideXpBtn.textContent = "\u25be";
            hideXpBtn.addEventListener("click", function () {
                toggleSection(char, container, "experience_points");
            });
            xpWrap.querySelector("label").appendChild(hideXpBtn);
            topRow.appendChild(xpWrap);
        }

        section.appendChild(topRow);

        // If Deity or XP has data (is used) but is currently collapsed, show a tiny expand pill right on the identity card
        var collapsedPills = document.createElement("div");
        collapsedPills.className = "collapsed-inline-pills";
        if (isSectionActive(char, meta, "deity") && !isSectionExpanded(char, "deity")) {
            var dPill = document.createElement("button");
            dPill.type = "button";
            dPill.className = "pill-btn pill-used";
            dPill.textContent = "\u25b8 Deity / Patron: " + (char.deity || "empty");
            dPill.addEventListener("click", function () { toggleSection(char, container, "deity"); });
            collapsedPills.appendChild(dPill);
        }
        if (isSectionActive(char, meta, "experience_points") && !isSectionExpanded(char, "experience_points")) {
            var xPill = document.createElement("button");
            xPill.type = "button";
            xPill.className = "pill-btn pill-used";
            xPill.textContent = "\u25b8 XP: " + (char.experiencePoints || "empty");
            xPill.addEventListener("click", function () { toggleSection(char, container, "experience_points"); });
            collapsedPills.appendChild(xPill);
        }
        if (collapsedPills.childNodes.length > 0) {
            section.appendChild(collapsedPills);
        }

        container.appendChild(section);
    }

    function renderVitalsSection(char, container, meta) {
        var section = document.createElement("section");
        section.className = "sheet-section vitals-section";

        var vitalsGrid = document.createElement("div");
        vitalsGrid.className = "vitals-grid";

        vitalsGrid.appendChild(createFieldGroup("Armor Class", char.armorClass, "10", function (v) {
            char.armorClass = v;
            saveCharacter(char);
        }, { className: "vital-card" }));

        vitalsGrid.appendChild(createFieldGroup("Initiative", char.initiative, meta.computed.abilityMods["dexterity"] || "+0", function (v) {
            char.initiative = v;
            saveCharacter(char);
        }, { className: "vital-card" }));

        vitalsGrid.appendChild(createFieldGroup("Speed", char.speed, "30", function (v) {
            char.speed = v;
            saveCharacter(char);
        }, { className: "vital-card" }));

        vitalsGrid.appendChild(createFieldGroup("Current HP", char.hp, "0", function (v) {
            char.hp = v;
            saveCharacter(char);
        }, { className: "vital-card vital-hp" }));

        vitalsGrid.appendChild(createFieldGroup("Max HP", char.maxHp, "0", function (v) {
            char.maxHp = v;
            saveCharacter(char);
        }, { className: "vital-card vital-hp" }));

        vitalsGrid.appendChild(createFieldGroup("Temp HP", char.tempHp, "0", function (v) {
            char.tempHp = v;
            saveCharacter(char);
        }, { className: "vital-card" }));

        // Proficiency Bonus card
        var pbWrap = document.createElement("div");
        pbWrap.className = "field-group vital-card";
        var pbLabel = document.createElement("label");
        pbLabel.textContent = "Prof. Bonus";
        pbWrap.appendChild(pbLabel);
        var pbInput = document.createElement("input");
        pbInput.type = "number";
        pbInput.min = "1";
        pbInput.max = "10";
        pbInput.value = char.proficiencyBonus || meta.computed.proficiencyBonus;
        pbInput.addEventListener("input", function () {
            var n = parseInt(pbInput.value, 10);
            if (!isNaN(n) && n > 0) {
                char.proficiencyBonus = n;
                saveCharacter(char);
            }
        });
        pbWrap.appendChild(pbInput);
        vitalsGrid.appendChild(pbWrap);

        vitalsGrid.appendChild(createFieldGroup(
            "Passive Perc.",
            char.passivePerception,
            String(meta.computed.passivePerception),
            function (v) {
                char.passivePerception = v;
                saveCharacter(char);
            },
            { className: "vital-card", dataComputed: "passive-perception" }
        ));

        section.appendChild(vitalsGrid);
        // Class levels bar (multiclass tracking) sits above the hit dice bar.
        section.appendChild(renderClassLevelsBar(char, container));
        // Hit dice tracker lives below the grid as a full-width bar (like the
        // death saves bar) so its pool rows never overflow a 100px vitals track.
        section.appendChild(renderHitDiceBar(char, container));

        // Conditional Death Saves tracker (only visible if used & expanded)
        if (isSectionActive(char, meta, "death_saves")) {
            if (isSectionExpanded(char, "death_saves")) {
                var dsRow = document.createElement("div");
                dsRow.className = "death-saves-bar";

                var dsTitle = document.createElement("span");
                dsTitle.className = "death-saves-title";
                dsTitle.textContent = "Death Saving Throws";
                dsRow.appendChild(dsTitle);

                ["Successes", "Failures"].forEach(function (kind) {
                    var prop = kind.toLowerCase();
                    var group = document.createElement("div");
                    group.className = "death-save-group";
                    var lbl = document.createElement("span");
                    lbl.textContent = kind + ":";
                    group.appendChild(lbl);

                    for (var i = 1; i <= 3; i++) {
                        (function (pipIndex) {
                            var pip = document.createElement("button");
                            pip.type = "button";
                            var active = (char.deathSaves && char.deathSaves[prop] >= pipIndex);
                            pip.className = "death-pip " + prop + (active ? " checked" : "");
                            pip.textContent = active ? "\u25cf" : "\u25cb";
                            pip.addEventListener("click", function () {
                                if (!char.deathSaves) char.deathSaves = { successes: 0, failures: 0 };
                                char.deathSaves[prop] = (char.deathSaves[prop] === pipIndex) ? pipIndex - 1 : pipIndex;
                                var newMeta = saveCharacter(char);
                                renderCharacterSheetInto(char, container, newMeta);
                            });
                            group.appendChild(pip);
                        })(i);
                    }
                    dsRow.appendChild(group);
                });

                var collapseDsBtn = document.createElement("button");
                collapseDsBtn.type = "button";
                collapseDsBtn.className = "btn btn-small";
                collapseDsBtn.textContent = "Hide";
                collapseDsBtn.addEventListener("click", function () {
                    toggleSection(char, container, "death_saves");
                });
                dsRow.appendChild(collapseDsBtn);
                section.appendChild(dsRow);
            } else {
                var dsPill = document.createElement("button");
                dsPill.type = "button";
                dsPill.className = "pill-btn pill-used";
                dsPill.textContent = "\u25b8 Death Saves (" + (char.deathSaves.successes || 0) + "S / " + (char.deathSaves.failures || 0) + "F)";
                dsPill.addEventListener("click", function () {
                    toggleSection(char, container, "death_saves");
                });
                section.appendChild(dsPill);
            }
        }

        container.appendChild(section);
    }

    function renderAbilitiesAndSkills(char, container, meta) {
        var twoCol = document.createElement("div");
        twoCol.className = "core-columns";

        // Left column: Ability Scores & Saving Throws
        var abilSection = document.createElement("section");
        abilSection.className = "sheet-section abilities-section";
        var abilHeading = document.createElement("h2");
        abilHeading.textContent = "Ability Scores & Saves";
        abilSection.appendChild(abilHeading);

        var abilGrid = document.createElement("div");
        abilGrid.className = "abilities-grid";

        char.abilities.forEach(function (ab, idx) {
            var card = document.createElement("div");
            card.className = "ability-card";

            var header = document.createElement("div");
            header.className = "ability-header";
            header.textContent = ab.label;
            card.appendChild(header);

            var modBadge = document.createElement("div");
            modBadge.className = "ability-mod-badge";
            modBadge.setAttribute("data-ability-mod", ab.key);
            modBadge.textContent = meta.computed.abilityMods[ab.key] || "+0";
            card.appendChild(modBadge);

            var scoreRow = document.createElement("div");
            scoreRow.className = "ability-score-row";
            var scoreInput = document.createElement("input");
            scoreInput.type = "number";
            scoreInput.min = "1";
            scoreInput.max = "30";
            scoreInput.className = "ability-score-input";
            scoreInput.value = ab.score;
            scoreInput.title = ab.label + " Score";
            scoreInput.addEventListener("input", function () {
                var val = parseInt(scoreInput.value, 10);
                if (!isNaN(val)) {
                    char.abilities[idx].score = val;
                    char.abilities[idx].modOverride = "";
                    saveCharacter(char);
                }
            });
            scoreRow.appendChild(scoreInput);
            card.appendChild(scoreRow);

            var saveRow = document.createElement("div");
            saveRow.className = "ability-save-row";

            var saveCheck = document.createElement("input");
            saveCheck.type = "checkbox";
            saveCheck.checked = !!ab.saveProficient;
            saveCheck.title = ab.label + " Saving Throw Proficient";
            saveCheck.addEventListener("change", function () {
                char.abilities[idx].saveProficient = saveCheck.checked;
                char.abilities[idx].saveOverride = "";
                saveCharacter(char);
            });

            var saveLabel = document.createElement("span");
            saveLabel.className = "save-label";
            saveLabel.textContent = "Save";

            var saveVal = document.createElement("input");
            saveVal.type = "text";
            saveVal.className = "save-override-input";
            saveVal.setAttribute("data-save-mod", ab.key);
            saveVal.value = ab.saveOverride || meta.computed.saveMods[ab.key] || "+0";
            saveVal.title = "Save modifier (edit to override, clear to auto-calc)";
            saveVal.addEventListener("input", function () {
                char.abilities[idx].saveOverride = saveVal.value.trim();
                saveCharacter(char);
            });

            saveRow.appendChild(saveCheck);
            saveRow.appendChild(saveLabel);
            saveRow.appendChild(saveVal);
            card.appendChild(saveRow);

            abilGrid.appendChild(card);
        });

        abilSection.appendChild(abilGrid);
        twoCol.appendChild(abilSection);

        // Right column: 18 Skills
        var skillsSection = document.createElement("section");
        skillsSection.className = "sheet-section skills-section";
        var skillsHeading = document.createElement("h2");
        skillsHeading.textContent = "Skills";
        skillsSection.appendChild(skillsHeading);

        var skillsList = document.createElement("div");
        skillsList.className = "skills-table";

        var abilAbbrMap = {
            strength: "STR",
            dexterity: "DEX",
            constitution: "CON",
            intelligence: "INT",
            wisdom: "WIS",
            charisma: "CHA"
        };

        char.skills.forEach(function (sk, idx) {
            var row = document.createElement("div");
            row.className = "skill-line" + (sk.proficient ? " proficient" : "") + (sk.expertise ? " expertise" : "");

            var profCheck = document.createElement("input");
            profCheck.type = "checkbox";
            profCheck.checked = !!sk.proficient;
            profCheck.title = "Proficient in " + sk.name;
            profCheck.addEventListener("change", function () {
                char.skills[idx].proficient = profCheck.checked;
                if (!profCheck.checked) {
                    char.skills[idx].expertise = false;
                }
                char.skills[idx].modOverride = "";
                var newMeta = saveCharacter(char);
                renderCharacterSheetInto(char, container, newMeta);
            });

            var expBtn = document.createElement("button");
            expBtn.type = "button";
            expBtn.className = "skill-exp-toggle" + (sk.expertise ? " active" : "");
            expBtn.textContent = "2\u00d7";
            expBtn.title = "Toggle Expertise (double proficiency)";
            expBtn.addEventListener("click", function () {
                char.skills[idx].expertise = !char.skills[idx].expertise;
                if (char.skills[idx].expertise) {
                    char.skills[idx].proficient = true;
                }
                char.skills[idx].modOverride = "";
                var newMeta = saveCharacter(char);
                renderCharacterSheetInto(char, container, newMeta);
            });

            var nameSpan = document.createElement("span");
            nameSpan.className = "skill-name-label";
            nameSpan.textContent = sk.name;

            var abilTag = document.createElement("span");
            abilTag.className = "skill-ability-tag";
            abilTag.textContent = abilAbbrMap[sk.ability] || sk.ability;

            var modInput = document.createElement("input");
            modInput.type = "text";
            modInput.className = "skill-mod-input";
            modInput.value = sk.modOverride || meta.computed.skillMods[sk.key] || "+0";
            modInput.title = "Skill modifier (type to override, clear to auto-calculate)";
            modInput.addEventListener("input", function () {
                char.skills[idx].modOverride = modInput.value.trim();
                saveCharacter(char);
            });

            row.appendChild(profCheck);
            row.appendChild(expBtn);
            row.appendChild(nameSpan);
            row.appendChild(abilTag);
            row.appendChild(modInput);
            skillsList.appendChild(row);
        });

        skillsSection.appendChild(skillsList);
        twoCol.appendChild(skillsSection);

        container.appendChild(twoCol);
    }

    function renderAttacksSection(char, container, meta) {
        var section = document.createElement("section");
        section.className = "sheet-section attacks-section";

        var headerRow = document.createElement("div");
        headerRow.className = "section-title-row";
        var h2 = document.createElement("h2");
        h2.textContent = "Attacks & Weapons";
        headerRow.appendChild(h2);

        var addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "btn btn-small";
        addBtn.textContent = "+ Add Attack";
        addBtn.addEventListener("click", function () {
            char.weapons.push({ name: "", attackBonus: "", damage: "" });
            var newMeta = saveCharacter(char);
            renderCharacterSheetInto(char, container, newMeta);
        });
        headerRow.appendChild(addBtn);
        section.appendChild(headerRow);

        if (char.weapons.length === 0) {
            var emptyNote = document.createElement("p");
            emptyNote.className = "muted-hint";
            emptyNote.textContent = "No attacks listed. Click \"+ Add Attack\" to add a weapon or cantrip attack.";
            section.appendChild(emptyNote);
        } else {
            var table = document.createElement("div");
            table.className = "tabular-list";

            var th = document.createElement("div");
            th.className = "weapon-row weapon-header";
            th.innerHTML = "<span>Name</span><span>Atk Bonus</span><span>Damage / Type</span><span></span>";
            table.appendChild(th);

            char.weapons.forEach(function (w, idx) {
                var row = document.createElement("div");
                row.className = "weapon-row";

                var nameIn = document.createElement("input");
                nameIn.type = "text";
                nameIn.value = w.name || "";
                nameIn.placeholder = "Weapon or spell";
                nameIn.addEventListener("input", function () {
                    char.weapons[idx].name = nameIn.value;
                    saveCharacter(char);
                });

                var atkIn = document.createElement("input");
                atkIn.type = "text";
                atkIn.value = w.attackBonus || "";
                atkIn.placeholder = "+0";
                atkIn.addEventListener("input", function () {
                    char.weapons[idx].attackBonus = atkIn.value;
                    saveCharacter(char);
                });

                var dmgIn = document.createElement("input");
                dmgIn.type = "text";
                dmgIn.value = w.damage || "";
                dmgIn.placeholder = "1d8+3 slashing";
                dmgIn.addEventListener("input", function () {
                    char.weapons[idx].damage = dmgIn.value;
                    saveCharacter(char);
                });

                var delBtn = document.createElement("button");
                delBtn.type = "button";
                delBtn.className = "btn btn-danger btn-small";
                delBtn.textContent = "\u00d7";
                delBtn.title = "Remove attack";
                delBtn.addEventListener("click", function () {
                    char.weapons.splice(idx, 1);
                    var newMeta = saveCharacter(char);
                    renderCharacterSheetInto(char, container, newMeta);
                });

                row.appendChild(nameIn);
                row.appendChild(atkIn);
                row.appendChild(dmgIn);
                row.appendChild(delBtn);
                table.appendChild(row);
            });
            section.appendChild(table);
        }

        container.appendChild(section);
    }

    function findLinkedResourceIndex(char, resourceName) {
        var resources = char.classResources || [];
        if (resources.length === 0) return -1;
        var target = (resourceName || "").toLowerCase().trim();
        if (target) {
            for (var i = 0; i < resources.length; i++) {
                var rName = (resources[i].name || "").toLowerCase().trim();
                if (rName === target || rName.indexOf(target) !== -1 || target.indexOf(rName) !== -1) {
                    return i;
                }
            }
        }
        return 0;
    }

    function shortResourceUnit(resName, costLabel) {
        if (costLabel) {
            var m = costLabel.match(/[A-Za-z]+$/);
            if (m) return m[0];
        }
        var low = (resName || "").toLowerCase();
        if (low.indexOf("ki") !== -1) return "Ki";
        if (low.indexOf("sorcery") !== -1) return "SP";
        if (low.indexOf("superiority") !== -1 || low.indexOf("inspiration") !== -1) return "Die";
        if (low.indexOf("rage") !== -1) return "Rage";
        if (low.indexOf("lay on hands") !== -1) return "HP";
        return "pt";
    }

    function spendClassResource(char, container, resIdx, amount, featureName) {
        if (!char.classResources || !char.classResources[resIdx]) return;
        var res = char.classResources[resIdx];
        var cur = parseInt(res.current, 10);
        var max = parseInt(res.max, 10);
        if (isNaN(cur)) cur = !isNaN(max) ? max : 0;
        if (cur < amount) {
            if (typeof Share !== "undefined" && Share.showToast) {
                Share.showToast("Not enough " + (res.name || "resource") + " remaining (" + cur + "/" + (res.max || "0") + ")");
            }
            return;
        }
        var next = Math.max(0, cur - amount);
        res.current = String(next);
        var newMeta = saveCharacter(char);
        renderCharacterSheetInto(char, container, newMeta);
        if (typeof Share !== "undefined" && Share.showToast) {
            var label = featureName ? ("Used " + featureName + " (-" + amount + " ") : ("Spent " + amount + " ");
            Share.showToast(label + (res.name || "resource") + " \u2192 " + next + "/" + (res.max || "0") + " remaining)");
        }
    }

    function rollDie(sides) {
        return 1 + Math.floor(Math.random() * sides);
    }

    // Class levels bar: one row per tracked class (name + level steppers) with
    // a "+ New class" control. When any row exists the character's total level
    // is derived from the rows (WASM SyncClassLevels).
    function renderClassLevelsBar(char, container) {
        var bar = document.createElement("div");
        bar.className = "class-levels-bar";

        var lbl = document.createElement("label");
        lbl.textContent = "Class Levels";
        bar.appendChild(lbl);

        var charLevels = char.classLevels || [];
        var rows = document.createElement("div");
        rows.className = "class-level-rows";

        // One shared datalist of the 13 standard classes for all name inputs.
        var classDl = null;
        if (typeof ClassCatalogData !== "undefined" && ClassCatalogData.classes) {
            classDl = document.createElement("datalist");
            classDl.id = "class-levels-datalist-" + char.id;
            Object.keys(ClassCatalogData.classes).sort().forEach(function (clsName) {
                var opt = document.createElement("option");
                opt.value = clsName;
                classDl.appendChild(opt);
            });
            bar.appendChild(classDl);
        }

        charLevels.forEach(function (cl, idx) {
            var row = document.createElement("div");
            row.className = "class-level-row";

            var nameIn = document.createElement("input");
            nameIn.type = "text";
            nameIn.className = "class-level-name";
            nameIn.value = cl.name || "";
            nameIn.placeholder = "e.g. Fighter";
            nameIn.addEventListener("input", function () {
                if (!char.classLevels) return;
                char.classLevels[idx].name = nameIn.value;
                saveCharacter(char);
                // Naming a row after a known class auto-syncs its hit dice pool
                // (WASM SyncClassLevels); refresh the hit dice bar in place so
                // the new pool appears without losing focus on this input.
                refreshHitDiceBar(char);
            });
            if (classDl) {
                nameIn.setAttribute("list", classDl.id);
            }
            row.appendChild(nameIn);

            var minus = document.createElement("button");
            minus.type = "button";
            minus.className = "btn btn-small class-level-adjust";
            minus.textContent = "\u2212";
            minus.title = "Remove one level from " + (cl.name || "this class");
            minus.disabled = (cl.levels || 0) <= 0;
            minus.addEventListener("click", function () {
                if (!char.classLevels || !char.classLevels[idx]) return;
                char.classLevels[idx].levels = Math.max(0, (char.classLevels[idx].levels || 0) - 1);
                var newMeta = saveCharacter(char);
                renderCharacterSheetInto(char, container, newMeta);
            });
            row.appendChild(minus);

            var count = document.createElement("span");
            count.className = "class-level-count";
            count.textContent = String(cl.levels || 0);
            row.appendChild(count);

            var plus = document.createElement("button");
            plus.type = "button";
            plus.className = "btn btn-small class-level-adjust";
            plus.textContent = "+";
            plus.title = "Add one level to " + (cl.name || "this class");
            plus.addEventListener("click", function () {
                if (!char.classLevels || !char.classLevels[idx]) return;
                char.classLevels[idx].levels = Math.min(20, (char.classLevels[idx].levels || 0) + 1);
                var newMeta = saveCharacter(char);
                renderCharacterSheetInto(char, container, newMeta);
            });
            row.appendChild(plus);

            var remove = document.createElement("button");
            remove.type = "button";
            remove.className = "btn btn-small class-level-remove";
            remove.textContent = "\u00d7";
            remove.title = "Remove this class row";
            remove.addEventListener("click", function () {
                if (!char.classLevels) return;
                char.classLevels.splice(idx, 1);
                var newMeta = saveCharacter(char);
                renderCharacterSheetInto(char, container, newMeta);
            });
            row.appendChild(remove);

            rows.appendChild(row);
        });

        if (charLevels.length === 0) {
            var hint = document.createElement("div");
            hint.className = "class-level-hint";
            hint.textContent = "No class levels tracked";
            rows.appendChild(hint);
        }

        bar.appendChild(rows);

        var addWrap = document.createElement("div");
        addWrap.className = "class-level-add";
        var addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "btn btn-small";
        addBtn.textContent = "+ New Class";
        addBtn.title = "Track levels in an additional class (multiclass)";
        addBtn.addEventListener("click", function () {
            if (!char.classLevels) char.classLevels = [];
            char.classLevels.push({ name: "", levels: 1 });
            var newMeta = saveCharacter(char);
            renderCharacterSheetInto(char, container, newMeta);
        });
        addWrap.appendChild(addBtn);

        var total = document.createElement("span");
        total.className = "class-level-total";
        total.textContent = "Total " + (char.level || 1);
        addWrap.appendChild(total);

        bar.appendChild(addWrap);
        return bar;
    }

    // Surgically replace the hit dice bar in place (e.g. after class-level
    // rows auto-synced a new pool) without re-rendering the whole sheet, so
    // focus and scroll position elsewhere on the page are preserved.
    function refreshHitDiceBar(char) {
        var root = document.querySelector('[data-char-root="' + char.id + '"]');
        if (!root) return;
        var oldBar = root.querySelector(".hit-dice-bar");
        if (!oldBar || !oldBar.parentNode) return;
        var newBar = renderHitDiceBar(char, root);
        oldBar.parentNode.replaceChild(newBar, oldBar);
    }

    function constitutionModifier(char) {
        var abilities = char.abilities || [];
        for (var i = 0; i < abilities.length; i++) {
            if (abilities[i].key === "constitution") {
                var ov = (abilities[i].modOverride || "").trim();
                if (ov) {
                    var v = parseInt(ov.replace("+", ""), 10);
                    return isNaN(v) ? 0 : v;
                }
                return Math.floor(((abilities[i].score || 10) - 10) / 2);
            }
        }
        return 0;
    }

    // Spend one hit die of the given pool: decrement the pool, roll the die,
    // and (per the 5e short-rest rule) regain roll + CON modifier HP when the
    // sheet tracks HP as a plain integer.
    function spendHitDie(char, container, idx) {
        if (!char.hitDicePools || !char.hitDicePools[idx]) return;
        var pool = char.hitDicePools[idx];
        if ((pool.current || 0) <= 0) {
            if (typeof Share !== "undefined" && Share.showToast) {
                Share.showToast("No " + (pool.die || "hit dice") + " remaining");
            }
            return;
        }
        pool.current -= 1;

        var sides = parseInt(String(pool.die || "").replace(/^d/i, ""), 10);
        var roll = (!isNaN(sides) && sides > 0) ? rollDie(sides) : 0;
        var conMod = constitutionModifier(char);
        var healed = Math.max(0, roll + conMod);

        var hpStr = String(char.hp || "").trim();
        var hpVal = parseInt(hpStr, 10);
        var maxHpVal = parseInt(String(char.maxHp || "").trim(), 10);
        var hpUpdated = false;
        if (!isNaN(hpVal) && /^-?\d+$/.test(hpStr)) {
            var newHp = hpVal + healed;
            if (!isNaN(maxHpVal) && maxHpVal > 0) {
                newHp = Math.min(newHp, maxHpVal);
            }
            char.hp = String(Math.max(0, newHp));
            hpUpdated = true;
        }

        var newMeta = saveCharacter(char);
        renderCharacterSheetInto(char, container, newMeta);
        if (typeof Share !== "undefined" && Share.showToast) {
            var msg = "Spent 1 " + (pool.die || "hit die") + " hit dice";
            if (roll > 0) {
                var rollDetail = "rolled " + roll;
                if (conMod !== 0) {
                    rollDetail += conMod > 0 ? (" + " + conMod + " CON") : (" - " + Math.abs(conMod) + " CON");
                }
                msg += " (" + rollDetail + ")";
                if (hpUpdated) {
                    msg += " \u2192 HP " + char.hp;
                }
            }
            msg += " \u2192 " + (pool.current || 0) + "/" + (pool.max || 0) + " remaining";
            Share.showToast(msg);
        }
    }

    // Hit dice tracker bar: one row per die-size pool with
    // -1/+1 steppers, a Spend button (short-rest healing), and pool removal.
    function renderHitDiceBar(char, container) {
        var bar = document.createElement("div");
        bar.className = "hit-dice-bar";

        var lbl = document.createElement("label");
        lbl.textContent = "Hit Dice";
        bar.appendChild(lbl);

        var pools = char.hitDicePools || [];
        var rows = document.createElement("div");
        rows.className = "hit-dice-rows";

        pools.forEach(function (pool, idx) {
            var row = document.createElement("div");
            row.className = "hit-dice-row";

            var dieLbl = document.createElement("span");
            dieLbl.className = "hit-dice-die";
            dieLbl.textContent = pool.die || "d?";
            row.appendChild(dieLbl);

            var count = document.createElement("span");
            count.className = "hit-dice-count";
            count.textContent = (pool.current || 0) + "/" + (pool.max || 0);
            row.appendChild(count);

            var minus = document.createElement("button");
            minus.type = "button";
            minus.className = "btn btn-small hit-dice-adjust";
            minus.textContent = "\u2212";
            minus.title = "Remove one " + (pool.die || "hit die") + " from the pool";
            minus.disabled = (pool.current || 0) <= 0;
            minus.addEventListener("click", function () {
                pool.current = Math.max(0, (pool.current || 0) - 1);
                char.hitDice = "";
                var newMeta = saveCharacter(char);
                renderCharacterSheetInto(char, container, newMeta);
            });
            row.appendChild(minus);

            var plus = document.createElement("button");
            plus.type = "button";
            plus.className = "btn btn-small hit-dice-adjust";
            plus.textContent = "+";
            plus.title = "Add one " + (pool.die || "hit die") + " to the pool";
            plus.addEventListener("click", function () {
                pool.current = Math.min(pool.max || 0, (pool.current || 0) + 1);
                char.hitDice = "";
                var newMeta = saveCharacter(char);
                renderCharacterSheetInto(char, container, newMeta);
            });
            row.appendChild(plus);

            var spend = document.createElement("button");
            spend.type = "button";
            spend.className = "btn btn-small hit-dice-spend";
            spend.textContent = "Spend";
            spend.title = "Spend 1 " + (pool.die || "hit die") + " (short rest): roll it, add CON modifier, and regain HP";
            spend.disabled = (pool.current || 0) <= 0;
            spend.addEventListener("click", function () {
                spendHitDie(char, container, idx);
            });
            row.appendChild(spend);

            var remove = document.createElement("button");
            remove.type = "button";
            remove.className = "btn btn-small hit-dice-remove";
            remove.textContent = "\u00d7";
            remove.title = "Remove this hit dice pool";
            remove.addEventListener("click", function () {
                if (!char.hitDicePools) return;
                char.hitDicePools.splice(idx, 1);
                char.hitDice = "";
                var newMeta = saveCharacter(char);
                renderCharacterSheetInto(char, container, newMeta);
            });
            row.appendChild(remove);

            rows.appendChild(row);
        });

        if (pools.length === 0) {
            var hint = document.createElement("div");
            hint.className = "hit-dice-hint";
            hint.textContent = "No hit dice tracked";
            rows.appendChild(hint);
        }

        bar.appendChild(rows);

        var addRow = document.createElement("div");
        addRow.className = "hit-dice-add";
        var dieSelect = document.createElement("select");
        dieSelect.className = "hit-dice-select";
        ["d4", "d6", "d8", "d10", "d12"].forEach(function (d) {
            var opt = document.createElement("option");
            opt.value = d;
            opt.textContent = d;
            dieSelect.appendChild(opt);
        });
        var addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "btn btn-small";
        addBtn.textContent = "+ Pool";
        addBtn.title = "Add a hit dice pool (e.g. a second die size for multiclass)";
        addBtn.addEventListener("click", function () {
            if (!char.hitDicePools) char.hitDicePools = [];
            char.hitDicePools.push({ die: dieSelect.value, current: 1, max: 1 });
            char.hitDice = "";
            var newMeta = saveCharacter(char);
            renderCharacterSheetInto(char, container, newMeta);
        });
        addRow.appendChild(dieSelect);
        addRow.appendChild(addBtn);

        var longRestBtn = document.createElement("button");
        longRestBtn.type = "button";
        longRestBtn.className = "btn btn-small hit-dice-longrest";
        longRestBtn.textContent = "\u2600 Long Rest";
        longRestBtn.title = "Long rest: restore all hit dice pools to full";
        longRestBtn.addEventListener("click", function () {
            triggerRest(char, container, "long");
        });
        addRow.appendChild(longRestBtn);

        bar.appendChild(addRow);

        return bar;
    }

    function triggerRest(char, container, restType) {
        var refilled = [];
        if (char.classResources) {
            char.classResources.forEach(function (res) {
                var rech = (res.recharge || "").toLowerCase();
                var isShort = rech.indexOf("short") !== -1;
                if (restType === "long" || (restType === "short" && isShort)) {
                    if (res.max && res.current !== res.max) {
                        res.current = res.max;
                        refilled.push(res.name || "Resource");
                    }
                }
            });
        }
        if (restType === "long" && char.hitDicePools && char.hitDicePools.length > 0) {
            var restoredDice = 0;
            char.hitDicePools.forEach(function (p) {
                if ((p.current || 0) < (p.max || 0)) {
                    restoredDice += (p.max || 0) - (p.current || 0);
                }
                p.current = p.max || 0;
            });
            if (restoredDice > 0) {
                refilled.push(restoredDice + " Hit Die" + (restoredDice === 1 ? "" : "s"));
            }
        }
        var newMeta = saveCharacter(char);
        renderCharacterSheetInto(char, container, newMeta);
        if (typeof Share !== "undefined" && Share.showToast) {
            var title = restType === "short" ? "Short Rest" : "Long Rest";
            if (refilled.length > 0) {
                Share.showToast(title + ": restored " + refilled.join(", "));
            } else {
                Share.showToast(title + ": all matching resources already full");
            }
        }
    }

    function isTceOptionsEnabled() {
        return typeof TceOptions !== "undefined" && typeof TceOptions.isEnabled === "function"
            ? TceOptions.isEnabled()
            : false;
    }

    function isTceOptionalFeature(feat) {
        if (!feat) return false;
        if (feat.isTceOptional) return true;
        var src = (feat.source || "").toLowerCase();
        var nm = (feat.name || "").toLowerCase();
        if (feat.category === "optional" && src.indexOf("(tce)") !== -1 && src.indexOf("eldritch invocations") === -1) {
            return true;
        }
        if (src.indexOf("(tce)") !== -1 && (
            nm.indexOf("versatility") !== -1 ||
            nm.indexOf("harness divine power") !== -1 ||
            nm.indexOf("dedicated weapon") !== -1 ||
            nm.indexOf("ki-fueled attack") !== -1 ||
            nm.indexOf("quickened healing") !== -1 ||
            nm.indexOf("focused aim") !== -1 ||
            nm.indexOf("deft explorer") !== -1 ||
            nm.indexOf("favored foe") !== -1 ||
            nm.indexOf("steady aim") !== -1 ||
            nm.indexOf("cantrip formulas") !== -1 ||
            nm.indexOf("primal knowledge") !== -1 ||
            nm.indexOf("instinctive pounce") !== -1 ||
            nm.indexOf("magical inspiration") !== -1 ||
            nm.indexOf("wild companion") !== -1 ||
            nm.indexOf("magical guidance") !== -1 ||
            nm.indexOf("metamagic options") !== -1
        )) {
            return true;
        }
        return false;
    }

    function enrichFeatureCatalogChoiceMetadata(feat, char, detectedCls, detectedSub, charLevel) {
        if (!feat || typeof ClassCatalogData === "undefined") return;
        var nmLow = (feat.name || "").toLowerCase().trim();
        var lvl = charLevel || 1;
        var allFeats = (char && char.classFeatures) || [];

        if (nmLow === "eldritch invocations") {
            feat.choicePool = "EI";
            var invKnown = 2;
            if (lvl >= 18) invKnown = 8;
            else if (lvl >= 15) invKnown = 7;
            else if (lvl >= 12) invKnown = 6;
            else if (lvl >= 9) invKnown = 5;
            else if (lvl >= 7) invKnown = 4;
            else if (lvl >= 5) invKnown = 3;
            feat.choiceCount = invKnown;
            if (!feat.selectedChoices || feat.selectedChoices.length === 0) {
                var foundInvs = [];
                allFeats.forEach(function (cf) {
                    if ((cf.name || "").indexOf("Invocation: ") === 0) {
                        foundInvs.push(cf.name.substring("Invocation: ".length).trim());
                    }
                });
                if (foundInvs.length > 0) feat.selectedChoices = foundInvs;
            }
        } else if (nmLow === "pact boon") {
            feat.choicePool = "PB";
            feat.choiceCount = 1;
            if (!feat.selectedChoices || feat.selectedChoices.length === 0) {
                allFeats.forEach(function (cf) {
                    if ((cf.name || "").indexOf("Pact Boon: ") === 0) {
                        feat.selectedChoices = [cf.name.substring("Pact Boon: ".length).trim()];
                    }
                });
            }
        } else if (nmLow === "fighting style") {
            if (detectedCls === "Paladin") feat.choicePool = "FS:P";
            else if (detectedCls === "Ranger") feat.choicePool = "FS:R";
            else if (detectedCls === "Bard") feat.choicePool = "FS:B";
            else feat.choicePool = "FS:F";
            feat.choiceCount = 1;
            if (!feat.selectedChoices || feat.selectedChoices.length === 0) {
                allFeats.forEach(function (cf) {
                    if ((cf.name || "").indexOf("Fighting Style: ") === 0) {
                        feat.selectedChoices = [cf.name.substring("Fighting Style: ".length).trim()];
                    }
                });
            }
        } else if (nmLow === "arcane shot" || nmLow === "arcane shot options") {
            feat.choicePool = "AS";
            var shotsKnown = 2;
            if (lvl >= 18) shotsKnown = 6;
            else if (lvl >= 15) shotsKnown = 5;
            else if (lvl >= 10) shotsKnown = 4;
            else if (lvl >= 7) shotsKnown = 3;
            feat.choiceCount = shotsKnown;
            if (!feat.selectedChoices || feat.selectedChoices.length === 0) {
                var foundShots = [];
                allFeats.forEach(function (cf) {
                    if ((cf.name || "").indexOf("Arcane Shot: ") === 0) {
                        foundShots.push(cf.name.substring("Arcane Shot: ".length).trim());
                    }
                });
                if (foundShots.length > 0) feat.selectedChoices = foundShots;
            }
        } else if (nmLow === "maneuvers" || nmLow === "maneuver options") {
            feat.choicePool = "MV:B";
            var manKnown = 3;
            if (lvl >= 15) manKnown = 9;
            else if (lvl >= 10) manKnown = 7;
            else if (lvl >= 7) manKnown = 5;
            feat.choiceCount = manKnown;
        } else if (nmLow === "elemental disciplines" || nmLow === "disciple of the elements") {
            feat.choicePool = "ED";
            var edKnown = 2;
            if (lvl >= 17) edKnown = 5;
            else if (lvl >= 11) edKnown = 4;
            else if (lvl >= 6) edKnown = 3;
            feat.choiceCount = edKnown;
        } else if (nmLow === "rune carver") {
            feat.choicePool = "RN";
            var rnKnown = 2;
            if (lvl >= 15) rnKnown = 5;
            else if (lvl >= 10) rnKnown = 4;
            else if (lvl >= 7) rnKnown = 3;
            feat.choiceCount = rnKnown;
        } else if (nmLow === "metamagic") {
            feat.choicePool = "MM";
            var mmKnown = 2;
            if (lvl >= 17) mmKnown = 4;
            else if (lvl >= 10) mmKnown = 3;
            feat.choiceCount = mmKnown;
        } else if (nmLow === "infuse item" || nmLow === "infusions known") {
            feat.choicePool = "AI";
            var aiKnown = 4;
            if (lvl >= 18) aiKnown = 12;
            else if (lvl >= 14) aiKnown = 10;
            else if (lvl >= 10) aiKnown = 8;
            else if (lvl >= 6) aiKnown = 6;
            feat.choiceCount = aiKnown;
        } else if (nmLow.indexOf("eldritch adept") === 0) {
            feat.choicePool = "EI";
            feat.choiceCount = 1;
            var mInv = (feat.name || "").match(/\(\s*([^)]+?)\s*\)/);
            if (mInv && mInv[1] && (!feat.selectedChoices || feat.selectedChoices.length === 0)) {
                feat.selectedChoices = [mInv[1].trim()];
            }
        } else if (nmLow === "fey touched") {
            feat.choicePool = "SPELL:FEY_TOUCHED";
            feat.choiceCount = 1;
            if (!feat.selectedChoices || feat.selectedChoices.length === 0) {
                allFeats.forEach(function (cf) {
                    if ((cf.name || "").indexOf("Fey Touched: ") === 0) {
                        var spName = cf.name.substring("Fey Touched: ".length).trim();
                        if (spName.toLowerCase() !== "misty step") {
                            feat.selectedChoices = [spName];
                        }
                    }
                });
            }
        } else if (nmLow === "shadow touched") {
            feat.choicePool = "SPELL:SHADOW_TOUCHED";
            feat.choiceCount = 1;
            if (!feat.selectedChoices || feat.selectedChoices.length === 0) {
                allFeats.forEach(function (cf) {
                    if ((cf.name || "").indexOf("Shadow Touched: ") === 0) {
                        var spName = cf.name.substring("Shadow Touched: ".length).trim();
                        if (spName.toLowerCase() !== "invisibility") {
                            feat.selectedChoices = [spName];
                        }
                    }
                });
            }
        } else if (nmLow === "magic initiate") {
            feat.choicePool = "SPELL:MAGIC_INITIATE";
            feat.choiceCount = 3;
            if (!feat.selectedChoices || feat.selectedChoices.length === 0) {
                var foundMi = [];
                allFeats.forEach(function (cf) {
                    if ((cf.name || "").indexOf("Magic Initiate: ") === 0) {
                        foundMi.push(cf.name.substring("Magic Initiate: ".length).trim());
                    }
                });
                if (foundMi.length > 0) feat.selectedChoices = foundMi;
            }
        } else if (nmLow === "ritual caster") {
            feat.choicePool = "SPELL:RITUAL_1";
            feat.choiceCount = 2;
        } else if (nmLow === "spell sniper" || nmLow === "wood elf magic" || nmLow === "cantrip") {
            feat.choicePool = "SPELL:CANTRIP";
            feat.choiceCount = 1;
        } else if (nmLow === "artificer initiate" || nmLow === "aberrant dragonmark") {
            feat.choicePool = "SPELL:MAGIC_INITIATE";
            feat.choiceCount = 2;
        } else if (nmLow === "fighting initiate") {
            feat.choicePool = "FS:F";
            feat.choiceCount = 1;
        } else if (nmLow === "martial adept") {
            feat.choicePool = "MV:B";
            feat.choiceCount = 2;
        } else if (nmLow === "metamagic adept") {
            feat.choicePool = "MM";
            feat.choiceCount = 2;
        } else if (nmLow === "feat" || nmLow === "variant human: feat" || nmLow === "custom lineage: feat") {
            feat.choicePool = "FEAT";
            feat.choiceCount = 1;
            if (!feat.selectedChoices || feat.selectedChoices.length === 0) {
                for (var fi = 0; fi < allFeats.length; fi++) {
                    if (allFeats[fi].category === "feat" && allFeats[fi].name) {
                        feat.selectedChoices = [allFeats[fi].name.split("(")[0].trim()];
                        break;
                    }
                }
            }
        }

        // Also pull inline choiceOptions from ClassCatalogData if present on matching subclass feature
        if ((!feat.choiceOptions || feat.choiceOptions.length === 0) && detectedCls && ClassCatalogData.classes && ClassCatalogData.classes[detectedCls]) {
            var clsEntry = ClassCatalogData.classes[detectedCls];
            (clsEntry.subclasses || []).forEach(function (sc) {
                if (detectedSub && sc.name.toLowerCase() !== detectedSub.toLowerCase() && sc.shortName.toLowerCase() !== detectedSub.toLowerCase()) {
                    return;
                }
                (sc.features || []).forEach(function (scf) {
                    if (scf.name.toLowerCase() === nmLow && scf.choiceOptions && scf.choiceOptions.length > 0) {
                        feat.choiceOptions = scf.choiceOptions;
                        feat.choiceCount = scf.choiceCount || 1;
                    }
                });
            });
        }
    }

    function getAvailableChoicesForFeature(feat) {
        if (!feat || typeof ClassCatalogData === "undefined") return [];
        if (feat.choiceOptions && feat.choiceOptions.length > 0) {
            return feat.choiceOptions;
        }
        var pool = feat.choicePool || "";
        if (!pool) return [];

        if (ClassCatalogData.optionalPools && ClassCatalogData.optionalPools[pool]) {
            return ClassCatalogData.optionalPools[pool].items || [];
        }
        if (pool === "FEAT" && ClassCatalogData.feats) {
            return Object.keys(ClassCatalogData.feats).sort().map(function (k) {
                return ClassCatalogData.feats[k];
            });
        }
        if (pool.indexOf("SPELL:") === 0 && ClassCatalogData.spells) {
            var parentBase = (feat.name || "Feat").split("(")[0].trim();
            var spellItems = [];
            Object.keys(ClassCatalogData.spells).sort().forEach(function (sk) {
                var sp = ClassCatalogData.spells[sk];
                var match = false;
                if (pool === "SPELL:FEY_TOUCHED") {
                    match = sp.level === 1 && (sp.school === "D" || sp.school === "E");
                } else if (pool === "SPELL:SHADOW_TOUCHED") {
                    match = sp.level === 1 && (sp.school === "I" || sp.school === "N");
                } else if (pool === "SPELL:MAGIC_INITIATE") {
                    match = sp.level === 0 || sp.level === 1;
                } else if (pool === "SPELL:RITUAL_1") {
                    match = sp.level === 1 && !!sp.ritual;
                } else if (pool === "SPELL:CANTRIP") {
                    match = sp.level === 0;
                }
                if (match) {
                    var isLvl1Daily = sp.level === 1 && (pool === "SPELL:FEY_TOUCHED" || pool === "SPELL:SHADOW_TOUCHED" || pool === "SPELL:MAGIC_INITIATE");
                    var resName = isLvl1Daily ? (parentBase + ": " + sp.name) : "";
                    var resCost = sp.level === 0 ? "Cantrip" : (pool === "SPELL:RITUAL_1" ? "Ritual" : "1/Long Rest");
                    spellItems.push({
                        name: parentBase + ": " + sp.name,
                        label: sp.name + (sp.level === 0 ? " (Cantrip)" : " (1st-Lvl)"),
                        rawSpellName: sp.name,
                        level: sp.level,
                        source: "Feat: " + parentBase,
                        category: "feature_spell",
                        actionType: sp.actionType || "Action",
                        resourceName: resName,
                        resourceCost: resCost,
                        costAmount: isLvl1Daily ? 1 : 0,
                        costMax: isLvl1Daily ? 1 : 0,
                        range: sp.range || "",
                        duration: sp.duration || "",
                        description: sp.description || ""
                    });
                }
            });
            return spellItems;
        }
        return [];
    }

    function getPoolPrefixForChoice(poolCode, parentFeatureName) {
        if (poolCode === "FEAT") return "";
        if (poolCode === "EI") return "Invocation: ";
        if (poolCode === "PB") return "Pact Boon: ";
        if (poolCode && poolCode.indexOf("FS:") === 0) return "Fighting Style: ";
        if (poolCode === "AS") return "Arcane Shot: ";
        if (poolCode === "MV:B") return "Maneuver: ";
        if (poolCode === "MM") return "Metamagic: ";
        if (poolCode === "ED") return "Elemental Discipline: ";
        if (poolCode === "RN") return "Rune: ";
        if (poolCode === "AI") return "Infusion: ";
        if (parentFeatureName) return parentFeatureName.split("(")[0].trim() + ": ";
        return "";
    }

    function applyFeatureChoiceSelection(char, container, meta, fIdx, chosenOption) {
        var feat = char.classFeatures[fIdx];
        if (!feat || !chosenOption) return;
        if (!feat.selectedChoices) feat.selectedChoices = [];
        if (!char.classResources) char.classResources = [];

        var label = chosenOption.rawSpellName || chosenOption.label || chosenOption.name;
        var maxChoices = feat.choiceCount || 1;
        var isSingleChoice = maxChoices === 1;

        // If single-choice (e.g. Variant Human: Feat, Fey Touched 1st-lvl spell, Arcane Archer Lore, Fighting Style, Pact Boon),
        // remove any previously spawned feature card (and its dedicated resource tracker) from the old choice before recording the new one.
        if (isSingleChoice && feat.selectedChoices.length > 0) {
            var prevChoices = feat.selectedChoices.slice();
            var prefix = getPoolPrefixForChoice(feat.choicePool, feat.name).toLowerCase();
            var parentPrefix = (feat.name || "").split("(")[0].trim().toLowerCase() + ": ";
            for (var i = char.classFeatures.length - 1; i >= 0; i--) {
                if (i === fIdx) continue;
                var existName = (char.classFeatures[i].name || "").toLowerCase();
                var matchesPrev = prevChoices.some(function (pc) {
                    var pcLow = pc.toLowerCase();
                    return existName === pcLow ||
                        existName.indexOf(pcLow + " (") === 0 ||
                        (prefix && existName === (prefix + pcLow)) ||
                        existName === (parentPrefix + pcLow);
                });
                if (matchesPrev) {
                    var removedResName = (char.classFeatures[i].resourceName || "").toLowerCase();
                    char.classFeatures.splice(i, 1);
                    if (i < fIdx) fIdx--;
                    if (removedResName && removedResName.indexOf(":") !== -1) {
                        for (var rIdx = char.classResources.length - 1; rIdx >= 0; rIdx--) {
                            if ((char.classResources[rIdx].name || "").toLowerCase() === removedResName) {
                                char.classResources.splice(rIdx, 1);
                            }
                        }
                    }
                }
            }
            feat.selectedChoices = [label];
        } else {
            var exists = feat.selectedChoices.some(function (c) { return c.toLowerCase() === label.toLowerCase(); });
            if (!exists) {
                feat.selectedChoices.push(label);
            }
        }

        // Case 1: Eldritch Adept choosing an Invocation — update the Eldritch Adept card title & also spawn the Invocation card
        if ((feat.name || "").toLowerCase().indexOf("eldritch adept") === 0) {
            feat.name = "Eldritch Adept (" + label + ")";
            feat.description = "Studying occult lore, you learn one Eldritch Invocation option of your choice from the warlock class:\n\n\u2022 " +
                label + ": " + (chosenOption.description || "");
        }

        // Case 2: Spawn or update the concrete chosen feature card on the character sheet
        var cardPrefix = getPoolPrefixForChoice(feat.choicePool, feat.name);
        var fullCardName = (feat.choicePool === "FEAT" || chosenOption.name.indexOf(":") !== -1)
            ? chosenOption.name
            : (cardPrefix + chosenOption.name);
        var alreadyOnSheet = char.classFeatures.some(function (cf, idx) {
            if (idx === fIdx) return false;
            var nLow = (cf.name || "").toLowerCase();
            return nLow === fullCardName.toLowerCase() || nLow === chosenOption.name.toLowerCase() || nLow.indexOf(chosenOption.name.toLowerCase() + " (") === 0;
        });
        if (!alreadyOnSheet) {
            var spawnedCard = Object.assign({}, chosenOption, {
                name: fullCardName,
                source: chosenOption.source || feat.source,
                level: chosenOption.level || feat.level || 1,
                category: chosenOption.category || (feat.choicePool === "FEAT" ? "feat" : "optional"),
                actionType: chosenOption.actionType || "Passive",
                collapsed: false
            });
            delete spawnedCard.label;
            delete spawnedCard.rawSpellName;
            char.classFeatures.push(spawnedCard);

            // If the chosen feat is Fey Touched or Shadow Touched, also spawn its fixed signature spell (Misty Step / Invisibility)
            if (feat.choicePool === "FEAT" && typeof ClassCatalogData !== "undefined" && ClassCatalogData.spells) {
                if (chosenOption.name === "Fey Touched" && ClassCatalogData.spells["misty step"]) {
                    var ms = ClassCatalogData.spells["misty step"];
                    char.classFeatures.push({
                        name: "Fey Touched: Misty Step",
                        source: "Feat: Fey Touched (TCE)",
                        level: 1,
                        category: "feature_spell",
                        actionType: "Bonus Action",
                        resourceName: "Fey Touched: Misty Step",
                        resourceCost: "1 Free/Long Rest (or Slot)",
                        costAmount: 1,
                        costMax: 1,
                        range: ms.range || "Self",
                        duration: ms.duration || "Instantaneous",
                        description: ms.description || "",
                        collapsed: true
                    });
                    if (findLinkedResourceIndex(char, "Fey Touched: Misty Step") < 0 || (char.classResources[findLinkedResourceIndex(char, "Fey Touched: Misty Step")].name || "").toLowerCase() !== "fey touched: misty step") {
                        char.classResources.push({
                            name: "Fey Touched: Misty Step",
                            current: "1",
                            max: "1",
                            recharge: "Long Rest",
                            notes: "Bonus Action: 1 free cast per Long Rest without expending a spell slot"
                        });
                    }
                } else if (chosenOption.name === "Shadow Touched" && ClassCatalogData.spells["invisibility"]) {
                    var invSp = ClassCatalogData.spells["invisibility"];
                    char.classFeatures.push({
                        name: "Shadow Touched: Invisibility",
                        source: "Feat: Shadow Touched (TCE)",
                        level: 1,
                        category: "feature_spell",
                        actionType: "Action",
                        resourceName: "Shadow Touched: Invisibility",
                        resourceCost: "1 Free/Long Rest (or Slot)",
                        costAmount: 1,
                        costMax: 1,
                        range: invSp.range || "Touch",
                        duration: invSp.duration || "Conc, up to 1 hour",
                        description: invSp.description || "",
                        collapsed: true
                    });
                    char.classResources.push({
                        name: "Shadow Touched: Invisibility",
                        current: "1",
                        max: "1",
                        recharge: "Long Rest",
                        notes: "Action: 1 free cast per Long Rest without expending a spell slot"
                    });
                }
            }
        }

        // Case 3: If the chosen option requires a 1/Long Rest resource tracker (e.g. Fey Touched: Bless, Magic Initiate: Grease), ensure it exists
        if (chosenOption.resourceName && chosenOption.costAmount > 0 && chosenOption.resourceName.indexOf(":") !== -1) {
            var hasRes = char.classResources.some(function (r) {
                return (r.name || "").toLowerCase() === chosenOption.resourceName.toLowerCase();
            });
            if (!hasRes) {
                char.classResources.push({
                    name: chosenOption.resourceName,
                    current: String(chosenOption.costAmount),
                    max: String(chosenOption.costAmount),
                    recharge: "Long Rest",
                    notes: "1 free cast per Long Rest without expending a spell slot"
                });
            }
        }

        var newMeta = saveCharacter(char);
        renderCharacterSheetInto(char, container, newMeta);
        if (typeof Share !== "undefined" && Share.showToast) {
            Share.showToast("Selected " + label + " for " + (feat.name || "feature"));
        }
    }

    function removeFeatureChoiceSelection(char, container, meta, fIdx, choiceLabel) {
        var feat = char.classFeatures[fIdx];
        if (!feat || !feat.selectedChoices) return;
        feat.selectedChoices = feat.selectedChoices.filter(function (c) {
            return c.toLowerCase() !== choiceLabel.toLowerCase();
        });
        var prefix = getPoolPrefixForChoice(feat.choicePool, feat.name).toLowerCase();
        var parentPrefix = (feat.name || "").split("(")[0].trim().toLowerCase() + ": ";
        var targetLow = choiceLabel.toLowerCase();
        for (var i = char.classFeatures.length - 1; i >= 0; i--) {
            if (i === fIdx) continue;
            var existLow = (char.classFeatures[i].name || "").toLowerCase();
            if (existLow === targetLow ||
                existLow.indexOf(targetLow + " (") === 0 ||
                (prefix && existLow === (prefix + targetLow)) ||
                existLow === (parentPrefix + targetLow)) {
                var removedRes = (char.classFeatures[i].resourceName || "").toLowerCase();
                char.classFeatures.splice(i, 1);
                if (removedRes && removedRes.indexOf(":") !== -1 && char.classResources) {
                    for (var rIdx = char.classResources.length - 1; rIdx >= 0; rIdx--) {
                        if ((char.classResources[rIdx].name || "").toLowerCase() === removedRes) {
                            char.classResources.splice(rIdx, 1);
                        }
                    }
                }
            }
        }
        var newMeta = saveCharacter(char);
        renderCharacterSheetInto(char, container, newMeta);
    }

    function sync5eCatalogToCharacter(char, container, meta) {
        var computed = (meta && meta.computed) || {};
        var clsName = computed.detectedClass || "";
        var subName = computed.detectedSubclass || char.subclass || "";
        var raceName = computed.detectedRace || char.race || "";
        var bgName = computed.detectedBackground || char.background || "";
        var detectedFeats = computed.detectedFeats || [];
        var lvl = char.level || 1;

        if (!char.classResources) char.classResources = [];
        if (!char.classFeatures) char.classFeatures = [];

        // 1. Sync recommended resources (e.g. Ki Points, Arcane Shot, Fey Step, Fey Touched, Pact Magic Slots)
        (computed.recommendedResources || []).forEach(function (rec) {
            var existingIdx = findLinkedResourceIndex(char, rec.name);
            var matched = existingIdx >= 0 && (char.classResources[existingIdx].name || "").toLowerCase() === rec.name.toLowerCase();
            if (matched) {
                var target = char.classResources[existingIdx];
                target.max = rec.max;
                if (!target.current || parseInt(target.current, 10) > parseInt(rec.max, 10)) {
                    target.current = rec.max;
                }
                if (rec.die) target.die = rec.die;
                if (rec.saveDC) target.saveDC = rec.saveDC;
                if (rec.recharge) target.recharge = rec.recharge;
            } else {
                char.classResources.push(Object.assign({}, rec));
            }
        });

        var existingNames = {};
        char.classFeatures.forEach(function (f) {
            existingNames[(f.name || "").toLowerCase().trim()] = true;
        });

        // 2. Sync official 5e.tools class & subclass features up to char.level
        var tceEnabled = isTceOptionsEnabled();
        if (!tceEnabled) {
            for (var rIdx = char.classFeatures.length - 1; rIdx >= 0; rIdx--) {
                if (isTceOptionalFeature(char.classFeatures[rIdx])) {
                    delete existingNames[(char.classFeatures[rIdx].name || "").toLowerCase().trim()];
                    char.classFeatures.splice(rIdx, 1);
                }
            }
        }

        var addedCount = 0;
        if (clsName && typeof ClassCatalogData !== "undefined" && ClassCatalogData.classes && ClassCatalogData.classes[clsName]) {
            var clsEntry = ClassCatalogData.classes[clsName];

            (clsEntry.features || []).forEach(function (cf) {
                if (!tceEnabled && isTceOptionalFeature(cf)) return;
                if (cf.level <= lvl && !existingNames[cf.name.toLowerCase()]) {
                    char.classFeatures.push(Object.assign({ collapsed: true }, cf));
                    existingNames[cf.name.toLowerCase()] = true;
                    addedCount++;
                }
            });

            if (subName) {
                var subObj = (clsEntry.subclasses || []).find(function (sc) {
                    return sc.name.toLowerCase() === subName.toLowerCase() || sc.shortName.toLowerCase() === subName.toLowerCase();
                });
                if (subObj) {
                    if (!char.subclass) char.subclass = subObj.name;
                    (subObj.features || []).forEach(function (scf) {
                        if (!tceEnabled && isTceOptionalFeature(scf)) return;
                        if (scf.level <= lvl && !existingNames[scf.name.toLowerCase()]) {
                            char.classFeatures.push(Object.assign({ collapsed: true }, scf));
                            existingNames[scf.name.toLowerCase()] = true;
                            addedCount++;
                        }
                    });
                }
            }
        }

        // 3. Sync official 5e.tools racial traits for detected race/subrace
        if (raceName && typeof ClassCatalogData !== "undefined" && ClassCatalogData.races) {
            var raceEntry = ClassCatalogData.races[raceName];
            if (raceEntry && raceEntry.traits) {
                raceEntry.traits.forEach(function (rt) {
                    var key = rt.name.toLowerCase();
                    if (!existingNames[key]) {
                        char.classFeatures.push(Object.assign({ collapsed: true }, rt));
                        existingNames[key] = true;
                        addedCount++;
                    }
                });
            }
        }

        // 4. Sync official 5e.tools background feature
        if (bgName && typeof ClassCatalogData !== "undefined" && ClassCatalogData.backgrounds) {
            var bgEntry = ClassCatalogData.backgrounds[bgName];
            if (bgEntry && bgEntry.features) {
                bgEntry.features.forEach(function (bf) {
                    var key = bf.name.toLowerCase();
                    if (!existingNames[key]) {
                        char.classFeatures.push(Object.assign({ collapsed: true }, bf));
                        existingNames[key] = true;
                        addedCount++;
                    }
                });
            }
        }

        // 5. Sync official 5e.tools feats detected on the character
        if (detectedFeats.length > 0 && typeof ClassCatalogData !== "undefined" && ClassCatalogData.feats) {
            detectedFeats.forEach(function (ftName) {
                var ftEntry = ClassCatalogData.feats[ftName];
                if (ftEntry) {
                    var key = ftEntry.name.toLowerCase();
                    var alreadyHasVariant = Object.keys(existingNames).some(function (k) { return k === key || k.indexOf(key + " (") === 0; });
                    if (!alreadyHasVariant) {
                        char.classFeatures.push(Object.assign({ collapsed: true }, ftEntry));
                        existingNames[key] = true;
                        addedCount++;
                    }
                }
            });
        }

        if (!char.expandedSections) char.expandedSections = {};
        char.expandedSections["class_resources"] = true;
        // Also run WASM normalization to extract any invocations, pact boons, Fey Touched spell notes, or misplaced fighter spells/loot
        if (typeof normalizeClassFeatures === "function") {
            var normRes = JSON.parse(normalizeClassFeatures(JSON.stringify(char)));
            if (!normRes.error) {
                Object.assign(char, JSON.parse(normRes.character));
            }
        }
        var newMeta = saveCharacter(char);
        renderCharacterSheetInto(char, container, newMeta);
        if (typeof Share !== "undefined" && Share.showToast) {
            Share.showToast("Synced " + (clsName || "5e") + (subName ? " (" + subName + ")" : "") + ", race & feats for Level " + lvl);
        }
    }

    function runNormalizeClassFeatures(char, container) {
        if (typeof normalizeClassFeatures !== "function") return;
        var res = JSON.parse(normalizeClassFeatures(JSON.stringify(char)));
        if (res.error) {
            console.error("normalizeClassFeatures error:", res.error);
            return;
        }
        var updated = JSON.parse(res.character);
        Object.assign(char, updated);
        characters[char.id] = char;
        Storage.saveCharacter(char);
        renderCharacterSheetInto(char, container, res);
        if (typeof Share !== "undefined" && Share.showToast) {
            Share.showToast("Converted specialization spells & markdown headings into structured Class Features");
        }
    }

    function convertSingleSpellToClassFeature(char, container, lvlIdx, sIdx) {
        var sl = char.spellcasting && char.spellcasting.levels && char.spellcasting.levels[lvlIdx];
        if (!sl || !sl.spells) return;
        var rawSpell = (sl.spells[sIdx] || "").trim();
        if (!rawSpell) return;

        if (!char.classFeatures) char.classFeatures = [];
        var cleanName = rawSpell.replace(/\(\s*\d+(?:\s*-\s*\d+)?\s*ki\s*\)/i, "").trim();
        var spInfo = (typeof ClassCatalogData !== "undefined" && ClassCatalogData.spells && ClassCatalogData.spells[cleanName.toLowerCase()]) || null;

        var primaryRes = (char.classResources && char.classResources.length > 0) ? char.classResources[0].name : "";
        var isKi = primaryRes.toLowerCase().indexOf("ki") !== -1;
        var costAmt = sl.level === 0 ? 0 : (isKi ? 2 : 0);
        var costLabel = sl.level === 0 ? (isKi ? "0 Ki (Cantrip)" : "Cantrip") : (isKi ? "2 Ki" : "");

        var feat = {
            name: (spInfo && spInfo.name) || cleanName,
            source: char.subclass ? (char.subclass + " Feature") : (char.class || "Class Feature"),
            level: char.level || 1,
            category: "feature_spell",
            actionType: (spInfo && spInfo.actionType) || "Action",
            resourceName: primaryRes,
            resourceCost: costLabel,
            costAmount: costAmt,
            costMax: costAmt,
            range: (spInfo && spInfo.range) || "",
            duration: (spInfo && spInfo.duration) || "",
            description: (spInfo && spInfo.description) || "",
            collapsed: true
        };

        char.classFeatures.push(feat);
        sl.spells.splice(sIdx, 1);
        if (!char.expandedSections) char.expandedSections = {};
        char.expandedSections["class_resources"] = true;

        var newMeta = saveCharacter(char);
        renderCharacterSheetInto(char, container, newMeta);
        if (typeof Share !== "undefined" && Share.showToast) {
            Share.showToast("Moved \"" + feat.name + "\" to Class Features");
        }
    }

    function renderClassResourcesSection(char, container, meta) {
        if (!isSectionActive(char, meta, "class_resources")) return;

        var resList = char.classResources || [];
        var featList = char.classFeatures || [];
        var summaryBits = [];
        if (resList.length > 0) {
            summaryBits.push(resList.map(function (r) {
                var c = r.current !== undefined && r.current !== "" ? r.current : r.max;
                return (r.name || "Resource") + (r.max ? " (" + c + "/" + r.max + ")" : "");
            }).join(", "));
        }
        if (featList.length > 0) {
            summaryBits.push(featList.length + " tracked feature(s)");
        }
        var summary = summaryBits.join(" \u00b7 ") || "No trackers yet";

        buildCollapsibleSection(
            char,
            container,
            "class_resources",
            "Class Features, Ki / Resources & Special Mechanics",
            summary,
            !!(meta.usage && meta.usage["class_resources"]),
            function (body) {
                var computed = (meta && meta.computed) || {};
                var detectedCls = computed.detectedClass || "";
                var detectedSub = computed.detectedSubclass || char.subclass || "";

                // 1. Class Mechanics Summary Bar (live computed from 5e.tools progression tables)
                if (computed.classMetrics && computed.classMetrics.length > 0) {
                    var metricsBar = document.createElement("div");
                    metricsBar.className = "class-metrics-bar";
                    computed.classMetrics.forEach(function (m) {
                        var mCard = document.createElement("div");
                        mCard.className = "class-metric-card";

                        var mLbl = document.createElement("span");
                        mLbl.className = "class-metric-label";
                        mLbl.textContent = m.label;
                        mCard.appendChild(mLbl);

                        var mVal = document.createElement("span");
                        mVal.className = "class-metric-value";
                        mVal.setAttribute("data-class-metric", m.key);
                        mVal.textContent = m.value;
                        mCard.appendChild(mVal);

                        if (m.detail) {
                            var mDet = document.createElement("span");
                            mDet.className = "class-metric-detail";
                            mDet.textContent = m.detail;
                            mCard.appendChild(mDet);
                        }
                        metricsBar.appendChild(mCard);
                    });
                    body.appendChild(metricsBar);
                }

                // 2. Top Controls & Rest Toolbar
                var controls = document.createElement("div");
                controls.className = "resource-controls";

                if (detectedCls && typeof ClassCatalogData !== "undefined" && ClassCatalogData.classes && ClassCatalogData.classes[detectedCls]) {
                    var syncBtn = document.createElement("button");
                    syncBtn.type = "button";
                    syncBtn.className = "btn btn-primary btn-small";
                    syncBtn.textContent = "\u2728 Sync " + detectedCls + (detectedSub ? " (" + detectedSub + ")" : "") + " Lvl " + (char.level || 1);
                    syncBtn.title = "Populate/update 5e.tools resources and class/subclass features for Level " + (char.level || 1);
                    syncBtn.addEventListener("click", function () {
                        sync5eCatalogToCharacter(char, container, meta);
                    });
                    controls.appendChild(syncBtn);
                }

                var hasMigratableSpells = (detectedCls === "Monk" || detectedCls === "Fighter" || detectedCls === "Barbarian") && char.spellcasting && char.spellcasting.isCaster;
                var hasMarkdownFeatures = (char.featuresTraits || "").indexOf("\n#") !== -1 && featList.length === 0;
                var hasUnextractedFeats = (computed.detectedFeats || []).length > 0 && !featList.some(function (f) { return f.category === "feat"; });
                if (hasMigratableSpells || hasMarkdownFeatures || hasUnextractedFeats) {
                    var normBtn = document.createElement("button");
                    normBtn.type = "button";
                    normBtn.className = "btn btn-small";
                    normBtn.textContent = "\u21c4 Normalize Feats, Race & Spells \u2192 Features";
                    normBtn.title = "Extract feats, racial traits, invocations, and non-caster spells into structured Features & Resources";
                    normBtn.addEventListener("click", function () {
                        runNormalizeClassFeatures(char, container);
                    });
                    controls.appendChild(normBtn);
                }

                var addCustomBtn = document.createElement("button");
                addCustomBtn.type = "button";
                addCustomBtn.className = "btn btn-small";
                addCustomBtn.textContent = "+ Custom Resource";
                addCustomBtn.addEventListener("click", function () {
                    char.classResources.push({ name: "", current: "1", max: "1", recharge: "Short Rest", die: "", saveDC: "", notes: "" });
                    var newMeta = saveCharacter(char);
                    renderCharacterSheetInto(char, container, newMeta);
                });
                controls.appendChild(addCustomBtn);

                var presetSelect = document.createElement("select");
                presetSelect.className = "preset-select";
                var defaultOpt = document.createElement("option");
                defaultOpt.value = "";
                defaultOpt.textContent = "+ Add 5e Resource Preset…";
                presetSelect.appendChild(defaultOpt);

                CLASS_RESOURCE_PRESETS.forEach(function (p, idx) {
                    var opt = document.createElement("option");
                    opt.value = String(idx);
                    opt.textContent = p.name + " (" + p.recharge + ")";
                    presetSelect.appendChild(opt);
                });
                presetSelect.addEventListener("change", function () {
                    if (presetSelect.value === "") return;
                    var p = CLASS_RESOURCE_PRESETS[parseInt(presetSelect.value, 10)];
                    if (p) {
                        char.classResources.push(Object.assign({}, p));
                        var newMeta = saveCharacter(char);
                        renderCharacterSheetInto(char, container, newMeta);
                    }
                });
                controls.appendChild(presetSelect);

                if (resList.length > 0) {
                    var restGroup = document.createElement("div");
                    restGroup.className = "rest-group";

                    var shortRestBtn = document.createElement("button");
                    shortRestBtn.type = "button";
                    shortRestBtn.className = "btn btn-small";
                    shortRestBtn.textContent = "\u267b Short Rest";
                    shortRestBtn.title = "Restore all Short Rest resources (e.g. Ki Points, Channel Divinity, Superiority Dice)";
                    shortRestBtn.addEventListener("click", function () {
                        triggerRest(char, container, "short");
                    });

                    var longRestBtn = document.createElement("button");
                    longRestBtn.type = "button";
                    longRestBtn.className = "btn btn-small";
                    longRestBtn.textContent = "\u2600 Long Rest";
                    longRestBtn.title = "Restore all Short Rest and Long Rest resources to full";
                    longRestBtn.addEventListener("click", function () {
                        triggerRest(char, container, "long");
                    });

                    restGroup.appendChild(shortRestBtn);
                    restGroup.appendChild(longRestBtn);
                    controls.appendChild(restGroup);
                }

                body.appendChild(controls);

                // 3. Interactive Resource Tracker Cards (with clickable pips, -1/+1, Die, Save DC)
                if (resList.length > 0) {
                    var list = document.createElement("div");
                    list.className = "class-resources-list";
                    resList.forEach(function (res, idx) {
                        var card = document.createElement("div");
                        card.className = "resource-tracker-card";

                        var topGrid = document.createElement("div");
                        topGrid.className = "resource-card-top";

                        topGrid.appendChild(createFieldGroup("Resource Pool", res.name || "", "e.g. Ki Points", function (v) {
                            char.classResources[idx].name = v;
                            saveCharacter(char);
                        }));

                        topGrid.appendChild(createFieldGroup("Recharge", res.recharge || "", "Short / Long Rest", function (v) {
                            char.classResources[idx].recharge = v;
                            saveCharacter(char);
                        }));

                        topGrid.appendChild(createFieldGroup("Die / Bonus", res.die || "", "e.g. 1d6", function (v) {
                            char.classResources[idx].die = v;
                            saveCharacter(char);
                        }));

                        topGrid.appendChild(createFieldGroup("Save DC", res.saveDC || "", "e.g. 14", function (v) {
                            char.classResources[idx].saveDC = v;
                            saveCharacter(char);
                        }));

                        topGrid.appendChild(createFieldGroup("Mechanics / Notes", res.notes || "", "Effect notes", function (v) {
                            char.classResources[idx].notes = v;
                            saveCharacter(char);
                        }));

                        var delBtn = document.createElement("button");
                        delBtn.type = "button";
                        delBtn.className = "btn btn-danger btn-small";
                        delBtn.textContent = "\u00d7";
                        delBtn.title = "Remove resource tracker";
                        delBtn.addEventListener("click", function () {
                            char.classResources.splice(idx, 1);
                            var newMeta = saveCharacter(char);
                            renderCharacterSheetInto(char, container, newMeta);
                        });
                        topGrid.appendChild(delBtn);
                        card.appendChild(topGrid);

                        // Interactive Pip & Counter bar
                        var interBar = document.createElement("div");
                        interBar.className = "resource-interactive-bar";

                        var counterWrap = document.createElement("div");
                        counterWrap.className = "resource-counter-controls";

                        var spendOneBtn = document.createElement("button");
                        spendOneBtn.type = "button";
                        spendOneBtn.className = "btn btn-small";
                        spendOneBtn.textContent = "\u22121";
                        spendOneBtn.title = "Spend 1 " + (res.name || "point");
                        spendOneBtn.addEventListener("click", function () {
                            var cVal = parseInt(char.classResources[idx].current, 10);
                            if (isNaN(cVal)) cVal = parseInt(char.classResources[idx].max, 10) || 0;
                            char.classResources[idx].current = String(Math.max(0, cVal - 1));
                            var newMeta = saveCharacter(char);
                            renderCharacterSheetInto(char, container, newMeta);
                        });

                        var curIn = document.createElement("input");
                        curIn.type = "text";
                        curIn.className = "resource-count-input";
                        curIn.value = res.current !== undefined ? res.current : "";
                        curIn.placeholder = "Cur";
                        curIn.title = "Current Remaining";
                        curIn.addEventListener("input", function () {
                            char.classResources[idx].current = curIn.value;
                            saveCharacter(char);
                        });

                        var slashSpan = document.createElement("span");
                        slashSpan.className = "resource-slash";
                        slashSpan.textContent = "/";

                        var maxIn = document.createElement("input");
                        maxIn.type = "text";
                        maxIn.className = "resource-count-input";
                        maxIn.value = res.max !== undefined ? res.max : "";
                        maxIn.placeholder = "Max";
                        maxIn.title = "Maximum Pool";
                        maxIn.addEventListener("input", function () {
                            char.classResources[idx].max = maxIn.value;
                            saveCharacter(char);
                        });

                        var gainOneBtn = document.createElement("button");
                        gainOneBtn.type = "button";
                        gainOneBtn.className = "btn btn-small";
                        gainOneBtn.textContent = "+1";
                        gainOneBtn.title = "Recover 1 " + (res.name || "point");
                        gainOneBtn.addEventListener("click", function () {
                            var cVal = parseInt(char.classResources[idx].current, 10) || 0;
                            var mVal = parseInt(char.classResources[idx].max, 10);
                            var nextVal = cVal + 1;
                            if (!isNaN(mVal) && mVal > 0) nextVal = Math.min(mVal, nextVal);
                            char.classResources[idx].current = String(nextVal);
                            var newMeta = saveCharacter(char);
                            renderCharacterSheetInto(char, container, newMeta);
                        });

                        var fullBtn = document.createElement("button");
                        fullBtn.type = "button";
                        fullBtn.className = "btn btn-small";
                        fullBtn.textContent = "Full";
                        fullBtn.title = "Reset to Max";
                        fullBtn.addEventListener("click", function () {
                            if (char.classResources[idx].max) {
                                char.classResources[idx].current = char.classResources[idx].max;
                                var newMeta = saveCharacter(char);
                                renderCharacterSheetInto(char, container, newMeta);
                            }
                        });

                        counterWrap.appendChild(spendOneBtn);
                        counterWrap.appendChild(curIn);
                        counterWrap.appendChild(slashSpan);
                        counterWrap.appendChild(maxIn);
                        counterWrap.appendChild(gainOneBtn);
                        counterWrap.appendChild(fullBtn);
                        interBar.appendChild(counterWrap);

                        // Clickable Pips (for numeric pools 1..25 like Ki Points, Rage, Superiority Dice, Sorcery Points)
                        var maxNum = parseInt(res.max, 10);
                        var curNum = parseInt(res.current, 10);
                        if (isNaN(curNum)) curNum = !isNaN(maxNum) ? maxNum : 0;

                        if (!isNaN(maxNum) && maxNum >= 1 && maxNum <= 25) {
                            var pipsWrap = document.createElement("div");
                            pipsWrap.className = "resource-pips-wrap";
                            for (var pIdx = 1; pIdx <= maxNum; pIdx++) {
                                (function (pipVal) {
                                    var pipBtn = document.createElement("button");
                                    pipBtn.type = "button";
                                    var filled = curNum >= pipVal;
                                    pipBtn.className = "resource-pip" + (filled ? " filled" : "");
                                    pipBtn.textContent = filled ? "\u25cf" : "\u25cb";
                                    pipBtn.title = (res.name || "Resource") + ": " + pipVal + " / " + maxNum;
                                    pipBtn.addEventListener("click", function () {
                                        char.classResources[idx].current = String(curNum === pipVal ? pipVal - 1 : pipVal);
                                        var newMeta = saveCharacter(char);
                                        renderCharacterSheetInto(char, container, newMeta);
                                    });
                                    pipsWrap.appendChild(pipBtn);
                                })(pIdx);
                            }
                            interBar.appendChild(pipsWrap);
                        } else if (!isNaN(maxNum) && maxNum > 25) {
                            var progWrap = document.createElement("div");
                            progWrap.className = "resource-progress-wrap";
                            var progFill = document.createElement("div");
                            progFill.className = "resource-progress-fill";
                            var pct = Math.max(0, Math.min(100, Math.round((curNum / maxNum) * 100)));
                            progFill.style.width = pct + "%";
                            progWrap.appendChild(progFill);
                            interBar.appendChild(progWrap);

                            var spend5Btn = document.createElement("button");
                            spend5Btn.type = "button";
                            spend5Btn.className = "btn btn-small";
                            spend5Btn.textContent = "\u22125";
                            spend5Btn.addEventListener("click", function () {
                                char.classResources[idx].current = String(Math.max(0, curNum - 5));
                                var newMeta = saveCharacter(char);
                                renderCharacterSheetInto(char, container, newMeta);
                            });
                            interBar.appendChild(spend5Btn);
                        }

                        // Check if 5e level progression recommends a different Max/Die/SaveDC for this resource
                        var recMatch = (computed.recommendedResources || []).find(function (rec) {
                            var rLow = (res.name || "").toLowerCase();
                            var recLow = (rec.name || "").toLowerCase();
                            return rLow && (rLow === recLow || (rLow.indexOf("ki") !== -1 && recLow.indexOf("ki") !== -1));
                        });
                        if (recMatch && (res.max !== recMatch.max || (!res.die && recMatch.die) || (!res.saveDC && recMatch.saveDC))) {
                            var syncResBtn = document.createElement("button");
                            syncResBtn.type = "button";
                            syncResBtn.className = "resource-sync-badge";
                            syncResBtn.textContent = "\u21bb Sync Lvl " + (char.level || 1) + " (" + recMatch.max + " max" + (recMatch.die ? ", " + recMatch.die : "") + (recMatch.saveDC ? ", DC " + recMatch.saveDC : "") + ")";
                            syncResBtn.addEventListener("click", function () {
                                var wasFull = char.classResources[idx].current === char.classResources[idx].max;
                                char.classResources[idx].max = recMatch.max;
                                if (wasFull || !char.classResources[idx].current) {
                                    char.classResources[idx].current = recMatch.max;
                                }
                                if (recMatch.die) char.classResources[idx].die = recMatch.die;
                                if (recMatch.saveDC) char.classResources[idx].saveDC = recMatch.saveDC;
                                var newMeta = saveCharacter(char);
                                renderCharacterSheetInto(char, container, newMeta);
                            });
                            interBar.appendChild(syncResBtn);
                        }

                        card.appendChild(interBar);
                        list.appendChild(card);
                    });
                    body.appendChild(list);
                }

                // 4. Structured Class Features, Ki Techniques & Subclass Feature Spells
                renderTrackedClassFeaturesSubsection(char, container, body, meta);
            }
        );
    }

    function renderTrackedClassFeaturesSubsection(char, container, parentBody, meta) {
        if (!char.classFeatures) char.classFeatures = [];
        var tceEnabled = isTceOptionsEnabled();
        var computed = (meta && meta.computed) || {};
        var detectedCls = computed.detectedClass || "";
        var detectedSub = computed.detectedSubclass || char.subclass || "";

        char.classFeatures.forEach(function (f) {
            enrichFeatureCatalogChoiceMetadata(f, char, detectedCls, detectedSub, char.level || 1);
        });

        var features = char.classFeatures.filter(function (f) {
            return tceEnabled || !isTceOptionalFeature(f);
        });

        var subsec = document.createElement("div");
        subsec.className = "class-features-subsection";

        var toolbar = document.createElement("div");
        toolbar.className = "class-features-toolbar";

        var h3 = document.createElement("h3");
        h3.textContent = "Tracked Class, Subclass, Racial & Feat Features";
        toolbar.appendChild(h3);

        var curFilter = featureFilterState[char.id] || "all";
        var isActiveFeat = function (f) {
            return (f.costAmount && f.costAmount > 0) ||
                !!f.resourceCost ||
                f.category === "feature_spell" ||
                (f.actionType && f.actionType.indexOf("Passive") !== 0);
        };
        var activeCount = features.filter(isActiveFeat).length;
        var spellCount = features.filter(function (f) { return f.category === "feature_spell"; }).length;
        var racialFeatCount = features.filter(function (f) { return f.category === "feat" || f.category === "racial" || f.category === "background"; }).length;
        var passiveCount = features.filter(function (f) { return !isActiveFeat(f); }).length;

        if (features.length > 0) {
            var filterPills = document.createElement("div");
            filterPills.className = "feature-filter-pills";
            [
                { id: "all", label: "All (" + features.length + ")" },
                { id: "active", label: "Actions & Resource Techs (" + activeCount + ")" },
                { id: "spells", label: "Feature Spells (" + spellCount + ")", hide: spellCount === 0 },
                { id: "feats_race", label: "Feats, Racial & Background (" + racialFeatCount + ")", hide: racialFeatCount === 0 },
                { id: "passive", label: "Passive & Traits (" + passiveCount + ")" }
            ].forEach(function (tab) {
                if (tab.hide) return;
                var fBtn = document.createElement("button");
                fBtn.type = "button";
                fBtn.className = "feature-filter-btn" + (curFilter === tab.id ? " active" : "");
                fBtn.textContent = tab.label;
                fBtn.addEventListener("click", function () {
                    featureFilterState[char.id] = tab.id;
                    renderCharacterSheetInto(char, container, meta);
                });
                filterPills.appendChild(fBtn);
            });

            var allCollapsed = features.every(function (f) { return !!f.collapsed; });
            var expAllBtn = document.createElement("button");
            expAllBtn.type = "button";
            expAllBtn.className = "feature-filter-btn";
            expAllBtn.textContent = allCollapsed ? "Expand All" : "Collapse All";
            expAllBtn.addEventListener("click", function () {
                features.forEach(function (f) { f.collapsed = !allCollapsed; });
                var newMeta = saveCharacter(char);
                renderCharacterSheetInto(char, container, newMeta);
            });
            filterPills.appendChild(expAllBtn);

            toolbar.appendChild(filterPills);
        }
        subsec.appendChild(toolbar);

        // Catalog adder + Custom feature bar
        var addBar = document.createElement("div");
        addBar.className = "resource-controls";

        var addCustomFeatBtn = document.createElement("button");
        addCustomFeatBtn.type = "button";
        addCustomFeatBtn.className = "btn btn-small";
        addCustomFeatBtn.textContent = "+ Custom Feature / Technique";
        addCustomFeatBtn.addEventListener("click", function () {
            var primaryRes = (char.classResources && char.classResources.length > 0) ? char.classResources[0].name : "";
            var newIdx = char.classFeatures.length;
            char.classFeatures.push({
                name: "",
                source: char.subclass || char.class || "Class",
                level: char.level || 1,
                category: "class",
                actionType: "Action",
                resourceName: primaryRes,
                resourceCost: "",
                costAmount: 0,
                costMax: 0,
                range: "",
                duration: "",
                description: "",
                collapsed: false
            });
            if (!editingFeatures[char.id]) editingFeatures[char.id] = {};
            editingFeatures[char.id][newIdx] = true;
            var newMeta = saveCharacter(char);
            renderCharacterSheetInto(char, container, newMeta);
        });
        addBar.appendChild(addCustomFeatBtn);

        if (typeof ClassCatalogData !== "undefined" && ClassCatalogData.classes) {
            var catSelect = document.createElement("select");
            catSelect.className = "preset-select";
            var defOpt = document.createElement("option");
            defOpt.value = "";
            defOpt.textContent = "+ Add from 5e.tools Class & Subclass Catalog…";
            catSelect.appendChild(defOpt);

            var catalogCandidates = [];
            var targetClsObj = ClassCatalogData.classes[detectedCls];
            var classesToShow = targetClsObj ? [targetClsObj] : Object.keys(ClassCatalogData.classes).sort().map(function (k) { return ClassCatalogData.classes[k]; });

            classesToShow.forEach(function (clsEntry) {
                var grpClass = document.createElement("optgroup");
                grpClass.label = clsEntry.name + " Class Features";
                (clsEntry.features || []).forEach(function (cf) {
                    if (!tceEnabled && isTceOptionalFeature(cf)) return;
                    var idx = catalogCandidates.length;
                    catalogCandidates.push(cf);
                    var opt = document.createElement("option");
                    opt.value = String(idx);
                    opt.textContent = "L" + cf.level + " " + cf.name + (cf.resourceCost ? " [" + cf.resourceCost + "]" : "") + " (" + cf.actionType + ")";
                    grpClass.appendChild(opt);
                });
                catSelect.appendChild(grpClass);

                (clsEntry.subclasses || []).forEach(function (sc) {
                    if (targetClsObj && detectedSub && sc.name.toLowerCase() !== detectedSub.toLowerCase() && sc.shortName.toLowerCase() !== detectedSub.toLowerCase()) {
                        return;
                    }
                    var grpSub = document.createElement("optgroup");
                    grpSub.label = clsEntry.name + ": " + sc.name + " (" + sc.source + ")";
                    (sc.features || []).forEach(function (scf) {
                        if (!tceEnabled && isTceOptionalFeature(scf)) return;
                        var idx = catalogCandidates.length;
                        catalogCandidates.push(scf);
                        var opt = document.createElement("option");
                        opt.value = String(idx);
                        opt.textContent = "L" + scf.level + " " + scf.name + (scf.resourceCost ? " [" + scf.resourceCost + "]" : "") + " (" + scf.actionType + ")";
                        grpSub.appendChild(opt);
                    });
                    catSelect.appendChild(grpSub);
                });
            });

            // Optional Feature Pools (Elemental Disciplines, Battle Master Maneuvers, Metamagic, Invocations, Infusions, Fighting Styles, etc.)
            Object.keys(ClassCatalogData.optionalPools || {}).forEach(function (poolCode) {
                var pool = ClassCatalogData.optionalPools[poolCode];
                var hasEldritchAdept = (computed.detectedFeats || []).indexOf("Eldritch Adept") !== -1;
                if (detectedCls && pool.className && pool.className !== detectedCls && !(poolCode === "EI" && hasEldritchAdept)) return;
                var grpPool = document.createElement("optgroup");
                grpPool.label = pool.label;
                (pool.items || []).forEach(function (item) {
                    var idx = catalogCandidates.length;
                    catalogCandidates.push(item);
                    var opt = document.createElement("option");
                    opt.value = String(idx);
                    opt.textContent = (item.level > 1 ? "L" + item.level + " " : "") + item.name + (item.resourceCost ? " [" + item.resourceCost + "]" : "");
                    grpPool.appendChild(opt);
                });
                catSelect.appendChild(grpPool);
            });

            // 5e.tools Feats Catalog
            if (ClassCatalogData.feats) {
                var grpFeats = document.createElement("optgroup");
                grpFeats.label = "5e Feats (PHB / XGE / TCE / FTD)";
                Object.keys(ClassCatalogData.feats).sort().forEach(function (ftName) {
                    var ftItem = ClassCatalogData.feats[ftName];
                    var idx = catalogCandidates.length;
                    catalogCandidates.push(ftItem);
                    var opt = document.createElement("option");
                    opt.value = String(idx);
                    opt.textContent = ftItem.name + " [" + ftItem.source + "] (" + ftItem.actionType + ")";
                    grpFeats.appendChild(opt);
                });
                catSelect.appendChild(grpFeats);
            }

            // 5e.tools Racial Traits Catalog (for detected race or all races)
            if (ClassCatalogData.races) {
                var detectedRaceName = computed.detectedRace || "";
                var raceKeys = (detectedRaceName && ClassCatalogData.races[detectedRaceName])
                    ? [detectedRaceName]
                    : Object.keys(ClassCatalogData.races).sort();
                var grpRaces = document.createElement("optgroup");
                grpRaces.label = detectedRaceName ? ("Racial Traits: " + detectedRaceName) : "5e Racial Traits";
                raceKeys.forEach(function (rk) {
                    var rObj = ClassCatalogData.races[rk];
                    (rObj.traits || []).forEach(function (rt) {
                        var idx = catalogCandidates.length;
                        catalogCandidates.push(rt);
                        var opt = document.createElement("option");
                        opt.value = String(idx);
                        opt.textContent = rObj.name + ": " + rt.name + " (" + rt.actionType + ")";
                        grpRaces.appendChild(opt);
                    });
                });
                if (grpRaces.childNodes.length > 0) {
                    catSelect.appendChild(grpRaces);
                }
            }

            // 5e.tools Background Features Catalog
            if (ClassCatalogData.backgrounds) {
                var detectedBgName = computed.detectedBackground || "";
                var bgKeys = (detectedBgName && ClassCatalogData.backgrounds[detectedBgName])
                    ? [detectedBgName]
                    : Object.keys(ClassCatalogData.backgrounds).sort();
                var grpBgs = document.createElement("optgroup");
                grpBgs.label = detectedBgName ? ("Background Feature: " + detectedBgName) : "5e Background Features";
                bgKeys.forEach(function (bk) {
                    var bObj = ClassCatalogData.backgrounds[bk];
                    (bObj.features || []).forEach(function (bf) {
                        var idx = catalogCandidates.length;
                        catalogCandidates.push(bf);
                        var opt = document.createElement("option");
                        opt.value = String(idx);
                        opt.textContent = bObj.name + ": " + bf.name;
                        grpBgs.appendChild(opt);
                    });
                });
                if (grpBgs.childNodes.length > 0) {
                    catSelect.appendChild(grpBgs);
                }
            }

            catSelect.addEventListener("change", function () {
                if (catSelect.value === "") return;
                var chosen = catalogCandidates[parseInt(catSelect.value, 10)];
                if (chosen) {
                    char.classFeatures.push(Object.assign({ collapsed: false }, chosen));
                    var newMeta = saveCharacter(char);
                    renderCharacterSheetInto(char, container, newMeta);
                }
            });
            addBar.appendChild(catSelect);
        }
        subsec.appendChild(addBar);

        if (features.length === 0) {
            var emptyHint = document.createElement("p");
            emptyHint.className = "muted-hint";
            emptyHint.textContent = detectedCls
                ? "No tracked features yet. Click \"\u2728 Sync " + detectedCls + "\" above to populate your class & specialization features from 5e.tools."
                : "No tracked features yet. Add from the 5e.tools catalog or create a custom feature.";
            subsec.appendChild(emptyHint);
            parentBody.appendChild(subsec);
            return;
        }

        var featListEl = document.createElement("div");
        featListEl.className = "class-features-list";

        char.classFeatures.forEach(function (feat, fIdx) {
            if (!tceEnabled && isTceOptionalFeature(feat)) return;
            if (curFilter === "active" && !isActiveFeat(feat)) return;
            if (curFilter === "spells" && feat.category !== "feature_spell") return;
            if (curFilter === "feats_race" && feat.category !== "feat" && feat.category !== "racial" && feat.category !== "background") return;
            if (curFilter === "passive" && isActiveFeat(feat)) return;

            var hasChoices = !!(feat.choicePool || (feat.choiceOptions && feat.choiceOptions.length > 0));
            var selectedChoices = feat.selectedChoices || [];
            var hasCost = (feat.costAmount && feat.costAmount > 0) || feat.category === "feature_spell";
            var isEditing = !!(editingFeatures[char.id] && editingFeatures[char.id][fIdx]);
            var isExpanded = !feat.collapsed || isEditing;

            var card = document.createElement("div");
            card.className = "class-feature-card" + (hasCost ? " has-cost" : "") + (hasChoices ? " has-choices" : "");

            var header = document.createElement("div");
            header.className = "class-feature-header";

            var toggleBtn = document.createElement("button");
            toggleBtn.type = "button";
            toggleBtn.className = "feature-toggle-btn";
            var chev = document.createElement("span");
            chev.className = "chevron";
            chev.textContent = isExpanded ? "\u25be" : "\u25b8";
            toggleBtn.appendChild(chev);
            var titleSpan = document.createElement("span");
            titleSpan.textContent = feat.name || "(Unnamed Feature)";
            toggleBtn.appendChild(titleSpan);
            toggleBtn.addEventListener("click", function () {
                char.classFeatures[fIdx].collapsed = !char.classFeatures[fIdx].collapsed;
                var newMeta = saveCharacter(char);
                renderCharacterSheetInto(char, container, newMeta);
            });
            header.appendChild(toggleBtn);

            var badges = document.createElement("div");
            badges.className = "feature-badges";

            if (hasChoices) {
                var choiceBadge = document.createElement("span");
                if (selectedChoices.length > 0) {
                    choiceBadge.className = "feature-badge badge-spell";
                    choiceBadge.textContent = "Chosen: " + selectedChoices.join(", ");
                } else {
                    choiceBadge.className = "feature-badge badge-action";
                    choiceBadge.textContent = "Choose " + (feat.choiceCount || 1) + "\u2026";
                }
                badges.appendChild(choiceBadge);
            }
            if (isTceOptionalFeature(feat)) {
                var tceBadge = document.createElement("span");
                tceBadge.className = "feature-badge";
                tceBadge.textContent = "TCE Optional";
                badges.appendChild(tceBadge);
            }

            if (feat.category === "feature_spell") {
                var spBadge = document.createElement("span");
                spBadge.className = "feature-badge badge-spell";
                spBadge.textContent = "Feature Spell";
                badges.appendChild(spBadge);
            } else if (feat.category === "feat") {
                var ftBadge = document.createElement("span");
                ftBadge.className = "feature-badge badge-spell";
                ftBadge.textContent = "Feat";
                badges.appendChild(ftBadge);
            } else if (feat.category === "racial") {
                var rcBadge = document.createElement("span");
                rcBadge.className = "feature-badge badge-action";
                rcBadge.textContent = "Racial Trait";
                badges.appendChild(rcBadge);
            } else if (feat.category === "background") {
                var bgBadge = document.createElement("span");
                bgBadge.className = "feature-badge";
                bgBadge.textContent = "Background";
                badges.appendChild(bgBadge);
            }
            if (feat.source) {
                var srcBadge = document.createElement("span");
                srcBadge.className = "feature-badge";
                srcBadge.textContent = feat.source;
                badges.appendChild(srcBadge);
            }
            if (feat.actionType) {
                var actBadge = document.createElement("span");
                actBadge.className = "feature-badge" + (feat.actionType !== "Passive" ? " badge-action" : "");
                actBadge.textContent = feat.actionType;
                badges.appendChild(actBadge);
            }
            if (feat.range || feat.duration) {
                var rdBadge = document.createElement("span");
                rdBadge.className = "feature-badge";
                rdBadge.textContent = [feat.range, feat.duration].filter(Boolean).join(" \u00b7 ");
                badges.appendChild(rdBadge);
            }
            if (feat.resourceCost && (!feat.costAmount || feat.costAmount <= 0)) {
                var costInfoBadge = document.createElement("span");
                costInfoBadge.className = "feature-badge";
                costInfoBadge.textContent = feat.resourceCost;
                badges.appendChild(costInfoBadge);
            }
            header.appendChild(badges);

            // One-click Spend Resource button(s) when costAmount > 0
            if (feat.costAmount && feat.costAmount > 0) {
                var resIdx = findLinkedResourceIndex(char, feat.resourceName);
                var linkedRes = resIdx >= 0 ? char.classResources[resIdx] : null;
                var curPool = linkedRes ? parseInt(linkedRes.current, 10) : NaN;
                var unit = shortResourceUnit(linkedRes ? linkedRes.name : feat.resourceName, feat.resourceCost);

                var spendGroup = document.createElement("div");
                spendGroup.className = "feature-spend-group";

                var minCost = feat.costAmount;
                var maxCost = (feat.costMax && feat.costMax > minCost && feat.costMax - minCost <= 4) ? feat.costMax : minCost;

                for (var cAmt = minCost; cAmt <= maxCost; cAmt++) {
                    (function (amt) {
                        var sBtn = document.createElement("button");
                        sBtn.type = "button";
                        sBtn.className = "btn-spend-resource";
                        sBtn.textContent = (amt === minCost ? "Spend " : "") + amt + " " + unit;
                        if (linkedRes && !isNaN(curPool) && curPool < amt) {
                            sBtn.disabled = true;
                            sBtn.title = "Insufficient " + (linkedRes.name || unit) + " (" + curPool + " left)";
                        } else {
                            sBtn.title = "Deduct " + amt + " from " + (linkedRes ? linkedRes.name : (feat.resourceName || "resource"));
                        }
                        sBtn.addEventListener("click", function () {
                            if (resIdx < 0) {
                                if (typeof Share !== "undefined" && Share.showToast) {
                                    Share.showToast("Add a \"" + (feat.resourceName || "Ki Points") + "\" resource tracker first");
                                }
                                return;
                            }
                            spendClassResource(char, container, resIdx, amt, feat.name);
                        });
                        spendGroup.appendChild(sBtn);
                    })(cAmt);
                }
                header.appendChild(spendGroup);
            }

            // Inline Player Choice Selector (for Variant Human Feat, Eldritch Invocations, Fey Touched / Magic Initiate spells, Pact Boon, Fighting Style, Arcane Shot, Arcane Archer Lore, etc.)
            if (hasChoices && typeof ClassCatalogData !== "undefined") {
                var availableOptions = getAvailableChoicesForFeature(feat);
                if (availableOptions.length > 0) {
                    var choiceSelect = document.createElement("select");
                    choiceSelect.className = "feature-choice-select";
                    var placeholderOpt = document.createElement("option");
                    placeholderOpt.value = "";
                    var maxC = feat.choiceCount || 1;
                    if (maxC === 1 && selectedChoices.length > 0) {
                        placeholderOpt.textContent = "\u2713 " + selectedChoices[0] + " (Change\u2026)";
                    } else if (maxC > 1) {
                        placeholderOpt.textContent = "+ Choose option (" + selectedChoices.length + "/" + maxC + ")\u2026";
                    } else {
                        placeholderOpt.textContent = "+ Choose option\u2026";
                    }
                    choiceSelect.appendChild(placeholderOpt);

                    availableOptions.forEach(function (optItem, oIdx) {
                        var optEl = document.createElement("option");
                        optEl.value = String(oIdx);
                        var optLabel = optItem.label || optItem.name;
                        var optRaw = optItem.rawSpellName || optLabel;
                        var isChosen = selectedChoices.some(function (c) {
                            var cLow = c.toLowerCase();
                            return cLow === optLabel.toLowerCase() || cLow === optRaw.toLowerCase();
                        });
                        optEl.textContent = (isChosen ? "\u2713 " : "") + (optItem.level && optItem.level > 1 && !optItem.rawSpellName ? "L" + optItem.level + " " : "") + optLabel;
                        choiceSelect.appendChild(optEl);
                    });

                    choiceSelect.addEventListener("change", function () {
                        if (choiceSelect.value === "") return;
                        var picked = availableOptions[parseInt(choiceSelect.value, 10)];
                        if (picked) {
                            applyFeatureChoiceSelection(char, container, meta, fIdx, picked);
                        }
                    });
                    header.appendChild(choiceSelect);
                }
            }

            var editBtn = document.createElement("button");
            editBtn.type = "button";
            editBtn.className = "btn btn-small";
            editBtn.textContent = isEditing ? "Done" : "Edit";
            editBtn.addEventListener("click", function () {
                if (!editingFeatures[char.id]) editingFeatures[char.id] = {};
                editingFeatures[char.id][fIdx] = !isEditing;
                if (editingFeatures[char.id][fIdx]) {
                    char.classFeatures[fIdx].collapsed = false;
                }
                renderCharacterSheetInto(char, container, meta);
            });
            header.appendChild(editBtn);

            var delFeatBtn = document.createElement("button");
            delFeatBtn.type = "button";
            delFeatBtn.className = "btn btn-danger btn-small";
            delFeatBtn.textContent = "\u00d7";
            delFeatBtn.title = "Remove feature";
            delFeatBtn.addEventListener("click", function () {
                char.classFeatures.splice(fIdx, 1);
                if (editingFeatures[char.id]) delete editingFeatures[char.id][fIdx];
                var newMeta = saveCharacter(char);
                renderCharacterSheetInto(char, container, newMeta);
            });
            header.appendChild(delFeatBtn);

            card.appendChild(header);

            if (isExpanded) {
                var bodyEl = document.createElement("div");
                bodyEl.className = "class-feature-body";

                if (isEditing) {
                    var editGrid = document.createElement("div");
                    editGrid.className = "feature-edit-grid";

                    editGrid.appendChild(createFieldGroup("Feature Name", feat.name || "", "e.g. Shadow Arts: Darkness", function (v) {
                        char.classFeatures[fIdx].name = v;
                        saveCharacter(char);
                    }));
                    editGrid.appendChild(createFieldGroup("Source", feat.source || "", "e.g. Way of Shadow 3", function (v) {
                        char.classFeatures[fIdx].source = v;
                        saveCharacter(char);
                    }));
                    editGrid.appendChild(createFieldGroup("Action Type", feat.actionType || "", "Action / Bonus Action / Passive", function (v) {
                        char.classFeatures[fIdx].actionType = v;
                        saveCharacter(char);
                    }));
                    editGrid.appendChild(createFieldGroup("Linked Resource Pool", feat.resourceName || "", "e.g. Ki Points", function (v) {
                        char.classFeatures[fIdx].resourceName = v;
                        saveCharacter(char);
                    }));
                    editGrid.appendChild(createFieldGroup("Cost Label", feat.resourceCost || "", "e.g. 2 Ki", function (v) {
                        char.classFeatures[fIdx].resourceCost = v;
                        saveCharacter(char);
                    }));
                    editGrid.appendChild(createFieldGroup("Cost Amount", feat.costAmount || 0, "0", function (v) {
                        var n = parseInt(v, 10);
                        char.classFeatures[fIdx].costAmount = isNaN(n) ? 0 : n;
                        saveCharacter(char);
                    }, { type: "number", min: 0, max: 20 }));
                    editGrid.appendChild(createFieldGroup("Max Cost (if variable)", feat.costMax || 0, "0", function (v) {
                        var n = parseInt(v, 10);
                        char.classFeatures[fIdx].costMax = isNaN(n) ? 0 : n;
                        saveCharacter(char);
                    }, { type: "number", min: 0, max: 20 }));
                    editGrid.appendChild(createFieldGroup("Range", feat.range || "", "e.g. 60 feet / Self", function (v) {
                        char.classFeatures[fIdx].range = v;
                        saveCharacter(char);
                    }));
                    editGrid.appendChild(createFieldGroup("Duration", feat.duration || "", "e.g. Conc, up to 10 min", function (v) {
                        char.classFeatures[fIdx].duration = v;
                        saveCharacter(char);
                    }));
                    bodyEl.appendChild(editGrid);

                    var descWrap = document.createElement("div");
                    descWrap.className = "field-group";
                    var descLbl = document.createElement("label");
                    descLbl.textContent = "Rules / Mechanics Description";
                    var descTa = document.createElement("textarea");
                    descTa.className = "medium-textarea";
                    descTa.value = feat.description || "";
                    descTa.addEventListener("input", function () {
                        char.classFeatures[fIdx].description = descTa.value;
                        saveCharacter(char);
                    });
                    descWrap.appendChild(descLbl);
                    descWrap.appendChild(descTa);
                    bodyEl.appendChild(descWrap);
                } else {
                    if (hasChoices && selectedChoices.length > 0) {
                        var choicesRow = document.createElement("div");
                        choicesRow.className = "feature-selected-choices-row";
                        var choicesLbl = document.createElement("strong");
                        choicesLbl.textContent = "Recorded Choice(s): ";
                        choicesRow.appendChild(choicesLbl);
                        selectedChoices.forEach(function (choiceLabel) {
                            var chip = document.createElement("span");
                            chip.className = "feature-choice-chip";
                            var chipText = document.createElement("span");
                            chipText.textContent = choiceLabel;
                            chip.appendChild(chipText);
                            var remBtn = document.createElement("button");
                            remBtn.type = "button";
                            remBtn.className = "feature-choice-remove";
                            remBtn.textContent = "\u00d7";
                            remBtn.title = "Remove choice " + choiceLabel;
                            remBtn.addEventListener("click", function () {
                                removeFeatureChoiceSelection(char, container, meta, fIdx, choiceLabel);
                            });
                            chip.appendChild(remBtn);
                            choicesRow.appendChild(chip);
                        });
                        bodyEl.appendChild(choicesRow);
                    }
                    if (feat.range || feat.duration || feat.resourceCost) {
                        var metaLine = document.createElement("div");
                        metaLine.className = "feature-meta-line";
                        if (feat.actionType) metaLine.innerHTML += "<span><strong>Action:</strong> " + feat.actionType + "</span>";
                        if (feat.resourceCost) metaLine.innerHTML += "<span><strong>Cost:</strong> " + feat.resourceCost + "</span>";
                        if (feat.range) metaLine.innerHTML += "<span><strong>Range:</strong> " + feat.range + "</span>";
                        if (feat.duration) metaLine.innerHTML += "<span><strong>Duration:</strong> " + feat.duration + "</span>";
                        bodyEl.appendChild(metaLine);
                    }
                    var descDiv = document.createElement("div");
                    descDiv.className = "feature-description-text";
                    descDiv.textContent = feat.description || "No description provided. Click \"Edit\" to add mechanics notes.";
                    bodyEl.appendChild(descDiv);
                }

                card.appendChild(bodyEl);
            }

            featListEl.appendChild(card);
        });

        subsec.appendChild(featListEl);
        parentBody.appendChild(subsec);
    }

    function renderSpellcastingSection(char, container, meta) {
        if (!isSectionActive(char, meta, "spellcasting")) return;

        var sc = char.spellcasting;
        var activeLevelsCount = 0;
        (sc.levels || []).forEach(function (sl) {
            if (meta.usage && meta.usage["spell_level_" + sl.level]) {
                activeLevelsCount++;
            }
        });

        var summaryParts = [];
        if (sc.castingAbility) summaryParts.push("Casting " + sc.castingAbility);
        if (sc.spellSaveDC) summaryParts.push("Save DC " + sc.spellSaveDC);
        if (sc.spellAttackBonus || char.attackBonus) summaryParts.push("Spell Atk " + (sc.spellAttackBonus || char.attackBonus));
        if (activeLevelsCount > 0) summaryParts.push(activeLevelsCount + " spell level(s)");

        buildCollapsibleSection(
            char,
            container,
            "spellcasting",
            "Spellcasting & Spellbook",
            summaryParts.join(" \u00b7 ") || "Caster",
            !!(meta.usage && meta.usage["spellcasting"]),
            function (body) {
                var computed = (meta && meta.computed) || {};
                if (computed.detectedClass === "Monk" || computed.detectedClass === "Barbarian" || (computed.detectedClass === "Fighter" && computed.detectedSubclass !== "Eldritch Knight")) {
                    var migrateBanner = document.createElement("div");
                    migrateBanner.className = "noncaster-spell-banner";
                    var bannerText = document.createElement("span");
                    bannerText.textContent = computed.detectedClass + (computed.detectedSubclass ? " (" + computed.detectedSubclass + ")" : "") + " detected: Are these spells actually Ki / racial / specialization features or notes?";
                    migrateBanner.appendChild(bannerText);

                    var migrateBtn = document.createElement("button");
                    migrateBtn.type = "button";
                    migrateBtn.className = "btn btn-primary btn-small";
                    migrateBtn.textContent = "\u21c4 Normalize Spells & Notes \u2192 Class Features";
                    migrateBtn.addEventListener("click", function () {
                        runNormalizeClassFeatures(char, container);
                    });
                    migrateBanner.appendChild(migrateBtn);
                    body.appendChild(migrateBanner);
                }

                var statsBar = document.createElement("div");
                statsBar.className = "spellcasting-stats-bar";

                var casterToggleWrap = document.createElement("label");
                casterToggleWrap.className = "caster-checkbox-label";
                var casterCb = document.createElement("input");
                casterCb.type = "checkbox";
                casterCb.checked = !!sc.isCaster;
                casterCb.addEventListener("change", function () {
                    char.spellcasting.isCaster = casterCb.checked;
                    saveCharacter(char);
                });
                casterToggleWrap.appendChild(casterCb);
                var cbSpan = document.createElement("span");
                cbSpan.textContent = "Spellcaster";
                casterToggleWrap.appendChild(cbSpan);
                statsBar.appendChild(casterToggleWrap);

                statsBar.appendChild(createFieldGroup("Casting Ability Mod", sc.castingAbility, "+3", function (v) {
                    char.spellcasting.castingAbility = v;
                    saveCharacter(char);
                }));

                statsBar.appendChild(createFieldGroup("Spell Save DC", sc.spellSaveDC, "14", function (v) {
                    char.spellcasting.spellSaveDC = v;
                    saveCharacter(char);
                }));

                statsBar.appendChild(createFieldGroup("Spell Attack Bonus", sc.spellAttackBonus || char.attackBonus, "+6", function (v) {
                    char.spellcasting.spellAttackBonus = v;
                    char.attackBonus = v;
                    saveCharacter(char);
                }));

                body.appendChild(statsBar);

                // Render ONLY spell levels that are used or explicitly opened!
                var levelsGrid = document.createElement("div");
                levelsGrid.className = "spell-levels-grid";

                var unusedLevels = [];

                (sc.levels || []).forEach(function (sl, lvlIdx) {
                    var key = "spell_level_" + sl.level;
                    var levelUsed = !!(meta.usage && meta.usage[key]);
                    var levelActive = levelUsed || isOpened(char.id, key);

                    if (!levelActive) {
                        unusedLevels.push(sl.level);
                        return;
                    }

                    var levelExpanded = isSectionExpanded(char, key);
                    var card = document.createElement("div");
                    card.className = "spell-level-card" + (levelExpanded ? " expanded" : " collapsed");

                    var cardHead = document.createElement("button");
                    cardHead.type = "button";
                    cardHead.className = "spell-level-header";

                    var titleText = sl.level === 0 ? "Cantrips (Level 0)" : "Level " + sl.level + " Spells";
                    var subSummary = sl.Spells ? sl.Spells.length : (sl.spells ? sl.spells.length : 0);
                    var badgeBits = [];
                    if (sl.level > 0 && (sl.slotsRemaining || sl.slotsTotal)) {
                        badgeBits.push("Slots " + (sl.slotsRemaining || "0") + "/" + (sl.slotsTotal || "0"));
                    }
                    if (sl.preparedCount) {
                        badgeBits.push("Prep " + sl.preparedCount);
                    }
                    badgeBits.push(subSummary + " spell(s)");

                    var levelChevron = document.createElement("span");
                    levelChevron.className = "chevron";
                    levelChevron.textContent = levelExpanded ? "\u25be" : "\u25b8";
                    var levelTitle = document.createElement("strong");
                    levelTitle.textContent = titleText;
                    var levelBadge = document.createElement("span");
                    levelBadge.className = "section-summary-badge";
                    levelBadge.textContent = badgeBits.join(" \u00b7 ");
                    cardHead.appendChild(levelChevron);
                    cardHead.appendChild(levelTitle);
                    cardHead.appendChild(levelBadge);

                    cardHead.addEventListener("click", function () {
                        toggleSection(char, container, key);
                    });
                    card.appendChild(cardHead);

                    if (levelExpanded) {
                        var cardBody = document.createElement("div");
                        cardBody.className = "spell-level-body";

                        if (sl.level > 0) {
                            var slotRow = document.createElement("div");
                            slotRow.className = "spell-slots-row";
                            slotRow.appendChild(createFieldGroup("Slots Total", sl.slotsTotal, "0", function (v) {
                                char.spellcasting.levels[lvlIdx].slotsTotal = v;
                                saveCharacter(char);
                            }));
                            slotRow.appendChild(createFieldGroup("Slots Left", sl.slotsRemaining, "0", function (v) {
                                char.spellcasting.levels[lvlIdx].slotsRemaining = v;
                                saveCharacter(char);
                            }));
                            slotRow.appendChild(createFieldGroup("Prepared", sl.preparedCount, "", function (v) {
                                char.spellcasting.levels[lvlIdx].preparedCount = v;
                                saveCharacter(char);
                            }));
                            cardBody.appendChild(slotRow);
                        }

                        var spellList = document.createElement("div");
                        spellList.className = "spell-list";
                        (sl.spells || []).forEach(function (sp, sIdx) {
                            var sRow = document.createElement("div");
                            sRow.className = "spell-item-row";

                            var sInput = document.createElement("input");
                            sInput.type = "text";
                            sInput.value = sp;
                            sInput.placeholder = sl.level === 0 ? "Cantrip name" : "Spell name";
                            sInput.addEventListener("input", function () {
                                char.spellcasting.levels[lvlIdx].spells[sIdx] = sInput.value;
                                saveCharacter(char);
                            });

                            var toFeatBtn = document.createElement("button");
                            toFeatBtn.type = "button";
                            toFeatBtn.className = "btn btn-small";
                            toFeatBtn.textContent = "\u2192 Feature";
                            toFeatBtn.title = "Move this spell to Class Features (attaching 5e.tools spell details)";
                            toFeatBtn.addEventListener("click", function () {
                                convertSingleSpellToClassFeature(char, container, lvlIdx, sIdx);
                            });

                            var sDel = document.createElement("button");
                            sDel.type = "button";
                            sDel.className = "btn btn-danger btn-small";
                            sDel.textContent = "\u00d7";
                            sDel.addEventListener("click", function () {
                                char.spellcasting.levels[lvlIdx].spells.splice(sIdx, 1);
                                var newMeta = saveCharacter(char);
                                renderCharacterSheetInto(char, container, newMeta);
                            });

                            sRow.appendChild(sInput);
                            sRow.appendChild(toFeatBtn);
                            sRow.appendChild(sDel);
                            spellList.appendChild(sRow);
                        });
                        cardBody.appendChild(spellList);

                        var addSpellBtn = document.createElement("button");
                        addSpellBtn.type = "button";
                        addSpellBtn.className = "btn btn-small";
                        addSpellBtn.textContent = sl.level === 0 ? "+ Add Cantrip" : "+ Add Level " + sl.level + " Spell";
                        addSpellBtn.addEventListener("click", function () {
                            char.spellcasting.levels[lvlIdx].spells.push("");
                            var newMeta = saveCharacter(char);
                            renderCharacterSheetInto(char, container, newMeta);
                        });
                        cardBody.appendChild(addSpellBtn);

                        card.appendChild(cardBody);
                    }

                    levelsGrid.appendChild(card);
                });

                body.appendChild(levelsGrid);

                // Unused spell levels stay tucked away as compact pills
                if (unusedLevels.length > 0) {
                    var addLevelBar = document.createElement("div");
                    addLevelBar.className = "unused-spell-levels-bar";
                    var lbl = document.createElement("span");
                    lbl.className = "unused-bar-label";
                    lbl.textContent = "Unused spell levels:";
                    addLevelBar.appendChild(lbl);

                    unusedLevels.forEach(function (lvl) {
                        var btn = document.createElement("button");
                        btn.type = "button";
                        btn.className = "pill-btn";
                        btn.textContent = lvl === 0 ? "+ Cantrips" : "+ Level " + lvl;
                        btn.addEventListener("click", function () {
                            var key = "spell_level_" + lvl;
                            char.expandedSections[key] = true;
                            markOpened(char.id, key, true);
                            if (char.spellcasting.levels[lvl].spells.length === 0) {
                                char.spellcasting.levels[lvl].spells.push("");
                            }
                            var newMeta = saveCharacter(char);
                            renderCharacterSheetInto(char, container, newMeta);
                        });
                        addLevelBar.appendChild(btn);
                    });
                    body.appendChild(addLevelBar);
                }
            }
        );
    }

    function renderFeaturesAndEquipment(char, container, meta) {
        var grid = document.createElement("div");
        grid.className = "core-columns";
        // Left: Features & Traits + Proficiencies & Languages
        var featSection = document.createElement("section");
        featSection.className = "sheet-section features-section";

        var featH2 = document.createElement("h2");
        featH2.textContent = "Features, Traits & Invocations";
        featSection.appendChild(featH2);

        var featArea = document.createElement("textarea");
        featArea.className = "tall-textarea";
        featArea.value = char.featuresTraits || "";
        featArea.placeholder = "Class features, racial traits, feats, invocations…";
        featArea.addEventListener("input", function () {
            char.featuresTraits = featArea.value;
            saveCharacter(char);
        });
        featSection.appendChild(featArea);

        // Proficiencies & Languages sub-block
        var profH3 = document.createElement("h3");
        profH3.textContent = "Proficiencies & Languages";
        featSection.appendChild(profH3);

        var langRow = document.createElement("div");
        langRow.className = "tag-editor-group";
        var langLbl = document.createElement("label");
        langLbl.textContent = "Languages (comma-separated)";
        var langInput = document.createElement("input");
        langInput.type = "text";
        langInput.value = (char.languages || []).join(", ");
        langInput.placeholder = "Common, Elvish, Sylvan…";
        langInput.addEventListener("input", function () {
            char.languages = langInput.value
                .split(",")
                .map(function (s) { return s.trim(); })
                .filter(Boolean);
            saveCharacter(char);
        });
        langRow.appendChild(langLbl);
        langRow.appendChild(langInput);
        featSection.appendChild(langRow);

        var profRow = document.createElement("div");
        profRow.className = "tag-editor-group";
        var profLbl = document.createElement("label");
        profLbl.textContent = "Armor, Weapon & Tool Proficiencies (one per line)";
        var profArea = document.createElement("textarea");
        profArea.rows = 4;
        profArea.value = (char.proficiencies || []).join("\n");
        profArea.placeholder = "Light Armor\nSimple Weapons\nDisguise Kit";
        profArea.addEventListener("input", function () {
            char.proficiencies = profArea.value
                .split("\n")
                .map(function (s) { return s.trim(); })
                .filter(Boolean);
            saveCharacter(char);
        });
        profRow.appendChild(profLbl);
        profRow.appendChild(profArea);
        featSection.appendChild(profRow);

        grid.appendChild(featSection);

        // Right: Equipment & Currency
        var equipSection = document.createElement("section");
        equipSection.className = "sheet-section equipment-section";

        var eqHeader = document.createElement("div");
        eqHeader.className = "section-title-row";
        var eqH2 = document.createElement("h2");
        eqH2.textContent = "Equipment & Currency";
        eqHeader.appendChild(eqH2);

        var weightBadge = document.createElement("span");
        weightBadge.className = "section-summary-badge";
        weightBadge.setAttribute("data-computed", "total-weight");
        weightBadge.textContent = meta.computed.totalWeight + " / " + meta.computed.maxCarryWeight + " lbs";
        eqHeader.appendChild(weightBadge);

        var addEqBtn = document.createElement("button");
        addEqBtn.type = "button";
        addEqBtn.className = "btn btn-small";
        addEqBtn.textContent = "+ Add Item";
        addEqBtn.addEventListener("click", function () {
            char.equipment.push({ name: "", location: "", weight: "" });
            var newMeta = saveCharacter(char);
            renderCharacterSheetInto(char, container, newMeta);
        });
        eqHeader.appendChild(addEqBtn);
        equipSection.appendChild(eqHeader);

        // Currency bar
        equipSection.appendChild(buildCurrencyBar(char, function () {
            char.currency = char.currency || {};
            return char.currency;
        }));

        if (char.equipment && char.equipment.length > 0) {
            equipSection.appendChild(buildEquipmentListTable(char, function () {
                char.equipment = char.equipment || [];
                return char.equipment;
            }, function () {
                var newMeta = saveCharacter(char);
                renderCharacterSheetInto(char, container, newMeta);
            }));
        }

        grid.appendChild(equipSection);
        container.appendChild(grid);

        renderExtraInventories(char, container, meta);
    }

    var COIN_TYPES = [
        { key: "cp", label: "CP" },
        { key: "sp", label: "SP" },
        { key: "ep", label: "EP" },
        { key: "gp", label: "GP" },
        { key: "pp", label: "PP" }
    ];

    function buildCurrencyBar(char, getHolder) {
        var bar = document.createElement("div");
        bar.className = "currency-grid";
        COIN_TYPES.forEach(function (coin) {
            bar.appendChild(createFieldGroup(coin.label, getHolder()[coin.key], "0", function (v) {
                getHolder()[coin.key] = v;
                saveCharacter(char);
            }));
        });
        return bar;
    }

    // IMPORTANT: all mutation handlers below access character data through index-based
    // lookups (e.g. char.inventories[invIdx]) rather than captured object references.
    // saveCharacter() replaces the entire character object graph on every save
    // (Object.assign(char, JSON.parse(updated))), which orphans any captured references.
    function buildEquipmentListTable(char, getItems, onStructureChange, inventoryIndex) {
        var hasTargets = (char.inventories || []).length > 0;
        var sourceIndex = inventoryIndex === undefined ? -1 : inventoryIndex;
        var table = document.createElement("div");
        table.className = "tabular-list";
        var th = document.createElement("div");
        th.className = "equip-row equip-header" + (hasTargets ? " equip-row-movable" : "");
        th.innerHTML = "<span>Item</span><span>Location / Notes</span><span>Wt (lb)</span><span></span>";
        table.appendChild(th);

        getItems().forEach(function (item, idx) {
            var row = document.createElement("div");
            row.className = "equip-row" + (hasTargets ? " equip-row-movable" : "");

            var nIn = document.createElement("input");
            nIn.type = "text";
            nIn.value = item.name || "";
            nIn.placeholder = "Item name";
            nIn.addEventListener("input", function () {
                getItems()[idx].name = nIn.value;
                saveCharacter(char);
            });

            var lIn = document.createElement("input");
            lIn.type = "text";
            lIn.value = item.location || "";
            lIn.placeholder = "Worn / Belt / Bag";
            lIn.addEventListener("input", function () {
                getItems()[idx].location = lIn.value;
                saveCharacter(char);
            });

            var wIn = document.createElement("input");
            wIn.type = "text";
            wIn.value = item.weight || "";
            wIn.placeholder = "0";
            wIn.addEventListener("input", function () {
                getItems()[idx].weight = wIn.value;
                saveCharacter(char);
            });

            var delBtn = document.createElement("button");
            delBtn.type = "button";
            delBtn.className = "btn btn-danger btn-small";
            delBtn.textContent = "\u00d7";
            delBtn.addEventListener("click", function () {
                getItems().splice(idx, 1);
                onStructureChange();
            });

            row.appendChild(nIn);
            row.appendChild(lIn);
            row.appendChild(wIn);
            var actions = document.createElement("div");
            actions.className = "equipment-item-actions";
            if (hasTargets) {
                var move = document.createElement("select");
                move.className = "move-inventory-item";
                move.setAttribute("aria-label", "Move " + (item.name || "item") + " to inventory");
                var none = document.createElement("option");
                none.value = "";
                none.textContent = "Move…";
                move.appendChild(none);
                function targetOption(value, label) {
                    var option = document.createElement("option");
                    option.value = String(value);
                    option.textContent = label;
                    move.appendChild(option);
                }
                if (sourceIndex !== -1) targetOption(-1, "Worn / Held");
                char.inventories.forEach(function (inventory, i) {
                    if (i !== sourceIndex) targetOption(i, inventory.title || ("Inventory " + (i + 1)));
                });
                move.addEventListener("change", function () {
                    if (move.value === "") return;
                    var to = Number(move.value);
                    if (!Number.isInteger(to) || to === sourceIndex || to < -1 || to >= char.inventories.length) return;
                    var moved = getItems().splice(idx, 1)[0];
                    if (!moved) return;
                    if (to === -1) {
                        char.equipment = char.equipment || [];
                        char.equipment.push(moved);
                    } else {
                        getInventory(char, to).items.push(moved);
                    }
                    onStructureChange();
                });
                actions.appendChild(move);
            }
            actions.appendChild(delBtn);
            row.appendChild(actions);
            table.appendChild(row);
        });
        return table;
    }

    // Renders the "Additional Inventories" section: an arbitrary number of extra
    // containers (backpacks, carts, chests), each with a title, an encumbrance
    // toggle, its own currency, and its own item list.
    function renderExtraInventories(char, container, meta) {
        char.inventories = char.inventories || [];

        var section = document.createElement("section");
        section.className = "sheet-section inventories-section";

        var header = document.createElement("div");
        header.className = "section-title-row";
        var h2 = document.createElement("h2");
        h2.textContent = "Additional Inventories";
        header.appendChild(h2);

        var addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "btn btn-small";
        addBtn.textContent = "+ Add Inventory";
        addBtn.addEventListener("click", function () {
            char.inventories.push({ title: "", countsTowardEncumbrance: true, items: [] });
            var newMeta = saveCharacter(char);
            renderCharacterSheetInto(char, container, newMeta);
        });
        header.appendChild(addBtn);
        section.appendChild(header);

        char.inventories.forEach(function (inv, invIdx) {
            section.appendChild(buildExtraInventoryBlock(char, invIdx, container, meta));
        });

        container.appendChild(section);
    }

    // Returns the extra inventory at idx, ensuring its items/currency sub-objects exist.
    function getInventory(char, idx) {
        char.inventories = char.inventories || [];
        var inv = char.inventories[idx];
        if (!inv.items) inv.items = [];
        if (!inv.currency) inv.currency = {};
        return inv;
    }

    function buildExtraInventoryBlock(char, invIdx, container, meta) {
        var inv = getInventory(char, invIdx);

        var wrap = document.createElement("div");
        wrap.className = "extra-inventory";

        var head = document.createElement("div");
        head.className = "extra-inventory-header";

        var titleIn = document.createElement("input");
        titleIn.type = "text";
        titleIn.className = "extra-inventory-title";
        titleIn.value = inv.title || "";
        titleIn.placeholder = "Backpack, Cart, Chest\u2026";
        titleIn.addEventListener("input", function () {
            getInventory(char, invIdx).title = titleIn.value;
            saveCharacter(char);
        });
        head.appendChild(titleIn);

        var addInvItemBtn = document.createElement("button");
        addInvItemBtn.type = "button";
        addInvItemBtn.className = "btn btn-small";
        addInvItemBtn.textContent = "+ Add Item";
        addInvItemBtn.addEventListener("click", function () {
            getInventory(char, invIdx).items.push({ name: "", location: "", weight: "" });
            var newMeta = saveCharacter(char);
            renderCharacterSheetInto(char, container, newMeta);
        });
        head.appendChild(addInvItemBtn);

        var encWrap = document.createElement("label");
        encWrap.className = "encumber-toggle";
        encWrap.title = "When checked, this inventory's item weights count toward the encumbrance total (e.g. a backpack does; a cart being pulled does not).";
        var encCb = document.createElement("input");
        encCb.type = "checkbox";
        encCb.checked = !!inv.countsTowardEncumbrance;
        encCb.addEventListener("change", function () {
            getInventory(char, invIdx).countsTowardEncumbrance = encCb.checked;
            saveCharacter(char);
        });
        encWrap.appendChild(encCb);
        var encSpan = document.createElement("span");
        encSpan.textContent = "Counts toward encumbrance";
        encWrap.appendChild(encSpan);
        head.appendChild(encWrap);

        var wBadge = document.createElement("span");
        wBadge.className = "section-summary-badge";
        wBadge.setAttribute("data-inv-weight", String(invIdx));
        var initialWeight = meta && meta.computed && meta.computed.inventoryWeights
            ? meta.computed.inventoryWeights[invIdx] : 0;
        wBadge.textContent = (initialWeight || 0) + " lbs";
        head.appendChild(wBadge);

        var delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn btn-danger btn-small";
        delBtn.textContent = "\u00d7";
        delBtn.title = "Remove this inventory";
        delBtn.addEventListener("click", function () {
            char.inventories.splice(invIdx, 1);
            var newMeta = saveCharacter(char);
            renderCharacterSheetInto(char, container, newMeta);
        });
        head.appendChild(delBtn);

        wrap.appendChild(head);
        var details = document.createElement("div");
        details.className = "extra-inventory-details";
        var parent = inv.foundryParentId && char.inventories.find(function (candidate) {
            return candidate.foundryId === inv.foundryParentId;
        });
        if (parent) {
            var inside = document.createElement("span");
            inside.className = "muted-hint";
            inside.textContent = "Inside " + (parent.title || "another inventory");
            details.appendChild(inside);
        }
        var shellLabel = document.createElement("label");
        shellLabel.textContent = "Empty weight (lb)";
        var shell = document.createElement("input");
        shell.type = "text";
        shell.inputMode = "decimal";
        shell.value = inv.containerWeight || "";
        shell.placeholder = "0";
        shell.addEventListener("input", function () {
            getInventory(char, invIdx).containerWeight = shell.value;
            saveCharacter(char);
        });
        shellLabel.appendChild(shell);
        details.appendChild(shellLabel);
        wrap.appendChild(details);
        wrap.appendChild(buildCurrencyBar(char, function () {
            return getInventory(char, invIdx).currency;
        }));
        wrap.appendChild(buildEquipmentListTable(char, function () {
            return getInventory(char, invIdx).items;
        }, function () {
            var newMeta = saveCharacter(char);
            renderCharacterSheetInto(char, container, newMeta);
        }, invIdx));
        return wrap;
    }

    function renderOptionalNoteSections(char, container, meta) {
        // 1. Tome / Grimoire / Spellbook / Scrolls Notes (__txt_other_notes)
        if (isSectionActive(char, meta, "spellbook_notes")) {
            buildCollapsibleSection(
                char,
                container,
                "spellbook_notes",
                "Tome, Grimoire & Scrolls Notes",
                firstLinePreview(char.spellbookNotes),
                !!(meta.usage && meta.usage["spellbook_notes"]),
                function (body) {
                    var ta = document.createElement("textarea");
                    ta.className = "medium-textarea";
                    ta.value = char.spellbookNotes || "";
                    ta.placeholder = "Pact of the Tome rituals, Wizard spellbook pages, scrolls…";
                    ta.addEventListener("input", function () {
                        char.spellbookNotes = ta.value;
                        saveCharacter(char);
                    });
                    body.appendChild(ta);
                }
            );
        }

        // 2. Companion / Mount / Cart / Extra Containers (__txt_character_2)
        if (isSectionActive(char, meta, "companion_inventory")) {
            buildCollapsibleSection(
                char,
                container,
                "companion_inventory",
                "Companion, Mount, Cart & Containers",
                firstLinePreview(char.companionInventory),
                !!(meta.usage && meta.usage["companion_inventory"]),
                function (body) {
                    var ta = document.createElement("textarea");
                    ta.className = "medium-textarea";
                    ta.value = char.companionInventory || "";
                    ta.placeholder = "Mount/cart contents, familiar stats, chest/backpack breakdown…";
                    ta.addEventListener("input", function () {
                        char.companionInventory = ta.value;
                        saveCharacter(char);
                    });
                    body.appendChild(ta);
                }
            );
        }

        // 3. Personality, Ideals, Bonds & Flaws
        if (isSectionActive(char, meta, "personality")) {
            buildCollapsibleSection(
                char,
                container,
                "personality",
                "Personality, Ideals, Bonds & Flaws",
                firstLinePreview(char.personality.traits || char.personality.ideals || char.personality.bonds || char.personality.flaws),
                !!(meta.usage && meta.usage["personality"]),
                function (body) {
                    var pGrid = document.createElement("div");
                    pGrid.className = "personality-grid";
                    [
                        { prop: "traits", label: "Personality Traits" },
                        { prop: "ideals", label: "Ideals" },
                        { prop: "bonds", label: "Bonds" },
                        { prop: "flaws", label: "Flaws" }
                    ].forEach(function (item) {
                        var wrap = document.createElement("div");
                        wrap.className = "field-group";
                        var lbl = document.createElement("label");
                        lbl.textContent = item.label;
                        var ta = document.createElement("textarea");
                        ta.rows = 3;
                        ta.value = char.personality[item.prop] || "";
                        ta.addEventListener("input", function () {
                            char.personality[item.prop] = ta.value;
                            saveCharacter(char);
                        });
                        wrap.appendChild(lbl);
                        wrap.appendChild(ta);
                        pGrid.appendChild(wrap);
                    });
                    body.appendChild(pGrid);
                }
            );
        }

        // 4. Quests & Statblock (__txt_statblock)
        if (isSectionActive(char, meta, "quests_statblock")) {
            buildCollapsibleSection(
                char,
                container,
                "quests_statblock",
                "Quests & Statblock",
                firstLinePreview(char.questsStatblock),
                !!(meta.usage && meta.usage["quests_statblock"]),
                function (body) {
                    var ta = document.createElement("textarea");
                    ta.className = "medium-textarea";
                    ta.value = char.questsStatblock || "";
                    ta.placeholder = "Active quests, clues, or forum statblock…";
                    ta.addEventListener("input", function () {
                        char.questsStatblock = ta.value;
                        saveCharacter(char);
                    });
                    body.appendChild(ta);
                }
            );
        }

        // 5. Campaign & Session Notes (__txt_character_1)
        if (isSectionActive(char, meta, "campaign_notes")) {
            buildCollapsibleSection(
                char,
                container,
                "campaign_notes",
                "Campaign & Session Notes",
                firstLinePreview(char.campaignNotes),
                !!(meta.usage && meta.usage["campaign_notes"]),
                function (body) {
                    var ta = document.createElement("textarea");
                    ta.className = "medium-textarea";
                    ta.value = char.campaignNotes || "";
                    ta.placeholder = "NPCs, locations, session logs…";
                    ta.addEventListener("input", function () {
                        char.campaignNotes = ta.value;
                        saveCharacter(char);
                    });
                    body.appendChild(ta);
                }
            );
        }

        // 6. Private Notes (__txt_private_notes)
        if (isSectionActive(char, meta, "private_notes")) {
            buildCollapsibleSection(
                char,
                container,
                "private_notes",
                "Private Notes",
                firstLinePreview(char.privateNotes),
                !!(meta.usage && meta.usage["private_notes"]),
                function (body) {
                    var ta = document.createElement("textarea");
                    ta.className = "medium-textarea";
                    ta.value = char.privateNotes || "";
                    ta.placeholder = "Backstory secrets, private notes…";
                    ta.addEventListener("input", function () {
                        char.privateNotes = ta.value;
                        saveCharacter(char);
                    });
                    body.appendChild(ta);
                }
            );
        }
    }

    function renderUnusedSectionsDrawer(char, container, meta) {
        var unused = OPTIONAL_SECTION_META.filter(function (item) {
            return !isSectionActive(char, meta, item.key);
        });

        if (unused.length === 0) return;

        var drawer = document.createElement("div");
        drawer.className = "unused-sections-drawer";

        var label = document.createElement("span");
        label.className = "unused-bar-label";
        label.textContent = "Hidden class & optional fields (click to enable & expand):";
        drawer.appendChild(label);

        var pillsWrap = document.createElement("div");
        pillsWrap.className = "unused-pills-wrap";

        unused.forEach(function (item) {
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "pill-btn";
            btn.textContent = "+ " + item.label;
            btn.addEventListener("click", function () {
                activateOptionalSection(char, container, item.key);
            });
            pillsWrap.appendChild(btn);
        });

        drawer.appendChild(pillsWrap);
        container.appendChild(drawer);
    }

    function firstLinePreview(str) {
        if (!str) return "";
        var lines = str.split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
        if (lines.length === 0) return "";
        var first = lines[0].replace(/^=+|=+$/g, "").trim();
        if (first.length > 44) {
            first = first.substring(0, 44) + "…";
        }
        return first;
    }

    function renderCharacterSheetInto(char, targetContainer, precomputedMeta) {
        var meta = precomputedMeta;
        if (!meta) {
            var res = JSON.parse(updateCharacter(JSON.stringify(char)));
            if (!res.error) {
                Object.assign(char, JSON.parse(res.character));
                meta = res;
            }
        }

        targetContainer.innerHTML = "";

        var root = document.createElement("div");
        root.className = "character-sheet-root";
        root.setAttribute("data-char-root", char.id);
        Theme.applySheetTheme(root, char);

        var warningsBox = document.createElement("div");
        warningsBox.className = "warnings-box";
        warningsBox.style.display = "none";
        root.appendChild(warningsBox);

        renderIdentitySection(char, root, meta);
        renderVitalsSection(char, root, meta);
        renderAbilitiesAndSkills(char, root, meta);
        renderAttacksSection(char, root, meta);
        renderClassResourcesSection(char, root, meta);
        renderSpellcastingSection(char, root, meta);
        renderFeaturesAndEquipment(char, root, meta);
        renderOptionalNoteSections(char, root, meta);
        renderUnusedSectionsDrawer(char, root, meta);

        targetContainer.appendChild(root);
        renderWarningsBanner(root, (meta && meta.warnings) || []);
    }

    function renderCharacterSheet(char) {
        var content = document.getElementById("content");
        renderCharacterSheetInto(char, content);
    }

    return {
        renderCharacterSheet: renderCharacterSheet,
        renderCharacterSheetInto: renderCharacterSheetInto,
        saveCharacter: saveCharacter
    };
})();
