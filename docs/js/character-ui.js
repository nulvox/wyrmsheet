"use strict";

var CharacterUI = (function () {
    // Track sections temporarily opened by the user in this session before they type into them.
    // Keyed by char.id -> { sectionKey: true }
    var sessionOpened = {};

    var CLASS_RESOURCE_PRESETS = [
        { name: "Rage", current: "2", max: "2", recharge: "Long Rest", notes: "+2 melee damage, physical resistance" },
        { name: "Bardic Inspiration", current: "3", max: "3", recharge: "Long/Short Rest", notes: "d6 / d8 / d10 / d12 bonus die" },
        { name: "Channel Divinity", current: "1", max: "1", recharge: "Short Rest", notes: "Cleric / Paladin sacred channel" },
        { name: "Wild Shape", current: "2", max: "2", recharge: "Short Rest", notes: "Druid beast transformation" },
        { name: "Action Surge / Second Wind", current: "1", max: "1", recharge: "Short Rest", notes: "Fighter burst resource" },
        { name: "Superiority Dice", current: "4", max: "4", recharge: "Short Rest", notes: "Battle Master d8 maneuvers" },
        { name: "Ki Points", current: "4", max: "4", recharge: "Short Rest", notes: "Flurry of Blows, Patient Defense, Step of the Wind" },
        { name: "Lay on Hands Pool", current: "20", max: "20", recharge: "Long Rest", notes: "5 × Paladin level healing pool" },
        { name: "Sorcery Points", current: "4", max: "4", recharge: "Long Rest", notes: "Font of Magic & Metamagic" },
        { name: "Pact Magic / Invocations", current: "2", max: "2", recharge: "Short Rest", notes: "Warlock Pact slots & invocation uses" },
        { name: "Arcane Recovery", current: "1", max: "1", recharge: "Long Rest", notes: "Wizard slot recovery on short rest" }
    ];

    var OPTIONAL_SECTION_META = [
        { key: "deity", label: "Deity / Patron" },
        { key: "experience_points", label: "Experience Points (XP)" },
        { key: "death_saves", label: "Death Saves" },
        { key: "class_resources", label: "Class Resources (Ki, Rage, Sorcery…)" },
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

        var input = document.createElement("input");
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

    function renderIdentitySection(char, container, meta) {
        var section = document.createElement("section");
        section.className = "sheet-section identity-section";

        var topRow = document.createElement("div");
        topRow.className = "identity-grid";

        var nameField = createFieldGroup("Character Name", char.name, "Character Name", function (v) {
            char.name = v;
            TabManager.renameTab(char.id, char.name || "Unnamed");
            saveCharacter(char);
        }, { className: "field-name" });

        var classField = createFieldGroup("Class & Subclass", char.class, "e.g. Archfey Warlock (Titania)", function (v) {
            char.class = v;
            saveCharacter(char);
        }, { className: "field-class" });

        var levelField = createFieldGroup("Level", char.level, "1", function (v) {
            var n = parseInt(v, 10);
            if (!isNaN(n)) {
                char.level = n;
                char.proficiencyBonus = Math.max(2, 2 + Math.floor((Math.min(20, Math.max(1, n)) - 1) / 4));
                saveCharacter(char);
            }
        }, { type: "number", min: 1, max: 20, className: "field-level" });

        var raceField = createFieldGroup("Race / Species", char.race, "e.g. Human Variant", function (v) {
            char.race = v;
            saveCharacter(char);
        });

        var bgField = createFieldGroup("Background", char.background, "e.g. Entertainer", function (v) {
            char.background = v;
            saveCharacter(char);
        });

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
        topRow.appendChild(levelField);
        topRow.appendChild(raceField);
        topRow.appendChild(bgField);
        topRow.appendChild(alignField);
        topRow.appendChild(playerField);
        topRow.appendChild(campaignField);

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

        vitalsGrid.appendChild(createFieldGroup("Hit Dice", char.hitDice, "1/1d8", function (v) {
            char.hitDice = v;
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

    function renderClassResourcesSection(char, container, meta) {
        if (!isSectionActive(char, meta, "class_resources")) return;

        var count = (char.classResources || []).length;
        var summary = count > 0
            ? char.classResources.map(function (r) { return r.name || "Resource"; }).join(", ")
            : "No trackers yet";

        buildCollapsibleSection(
            char,
            container,
            "class_resources",
            "Class Resources & Special Mechanics",
            summary,
            !!(meta.usage && meta.usage["class_resources"]),
            function (body) {
                var controls = document.createElement("div");
                controls.className = "resource-controls";

                var addCustomBtn = document.createElement("button");
                addCustomBtn.type = "button";
                addCustomBtn.className = "btn btn-small";
                addCustomBtn.textContent = "+ Custom Tracker";
                addCustomBtn.addEventListener("click", function () {
                    char.classResources.push({ name: "", current: "1", max: "1", recharge: "Short Rest", notes: "" });
                    var newMeta = saveCharacter(char);
                    renderCharacterSheetInto(char, container, newMeta);
                });
                controls.appendChild(addCustomBtn);

                var presetSelect = document.createElement("select");
                presetSelect.className = "preset-select";
                var defaultOpt = document.createElement("option");
                defaultOpt.value = "";
                defaultOpt.textContent = "+ Add 5e Class Preset…";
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
                body.appendChild(controls);

                if (char.classResources.length > 0) {
                    var list = document.createElement("div");
                    list.className = "class-resources-list";
                    char.classResources.forEach(function (res, idx) {
                        var row = document.createElement("div");
                        row.className = "resource-row";

                        var nameIn = document.createElement("input");
                        nameIn.type = "text";
                        nameIn.value = res.name || "";
                        nameIn.placeholder = "Resource (e.g. Ki Points, Rage)";
                        nameIn.addEventListener("input", function () {
                            char.classResources[idx].name = nameIn.value;
                            saveCharacter(char);
                        });

                        var curIn = document.createElement("input");
                        curIn.type = "text";
                        curIn.value = res.current || "";
                        curIn.placeholder = "Cur";
                        curIn.title = "Current Remaining";
                        curIn.addEventListener("input", function () {
                            char.classResources[idx].current = curIn.value;
                            saveCharacter(char);
                        });

                        var maxIn = document.createElement("input");
                        maxIn.type = "text";
                        maxIn.value = res.max || "";
                        maxIn.placeholder = "Max";
                        maxIn.title = "Maximum Uses";
                        maxIn.addEventListener("input", function () {
                            char.classResources[idx].max = maxIn.value;
                            saveCharacter(char);
                        });

                        var rechIn = document.createElement("input");
                        rechIn.type = "text";
                        rechIn.value = res.recharge || "";
                        rechIn.placeholder = "Short / Long Rest";
                        rechIn.addEventListener("input", function () {
                            char.classResources[idx].recharge = rechIn.value;
                            saveCharacter(char);
                        });

                        var notesIn = document.createElement("input");
                        notesIn.type = "text";
                        notesIn.value = res.notes || "";
                        notesIn.placeholder = "Die / Effect notes";
                        notesIn.addEventListener("input", function () {
                            char.classResources[idx].notes = notesIn.value;
                            saveCharacter(char);
                        });

                        var delBtn = document.createElement("button");
                        delBtn.type = "button";
                        delBtn.className = "btn btn-danger btn-small";
                        delBtn.textContent = "\u00d7";
                        delBtn.addEventListener("click", function () {
                            char.classResources.splice(idx, 1);
                            var newMeta = saveCharacter(char);
                            renderCharacterSheetInto(char, container, newMeta);
                        });

                        row.appendChild(nameIn);
                        row.appendChild(curIn);
                        row.appendChild(maxIn);
                        row.appendChild(rechIn);
                        row.appendChild(notesIn);
                        row.appendChild(delBtn);
                        list.appendChild(row);
                    });
                    body.appendChild(list);
                }
            }
        );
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

                    cardHead.innerHTML =
                        '<span class="chevron">' + (levelExpanded ? "\u25be" : "\u25b8") + "</span>" +
                        "<strong>" + titleText + "</strong>" +
                        '<span class="section-summary-badge">' + badgeBits.join(" \u00b7 ") + "</span>";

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
        var currencyBar = document.createElement("div");
        currencyBar.className = "currency-grid";
        [
            { key: "cp", label: "CP" },
            { key: "sp", label: "SP" },
            { key: "ep", label: "EP" },
            { key: "gp", label: "GP" },
            { key: "pp", label: "PP" }
        ].forEach(function (coin) {
            currencyBar.appendChild(createFieldGroup(coin.label, char.currency[coin.key], "0", function (v) {
                char.currency[coin.key] = v;
                saveCharacter(char);
            }));
        });
        equipSection.appendChild(currencyBar);

        if (char.equipment.length > 0) {
            var eqTable = document.createElement("div");
            eqTable.className = "tabular-list";
            var eqTh = document.createElement("div");
            eqTh.className = "equip-row equip-header";
            eqTh.innerHTML = "<span>Item</span><span>Location / Notes</span><span>Wt (lb)</span><span></span>";
            eqTable.appendChild(eqTh);

            char.equipment.forEach(function (item, idx) {
                var row = document.createElement("div");
                row.className = "equip-row";

                var nIn = document.createElement("input");
                nIn.type = "text";
                nIn.value = item.name || "";
                nIn.placeholder = "Item name";
                nIn.addEventListener("input", function () {
                    char.equipment[idx].name = nIn.value;
                    saveCharacter(char);
                });

                var lIn = document.createElement("input");
                lIn.type = "text";
                lIn.value = item.location || "";
                lIn.placeholder = "Worn / Belt / Bag";
                lIn.addEventListener("input", function () {
                    char.equipment[idx].location = lIn.value;
                    saveCharacter(char);
                });

                var wIn = document.createElement("input");
                wIn.type = "text";
                wIn.value = item.weight || "";
                wIn.placeholder = "0";
                wIn.addEventListener("input", function () {
                    char.equipment[idx].weight = wIn.value;
                    saveCharacter(char);
                });

                var delBtn = document.createElement("button");
                delBtn.type = "button";
                delBtn.className = "btn btn-danger btn-small";
                delBtn.textContent = "\u00d7";
                delBtn.addEventListener("click", function () {
                    char.equipment.splice(idx, 1);
                    var newMeta = saveCharacter(char);
                    renderCharacterSheetInto(char, container, newMeta);
                });

                row.appendChild(nIn);
                row.appendChild(lIn);
                row.appendChild(wIn);
                row.appendChild(delBtn);
                eqTable.appendChild(row);
            });
            equipSection.appendChild(eqTable);
        }

        grid.appendChild(equipSection);
        container.appendChild(grid);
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
