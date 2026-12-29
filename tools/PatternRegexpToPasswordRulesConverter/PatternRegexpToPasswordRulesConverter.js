// Copyright (c) 2026 Apple Inc. Licensed under MIT License.

"use strict";

class PatternRegexpToPasswordRulesConverter {
    /**
     * Convert a regexp pattern to Password Rules format
     * @param {string} regexp - The regular expression pattern
     * @returns {string|null} Password Rules format string, or null if pattern is unsupported
     */
    static convert(regexp) {
        try {
            return this.#convertPatternToRules(regexp);
        } catch (error) {
            console.error(error);
            return null;
        }
    }

    /**
     * Internal method to perform conversion
     * @private
     */
    static #convertPatternToRules(regexp) {
        const pattern = this.#normalizePattern(regexp);

        // Try to match simple patterns first (like \d*)
        const simpleResult = this.#trySimplePattern(pattern);
        if (simpleResult) {
            return simpleResult;
        }

        /*
         * Complex password regexp patterns follow a specific structure that maps to Password Rules:
         *
         * 1. REQUIRED characters (via positive lookaheads):
         *    (?=.*[0-9])  - requires at least one digit
         *    (?=.*[a-z])  - requires at least one lowercase letter
         *    (?=.*[A-Z])  - requires at least one uppercase letter
         *    (?=.*[!@#$]) - requires at least one character from the specified set
         *
         *    These lookaheads assert that certain character types must appear somewhere
         *    in the password without consuming any characters.
         *
         * 2. ALLOWED characters (via character class or .):
         *    [a-zA-Z0-9!@#$&+/_?-] - defines the complete set of characters that may appear
         *    .* - allows any characters
         *
         *    This character class specifies the alphabet of valid characters. The password
         *    can only contain characters from this set.
         *
         *    Note: Required characters are implicitly allowed, so we don't need to duplicate
         *    them in the allowed section. We only specify additional allowed characters.
         *
         * 3. LENGTH constraints (via quantifier):
         *    {12,128} - minimum 12 characters, maximum 128 characters
         *
         *    This quantifier on the character class defines the valid length range.
         *    Length constraints are optional; if not present, we still convert the
         *    required and allowed portions.
         *
         * Example breakdown of: ^(?=.*[0-9])(?=.*[a-z])(?=.*[A-Z])[a-zA-Z0-9!@#$]{12,128}$
         *
         * - Required: digit, lower, upper (from the three lookaheads)
         * - Allowed: [!@#$] (from the character class, excluding already-required digit/lower/upper)
         * - Length: minlength: 12, maxlength: 128 (from the quantifier)
         *
         * Converts to: required: digit; required: lower; required: upper; allowed: [!@#$]; minlength: 12; maxlength: 128;
         */

        let remaining = pattern;

        // Extract and consume lookaheads (these define REQUIRED character types)
        const lookaheads = this.#extractLookaheads(remaining);
        remaining = this.#extractMainPattern(remaining);

        // Validate that lookaheads match expected format
        if (!this.#validateLookaheads(lookaheads)) {
            console.warn("PatternRegexpToPasswordRulesConverter: Lookaheads contain unsupported patterns");
            console.warn("Pattern:", regexp);
            return null;
        }

        // Check if the main pattern is just . with quantifiers (allow everything)
        const dotMatch = remaining.match(/^\.[\*\+]?(?:\{(\d+),(\d*)\})?$/);

        if (dotMatch) {
            const required = this.#parseLookaheads(lookaheads);
            const { min: minLength, max: maxLength } = this.#extractLength(dotMatch, 1, 2);

            // For .*, .+, or ., we don't specify allowed (everything is allowed)
            return this.#buildRules(required, null, minLength, maxLength);
        }

        // Extract and consume the main character class with optional quantifier
        // This defines ALLOWED characters and optionally LENGTH constraints
        // Handle escaped ] in character class
        const charClassMatch = remaining.match(/^\[((?:[^\]\\]|\\.)*)\](?:\{(\d+),(\d*)\})?$/);

        if (!charClassMatch) {
            console.warn("PatternRegexpToPasswordRulesConverter: Unable to parse regexp pattern - main character class not found or has unexpected format");
            console.warn("Pattern:", regexp);
            console.warn("Remaining after lookahead extraction:", remaining);
            return null;
        }

        if (this.#containsUnsupportedRange(charClassMatch[1])) {
            console.warn("PatternRegexpToPasswordRulesConverter: Main character class contains an unsupported range");
            console.warn("Pattern:", regexp);
            return null;
        }

        if (this.#containsUnrepresentableClass(charClassMatch[1])) {
            console.warn("PatternRegexpToPasswordRulesConverter: Main character class cannot be represented exactly");
            console.warn("Pattern:", regexp);
            return null;
        }

        // Parse the validated components
        const required = this.#parseLookaheads(lookaheads);
        const allowed = this.#parseCharacterClassFromMatch(charClassMatch, required);
        const { min: minLength, max: maxLength } = this.#extractLength(charClassMatch, 2, 3);

        return this.#buildRules(required, allowed, minLength, maxLength);
    }

    /**
     * Normalize pattern by removing anchors
     * @private
     */
    static #normalizePattern(regexp) {
        let pattern = regexp.trim();
        if (pattern.startsWith("^")) {
            pattern = pattern.substring(1);
        }

        if (pattern.endsWith("$") && !pattern.endsWith("\\$")) {
            pattern = pattern.substring(0, pattern.length - 1);
        }

        return pattern;
    }

    /**
     * Try to match simple patterns like \d*, \w+, etc.
     * @private
     */
    static #trySimplePattern(pattern) {
        if (pattern === "\\d*" || pattern === "\\d+" || pattern === "[0-9]*" || pattern === "[0-9]+") {
            return "required: digit;";
        }

        if (pattern === "[a-z]*" || pattern === "[a-z]+") {
            return "required: lower;";
        }

        if (pattern === "[A-Z]*" || pattern === "[A-Z]+") {
            return "required: upper;";
        }

        return null;
    }

    /**
     * Extract positive lookaheads from the pattern
     * Handles escaped ] (\]) in character classes
     * @private
     */
    static #extractLookaheads(pattern) {
        const lookaheads = [];
        const combinedPattern = /\(\?=\.\*(?:\[((?:[^\]\\]|\\.)*)\]|(\\[dDwWsS]))\)/g;
        let match;

        while ((match = combinedPattern.exec(pattern))) {
            if (match[1] !== undefined) {
                lookaheads.push(match[1]); // bracket-class
            } else {
                lookaheads.push(this.#expandShorthand(match[2]));
            }
        }

        return lookaheads;
    }

    /**
     * Validate that lookaheads are in supported format
     * @private
     */
    static #validateLookaheads(lookaheads) {
        // Each lookahead should be a simple character class
        for (const lookahead of lookaheads) {
            // Check for unsupported regexp features (nested groups, alternation, "not" sets, whitespace)
            for (const string of ["(?", "|", "\\D", "\\W", "\\S", "\\s"]) {
                if (lookahead.includes(string)) {
                    return false;
                }
            }

            if (this.#containsUnsupportedRange(lookahead)) {
                return false;
            }

            if (this.#containsUnrepresentableClass(lookahead)) {
                return false;
            }

            if (this.#lookaheadHasNoRepresentableRequirement(lookahead)) {
                return false;
            }
        }
        return true;
    }

    /**
     * Check for ranges the converter cannot represent exactly
     *
     * Only a-z, A-Z and 0-9 map onto Password Rules named classes. Any other range
     * (for example [!-~], which means all 94 printable characters) has no equivalent,
     * and converting it member-by-member would emit just the two endpoints plus the
     * literal '-': '[!-~]' would become '[-!~]', silently shrinking a 94-character
     * alphabet to 3. Such patterns are rejected rather than mis-converted.
     * @private
     */
    static #containsUnsupportedRange(charClass) {
        const supportedRanges = new Set(["a-z", "A-Z", "0-9"]);

        let index = 0;
        // The kind of the previous member: "atom" (a character, which can start a
        // range), "classEscape" (\d, \w, or \s, which can't), "range" (a completed
        // range), or "union" (a class escape, a '-', and the character after it).
        let previousMember = null;

        while (index < charClass.length) {
            // An escape is a single member, so "\-" is a literal dash.
            if (charClass[index] === "\\" && index + 1 < charClass.length) {
                previousMember = /[dDwWsS]/.test(charClass[index + 1]) ? "classEscape" : "atom";
                index += 2;
                continue;
            }

            // A '-' is a range operator only between two members: as the first or last
            // character of a class, or right after a completed range, it is a literal '-'.
            if (charClass[index] === "-" && index > 0 && index + 1 < charClass.length) {
                if (previousMember === "atom") {
                    const range = charClass[index - 1] + "-" + charClass[index + 1];
                    if (!supportedRanges.has(range)) {
                        return true;
                    }

                    index += 2;
                    previousMember = "range";
                    continue;
                }

                // "\d-x" is the union of \d, '-', and 'x', not a range.
                if (previousMember === "classEscape") {
                    index += charClass[index + 1] === "\\" ? 3 : 2;
                    previousMember = "union";
                    continue;
                }

                // A '-' right after that union is literal too ("[\d-A-Z]" means digits,
                // '-', 'A', and 'Z'), but the class parsing below would still read "A-Z"
                // as a range, so reject the pattern rather than widen it.
                if (previousMember === "union") {
                    return true;
                }
            }

            previousMember = "atom";
            ++index;
        }

        return false;
    }

    /**
     * Check for character classes the converter cannot represent exactly
     *
     * These differ from an unsupported range in that the output is still well formed,
     * so nothing downstream flags it; the rule simply does not mean what the pattern
     * meant. They are rejected rather than converted.
     * @private
     */
    static #containsUnrepresentableClass(charClass) {
        // A leading '^' negates the class. Password Rules cannot express negation, and
        // the '^' is otherwise read as a literal member, which inverts the meaning:
        // '[^a-z]' converts to 'allowed: lower, [^]'. A '^' elsewhere in the class is a
        // legitimate literal and stays supported.
        if (charClass.startsWith("^")) {
            return true;
        }

        // The parsers drop alphanumerics that aren't part of a full range, so
        // '[abcdef0-9]' would convert to 'allowed: digit'. One that a full range in the
        // class already covers is redundant and stays supported.
        const expanded = charClass.replace(/\\d/g, "0-9").replace(/\\w/g, "a-zA-Z0-9_");
        const singles = expanded.replace(/a-z|A-Z|0-9|\\./g, "");
        const losesCharacters = [["a-z", /[a-z]/], ["A-Z", /[A-Z]/], ["0-9", /[0-9]/]]
            .some(([range, member]) => member.test(singles) && !expanded.includes(range));
        if (losesCharacters) {
            return true;
        }

        // An escape whose payload is alphanumeric is removed by the alphanumeric cleanup
        // in the parsers before escapes are unescaped, leaving a bare backslash that is
        // emitted as a literal: '[a-zA-Z0-9\s]' converts to 'allowed: ..., [\]'.
        // \d and \w are the only escapes the converter expands, so they stay supported.
        for (let index = 0; index < charClass.length - 1; ++index) {
            if (charClass[index] !== "\\") {
                continue;
            }

            const payload = charClass[index + 1];
            if (/[a-zA-Z0-9]/.test(payload) && payload !== "d" && payload !== "w") {
                return true;
            }

            ++index;
        }

        return false;
    }

    /**
     * Check for a lookahead whose requirement cannot be expressed
     *
     * A lookahead only maps to a 'required:' tag if it resolves to a standard range or
     * leaves a non-alphanumeric residue. An enumerated alphanumeric class such as
     * '[0123456789]' or '[abc]' resolves to neither, and the requirement is currently
     * dropped while the rest of the rule is still emitted.
     * @private
     */
    static #lookaheadHasNoRepresentableRequirement(lookahead) {
        const expanded = lookahead.replace(/\\d/g, "0-9").replace(/\\w/g, "a-zA-Z0-9_");

        if (["0-9", "A-Z", "a-z"].some((range) => expanded.includes(range))) {
            return false;
        }

        // Mirrors the residue calculation in #parseLookaheads.
        const remaining = expanded.replace(/[a-zA-Z0-9]/g, "").replace(/\\(.)/g, "$1");
        return remaining.length === 0;
    }

    /**
     * Convert lookaheads to required character classes
     * @private
     */
    static #parseLookaheads(lookaheads) {
        const required = [];

        for (let lookahead of lookaheads) {
            // Expand shorthand classes to range equivalents
            lookahead = lookahead.replace(/\\d/g, "0-9");
            lookahead = lookahead.replace(/\\w/g, "a-zA-Z0-9_");

            const types = [];
            let remaining = lookahead;

            // Detect standard ranges
            if (remaining.includes("0-9")) {
                types.push("digit");
                remaining = remaining.replace(/0-9/g, "");
            }
            if (remaining.includes("A-Z")) {
                types.push("upper");
                remaining = remaining.replace(/A-Z/g, "");
            }
            if (remaining.includes("a-z")) {
                types.push("lower");
                remaining = remaining.replace(/a-z/g, "");
            }

            // Remove stray single letters/digits left from range edges
            remaining = remaining.replace(/[a-zA-Z0-9]/g, "");

            // Unescape regexp escape sequences after expanding shorthand classes.
            remaining = remaining.replace(/\\(.)/g, "$1");

            if (types.length > 0 && remaining.length === 0) {
                // Pure range-based, possibly combined (e.g., 'upper, lower')
                required.push(types.join(", "));
            } else if (types.length === 0 && remaining.length > 0) {
                // No standard ranges, just special characters
                required.push(this.#normalizeCharacterClass(remaining));
            } else if (types.length > 0 && remaining.length > 0) {
                // Mix of ranges and special chars
                types.push(this.#normalizeCharacterClass(remaining));
                required.push(types.join(", "));
            } else {
                console.warn("We shouldn't get here, in #parseLookaheads.");
            }
        }

        return required;
    }

    /**
     * Expand a regexp shorthand class escape to its bracket-class equivalent
     * @private
     */
    static #expandShorthand(shorthand) {
        const map = {
            "\\d": "0-9",
            "\\w": "a-zA-Z0-9_",
        };
        return map[shorthand] || shorthand;
    }

    /**
     * Remove lookaheads to get the main pattern
     * @private
     */
    static #extractMainPattern(pattern) {
        // Remove bracket-class lookaheads, handling escaped characters
        let result = pattern.replace(/\(\?=\.\*\[((?:[^\]\\]|\\.)*)\]\)/g, "");
        // Remove shorthand-class lookaheads like (?=.*\d)
        result = result.replace(/\(\?=\.\*(\\[dDwWsS])\)/g, "");
        return result;
    }

    /**
     * Normalize a character class for Password Rules format
     * In Password Rules:
     * - If ']' is part of the class, it must be the LAST character
     * - If '-' is part of the class, it must be the FIRST character
     * @private
     */
    static #normalizeCharacterClass(charClass) {
        let chars = charClass.split("");
        let hasHyphen = false;
        let hasCloseBracket = false;
        let otherChars = [];

        // Separate special characters from others
        for (const char of chars) {
            if (char === "-") {
                hasHyphen = true;
            } else if (char === "]") {
                hasCloseBracket = true;
            } else {
                otherChars.push(char);
            }
        }

        let normalized = "";
        if (hasHyphen) {
            normalized += "-";
        }

        normalized += otherChars.join("");
        if (hasCloseBracket) {
            normalized += "]";
        }

        return `[${normalized}]`;
    }

    /**
     * Extract allowed characters from character class match
     * Excludes character types that are already required (since required chars are implicitly allowed)
     * @private
     */
    static #parseCharacterClassFromMatch(charClassMatch, requiredClasses) {
        let charClass = charClassMatch[1];
        const allowed = [];

        // Expand shorthand classes to range equivalents
        charClass = charClass.replace(/\\d/g, "0-9");
        charClass = charClass.replace(/\\w/g, "a-zA-Z0-9_");

        // Check if a type is covered by any required class (handles combined types like 'upper, lower')
        const isRequired = (type) => requiredClasses.some(req =>
            req === type || req.split(", ").includes(type)
        );

        // Check for standard ranges (only add if not already required)
        if (charClass.includes("a-z") && !isRequired("lower")) {
            allowed.push("lower");
        }

        if (charClass.includes("A-Z") && !isRequired("upper")) {
            allowed.push("upper");
        }

        if (charClass.includes("0-9") && !isRequired("digit")) {
            allowed.push("digit");
        }

        // Extract special characters
        let special = charClass;

        // Remove the range patterns (but preserve standalone hyphens and escaped close brackets)
        special = special.replace(/a-z/g, "");
        special = special.replace(/A-Z/g, "");
        special = special.replace(/0-9/g, "");

        // Remove any remaining letters and digits (but not hyphens or escaped brackets)
        special = special.replace(/[a-zA-Z0-9]/g, "");

        // Unescape regexp escape sequences to literal characters
        // \[ -> [, \] -> ], \{ -> {, \} -> }, \( -> (, \) -> ), \| -> |, \/ -> /, \\ -> \
        special = special.replace(/\\(.)/g, "$1");

        if (special) {
            const normalizedSpecial = this.#normalizeCharacterClass(special);

            // Check if this character class is already in required (order-insensitive)
            const sortCharacterClass = (characterClass) => {
                const match = characterClass.match(/^\[(.*)\]$/);
                return match ? "[" + [...match[1]].sort().join("") + "]" : characterClass;
            };
            const isAlreadyRequired = requiredClasses.some(req =>
                sortCharacterClass(req) === sortCharacterClass(normalizedSpecial)
            );

            if (!isAlreadyRequired) {
                allowed.push(normalizedSpecial);
            }
        }

        return allowed.length ? allowed.join(", ") : null;
    }

    /**
     * Extract min/max length from match
     * Supports both closed quantifiers like {8,20} and open-ended ones like {8,}
     * @private
     */
    static #extractLength(match, minGroup, maxGroup) {
        let min = null;
        let max = null;

        if (match[minGroup]) {
            const parsed = parseInt(match[minGroup], 10);
            if (!isNaN(parsed)) {
                min = parsed;
            }
        }

        if (match[maxGroup]) {
            const parsed = parseInt(match[maxGroup], 10);
            if (!isNaN(parsed)) {
                max = parsed;
            }
        }

        return { min: min, max: max };
    }

    /**
     * Build the final password rules string
     * @private
     */
    static #buildRules(required, allowed, minLength, maxLength) {
        const rules = [];

        for (const requirement of required) {
            rules.push(`required: ${requirement}`);
        }

        if (allowed) {
            rules.push(`allowed: ${allowed}`);
        }

        // Length constraints are optional
        if (minLength !== null) {
            rules.push(`minlength: ${minLength}`);
        }
        if (maxLength !== null) {
            rules.push(`maxlength: ${maxLength}`);
        }

        return rules.join("; ") + ";";
    }
}
