// Copyright (c) 2026 Apple Inc. Licensed under MIT License.

"use strict";

class PatternRegexpToPasswordRulesConverterTest {
    constructor() {
        this.failures = 0;
        this.total = 0;
    }

    recordResult(passed) {
        this.total++;
        if (!passed) {
            this.failures++;
        }
    }

    runAll() {
        console.log("Running Pattern Regexp to Password Rules Converter Tests\n");
        this.testSimplePatterns();
        this.testBasicConversion();
        this.testOptionalLength();
        this.testOpenEndedQuantifier();
        this.testHyphenHandling();
        this.testSpecialCharacterHandling();
        this.testCharacterClassNormalization();
        this.testImplicitlyAllowedCharacters();
        this.testDotStarPattern();
        this.testShorthandAndCombinedPatterns();
        this.testUnsupportedPatterns();

        if (this.failures === 0) {
            console.log(`All ${this.total} tests passed.`);
        } else {
            console.log(`${this.failures} of ${this.total} tests FAILED.`);
        }

        return this.failures === 0;
    }

    testSimplePatterns() {
        console.log("=== Simple Pattern Tests ===\n");

        const testCases = [
            {
                name: "Simple \\d*",
                regexp: "\\d*",
                expected: "required: digit;"
            },
            {
                name: "Simple \\d+ with anchors",
                regexp: "^\\d+$",
                expected: "required: digit;"
            },
            {
                name: "Simple [0-9]*",
                regexp: "[0-9]*",
                expected: "required: digit;"
            },
            {
                name: "Simple [a-z]+",
                regexp: "^[a-z]+$",
                expected: "required: lower;"
            },
            {
                name: "Simple [A-Z]*",
                regexp: "[A-Z]*",
                expected: "required: upper;"
            }
        ];

        testCases.forEach(({ name, regexp, expected }) => {
            const result = PatternRegexpToPasswordRulesConverter.convert(regexp);
            const passed = result === expected;

            console.log(`Test: ${name}`);
            console.log(`Expected: ${expected}`);
            console.log(`Got:      ${result}`);
            console.log(`Status:   ${passed ? '✅ PASS' : '❌ FAIL'}\n`);
            this.recordResult(passed);
        });
    }

    testBasicConversion() {
        console.log("=== Basic Conversion Tests ===\n");

        const testCases = [
            {
                name: "Standard password with special chars",
                regexp: "^(?=.*[0-9])(?=.*[a-z])(?=.*[A-Z])[a-zA-Z0-9!@#$&+/_?-]{12,128}$",
                expected: "required: digit; required: lower; required: upper; allowed: [-!@#$&+/_?]; minlength: 12; maxlength: 128;"
            },
            {
                name: "Simple alphanumeric",
                regexp: "^(?=.*[0-9])(?=.*[a-z])[a-z0-9]{8,20}$",
                expected: "required: digit; required: lower; minlength: 8; maxlength: 20;"
            }
        ];

        testCases.forEach(({ name, regexp, expected }) => {
            const result = PatternRegexpToPasswordRulesConverter.convert(regexp);
            const passed = result === expected;

            console.log(`Test: ${name}`);
            console.log(`Expected: ${expected}`);
            console.log(`Got:      ${result}`);
            console.log(`Status:   ${passed ? '✅ PASS' : '❌ FAIL'}\n`);
            this.recordResult(passed);
        });
    }

    testOptionalLength() {
        console.log("=== Optional Length Tests ===\n");

        const testCases = [
            {
                name: "Pattern without length constraint",
                regexp: "^(?=.*[0-9])(?=.*[a-z])[a-z0-9]$",
                expected: "required: digit; required: lower;"
            },
            {
                name: "Pattern with only allowed chars, no length",
                regexp: "^[a-zA-Z0-9]$",
                expected: "allowed: lower, upper, digit;"
            },
            {
                name: "Pattern with lookaheads but no length",
                regexp: "^(?=.*[A-Z])[A-Z!@#]$",
                expected: "required: upper; allowed: [!@#];"
            }
        ];

        testCases.forEach(({ name, regexp, expected }) => {
            const result = PatternRegexpToPasswordRulesConverter.convert(regexp);
            const passed = result === expected;

            console.log(`Test: ${name}`);
            console.log(`Expected: ${expected}`);
            console.log(`Got:      ${result}`);
            console.log(`Status:   ${passed ? '✅ PASS' : '❌ FAIL'}\n`);
            this.recordResult(passed);
        });
    }

    testOpenEndedQuantifier() {
        console.log("=== Open-Ended Quantifier Tests ===\n");

        const testCases = [
            {
                name: "Open-ended quantifier on character class",
                regexp: "^(?=.*[0-9])[a-zA-Z0-9]{8,}$",
                expected: "required: digit; allowed: lower, upper; minlength: 8;"
            },
            {
                name: "Open-ended quantifier with multiple lookaheads and special chars",
                regexp: "(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&])[A-Za-z\\d@$!%*?&]{8,}",
                expected: "required: lower; required: upper; required: digit; required: [@$!%*?&]; minlength: 8;"
            },
            {
                name: "Open-ended quantifier on dot pattern",
                regexp: "^(?=.*[0-9])(?=.*[a-z]).{8,}$",
                expected: "required: digit; required: lower; minlength: 8;"
            }
        ];

        testCases.forEach(({ name, regexp, expected }) => {
            const result = PatternRegexpToPasswordRulesConverter.convert(regexp);
            const passed = result === expected;

            console.log(`Test: ${name}`);
            console.log(`Expected: ${expected}`);
            console.log(`Got:      ${result}`);
            console.log(`Status:   ${passed ? '✅ PASS' : '❌ FAIL'}\n`);
            this.recordResult(passed);
        });
    }

    testHyphenHandling() {
        console.log("=== Hyphen Handling Tests ===\n");

        const testCases = [
            {
                name: "Hyphen at end (should move to front)",
                regexp: "^(?=.*[0-9])[a-zA-Z0-9!@#$-]{8,20}$",
                expected: "required: digit; allowed: lower, upper, [-!@#$]; minlength: 8; maxlength: 20;"
            },
            {
                // "!-?" is a valid range from '!' to '?' (31 characters), not three
                // literals. Converting it member-by-member would silently shrink the
                // alphabet, so the pattern is rejected instead.
                name: "Range between two special characters is rejected",
                regexp: "^(?=.*[0-9])[a-zA-Z0-9!-?]{8,20}$",
                expected: null
            },
            {
                name: "Original example with hyphen at end",
                regexp: "^(?=.*[0-9])(?=.*[a-z])(?=.*[A-Z])[a-zA-Z0-9!@#$&+/_?-]{12,128}$",
                expected: "required: digit; required: lower; required: upper; allowed: [-!@#$&+/_?]; minlength: 12; maxlength: 128;"
            },
            {
                // "[!-~]" spans all 94 printable characters. Password Rules cannot
                // express that, and converting it member-by-member would emit only the
                // two endpoints plus the literal dash, silently shrinking a 94-character
                // alphabet to 3.
                name: "Full printable range is rejected",
                regexp: "^[!-~]{8,}$",
                expected: null
            },
            {
                name: "Full printable range including space is rejected",
                regexp: "^[ -~]{8,20}$",
                expected: null
            },
            {
                name: "Partial special range is rejected",
                regexp: "^[!-/]{8,}$",
                expected: null
            },
            {
                name: "Special range inside a mixed class is rejected",
                regexp: "^[a-z!-~]{6,}$",
                expected: null
            },
            {
                name: "Special range in a lookahead is rejected",
                regexp: "^(?=.*[!-~])[a-z]{8,}$",
                expected: null
            },
            {
                // A dash directly after a completed range is a literal member, not the
                // operator of a second range, so this still converts.
                name: "Dash after a completed range stays a literal",
                regexp: "^[a-z-_]{8,}$",
                expected: "allowed: lower, [-_]; minlength: 8;"
            },
            {
                name: "Dash after ranges and literals stays a literal",
                regexp: "^[a-zA-Z0-9-!@#]{8,20}$",
                expected: "allowed: lower, upper, digit, [-!@#]; minlength: 8; maxlength: 20;"
            },
            {
                // A dash directly after a class escape like \w or \d is a literal
                // member too: a class escape cannot be the end of a range.
                name: "Dash after \\w stays a literal",
                regexp: "^[\\w-.!]{8,}$",
                expected: "allowed: lower, upper, digit, [-_.!]; minlength: 8;"
            },
            {
                name: "Dash after \\d stays a literal",
                regexp: "^[a-zA-Z\\d-!@]{8,}$",
                expected: "allowed: lower, upper, digit, [-!@]; minlength: 8;"
            },
            {
                name: "Dash after \\d stays a literal in a lookahead",
                regexp: "^(?=.*[\\d-!])[a-z0-9!-]{8,}$",
                expected: "required: digit, [-!]; allowed: lower, [-!]; minlength: 8;"
            },
            {
                // "[\d-A-Z]" means digits, '-', 'A', and 'Z' (the '-' after the union is
                // literal), so converting "A-Z" to upper would widen the alphabet.
                name: "Range-like text after a class escape union is rejected",
                regexp: "^[\\d-A-Z]{8,}$",
                expected: null
            },
            {
                name: "Trailing dash after a class escape union stays a literal",
                regexp: "^[\\w-.-]{8,}$",
                expected: "allowed: lower, upper, digit, [-_.]; minlength: 8;"
            },
            {
                // An escaped literal can still start a range: "\.-x" spans '.' to 'x'.
                name: "Range starting at an escaped literal is rejected",
                regexp: "^[a-z\\.-x]{8,}$",
                expected: null
            },
            {
                name: "Hyphen at beginning (should stay at front)",
                regexp: "^(?=.*[0-9])[a-zA-Z0-9-!@#$]{8,20}$",
                expected: "required: digit; allowed: lower, upper, [-!@#$]; minlength: 8; maxlength: 20;"
            },
            {
                name: "Full ranges beside a literal hyphen",
                regexp: "^[a-zxA-Z-y]{8,}$",
                expected: "allowed: lower, upper, [-]; minlength: 8;"
            },
            {
                name: "Letters listed one by one beside a full range are rejected",
                regexp: "^[abcdef0-9]{8,32}$",
                expected: null
            },
            {
                name: "Escaped backslash before an escaped close bracket",
                regexp: "^[a-z\\\\\\]]{8,20}$",
                expected: "allowed: lower, [\\]]; minlength: 8; maxlength: 20;"
            }
        ];

        testCases.forEach(({ name, regexp, expected }) => {
            const result = PatternRegexpToPasswordRulesConverter.convert(regexp);
            const passed = result === expected;

            console.log(`Test: ${name}`);
            console.log(`Expected: ${expected}`);
            console.log(`Got:      ${result}`);
            console.log(`Status:   ${passed ? '✅ PASS' : '❌ FAIL'}\n`);
            this.recordResult(passed);
        });
    }

    testSpecialCharacterHandling() {
        console.log("=== Special Character Handling Tests ===\n");

        const testCases = [
            {
                name: "Explicit special chars in lookahead",
                regexp: "^(?=.*[!@#$])(?=.*[0-9])[a-zA-Z0-9!@#$]{8,20}$",
                shouldContain: "required: [!@#$]",
                shouldNotContain: "special"
            },
            {
                name: "Different special chars in lookahead",
                regexp: "^(?=.*[!@])(?=.*[0-9])[a-zA-Z0-9!@]{8,20}$",
                shouldContain: "required: [!@]",
                shouldNotContain: "special"
            }
        ];

        testCases.forEach(({ name, regexp, shouldContain, shouldNotContain }) => {
            const result = PatternRegexpToPasswordRulesConverter.convert(regexp);
            const containsPass = result !== null && result.includes(shouldContain);
            const notContainsPass = result !== null && !result.includes(shouldNotContain);
            const passed = containsPass && notContainsPass;

            console.log(`Test: ${name}`);
            console.log(`Result:   ${result}`);
            console.log(`Contains "${shouldContain}": ${containsPass ? '✅' : '❌'}`);
            console.log(`Does not contain "${shouldNotContain}": ${notContainsPass ? '✅' : '❌'}`);
            console.log(`Status:   ${passed ? '✅ PASS' : '❌ FAIL'}\n`);
            this.recordResult(passed);
        });

        const escapedRegexp = "^(?=.*[\\!\\@])[a-zA-Z0-9\\!\\@]{8,}$";
        const escapedExpected = "required: [!@]; allowed: lower, upper, digit; minlength: 8;";
        const escapedResult = PatternRegexpToPasswordRulesConverter.convert(escapedRegexp);
        const escapedPassed = escapedResult === escapedExpected;

        console.log("Test: Escaped special chars in lookahead");
        console.log(`Expected: ${escapedExpected}`);
        console.log(`Got:      ${escapedResult}`);
        console.log(`Status:   ${escapedPassed ? '✅ PASS' : '❌ FAIL'}\n`);
        this.recordResult(escapedPassed);
    }

    testCharacterClassNormalization() {
        console.log("=== Character Class Normalization Tests ===\n");

        const testCases = [
            {
                name: "Close bracket (escaped) in character class",
                regexp: "^(?=.*[0-9])[a-zA-Z0-9\\]!@#]{8,20}$",
                expected: "required: digit; allowed: lower, upper, [!@#]]; minlength: 8; maxlength: 20;"
            },
            {
                // "\]-!@#" reads as a range from ']' to '!', which is out of order, so
                // the regular expression itself is invalid. Turning an invalid pattern
                // into a plausible-looking rule is worse than rejecting it.
                name: "Out-of-order range after escaped close bracket is rejected",
                regexp: "^(?=.*[0-9])[a-zA-Z0-9\\]-!@#]{8,20}$",
                expected: null
            },
            {
                name: "Close bracket (escaped) in lookahead",
                regexp: "^(?=.*[\\]!@])(?=.*[0-9])[a-zA-Z0-9\\]!@]{8,20}$",
                expected: "required: [!@]]; required: digit; allowed: lower, upper; minlength: 8; maxlength: 20;"
            },
            {
                name: "Hyphen at end in lookahead (should move to front)",
                regexp: "^(?=.*[!@-])(?=.*[0-9])[a-zA-Z0-9!@-]{8,20}$",
                expected: "required: [-!@]; required: digit; allowed: lower, upper; minlength: 8; maxlength: 20;"
            },
            {
                name: "Hyphen at beginning in character class",
                regexp: "^(?=.*[0-9])[a-zA-Z0-9-!@#$]{8,20}$",
                expected: "required: digit; allowed: lower, upper, [-!@#$]; minlength: 8; maxlength: 20;"
            },
            {
                // "\]-!@" is an out-of-order range, so the regular expression itself is
                // invalid and is rejected rather than converted.
                name: "Out-of-order range in lookahead is rejected",
                regexp: "^(?=.*[\\]-!@])(?=.*[0-9])[a-zA-Z0-9\\]-!@]{8,20}$",
                expected: null
            },
            {
                name: "Caret is a literal when it does not lead the character class",
                regexp: "^[a-zA-Z0-9!@#$%^&*]{8,}$",
                expected: "allowed: lower, upper, digit, [!@#$%^&*]; minlength: 8;"
            }
        ];

        testCases.forEach(({ name, regexp, expected }) => {
            const result = PatternRegexpToPasswordRulesConverter.convert(regexp);
            const passed = result === expected;

            console.log(`Test: ${name}`);
            console.log(`Expected: ${expected}`);
            console.log(`Got:      ${result}`);
            console.log(`Status:   ${passed ? '✅ PASS' : '❌ FAIL'}\n`);
            this.recordResult(passed);
        });
    }

    testImplicitlyAllowedCharacters() {
        console.log("=== Implicitly Allowed Characters Tests ===\n");

        const testCases = [
            {
                name: "Required chars are implicitly allowed (no allowed section needed)",
                regexp: "^(?=.*[0-9])(?=.*[a-z])(?=.*[A-Z])[a-zA-Z0-9]{12,128}$",
                expected: "required: digit; required: lower; required: upper; minlength: 12; maxlength: 128;"
            },
            {
                name: "Only special chars in allowed (required chars excluded)",
                regexp: "^(?=.*[0-9])(?=.*[a-z])[a-z0-9!@#]{8,20}$",
                expected: "required: digit; required: lower; allowed: [!@#]; minlength: 8; maxlength: 20;"
            },
            {
                name: "Required digit and lower, allowed adds upper",
                regexp: "^(?=.*[0-9])(?=.*[a-z])[a-zA-Z0-9]{8,20}$",
                expected: "required: digit; required: lower; allowed: upper; minlength: 8; maxlength: 20;"
            }
        ];

        testCases.forEach(({ name, regexp, expected }) => {
            const result = PatternRegexpToPasswordRulesConverter.convert(regexp);
            const passed = result === expected;

            console.log(`Test: ${name}`);
            console.log(`Expected: ${expected}`);
            console.log(`Got:      ${result}`);
            console.log(`Status:   ${passed ? '✅ PASS' : '❌ FAIL'}\n`);
            this.recordResult(passed);
        });
    }

    testDotStarPattern() {
        console.log("=== Dot Star Pattern Tests ===\n");

        const testCases = [
            {
                name: "Lookaheads with .* (allow everything)",
                regexp: "^(?=.*[0-9])(?=.*[a-z])(?=.*[A-Z]).*{12,128}$",
                expected: "required: digit; required: lower; required: upper; minlength: 12; maxlength: 128;"
            },
            {
                name: "Lookaheads with .+ (allow everything, one or more)",
                regexp: "^(?=.*[0-9])(?=.*[a-z])(?=.*[A-Z]).+{12,128}$",
                expected: "required: digit; required: lower; required: upper; minlength: 12; maxlength: 128;"
            },
            {
                name: "Lookaheads with . and length (allow everything)",
                regexp: "^(?=.*[0-9])(?=.*[a-z]).{12,128}$",
                expected: "required: digit; required: lower; minlength: 12; maxlength: 128;"
            },
            {
                name: "Lookaheads with .* no length",
                regexp: "^(?=.*[0-9])(?=.*[a-z]).*$",
                expected: "required: digit; required: lower;"
            },
            {
                name: "Lookaheads with .+ no length",
                regexp: "^(?=.*[0-9])(?=.*[a-z]).+$",
                expected: "required: digit; required: lower;"
            },
            {
                name: "Single lookahead with .*",
                regexp: "^(?=.*[!@#]).*{8,20}$",
                expected: "required: [!@#]; minlength: 8; maxlength: 20;"
            },
            {
                name: "Single lookahead with .+",
                regexp: "^(?=.*[!@#]).+{8,20}$",
                expected: "required: [!@#]; minlength: 8; maxlength: 20;"
            }
        ];

        testCases.forEach(({ name, regexp, expected }) => {
            const result = PatternRegexpToPasswordRulesConverter.convert(regexp);
            const passed = result === expected;

            console.log(`Test: ${name}`);
            console.log(`Expected: ${expected}`);
            console.log(`Got:      ${result}`);
            console.log(`Status:   ${passed ? '✅ PASS' : '❌ FAIL'}\n`);
            this.recordResult(passed);
        });
    }

    testShorthandAndCombinedPatterns() {
        console.log("=== Shorthand and Combined Range Tests ===\n");

        const testCases = [
            {
                name: "Combined range lookahead with shorthand digit (full failing case)",
                regexp: "^(?=.*[A-Za-z])(?=.*\\d)[A-Za-z\\d@$!%*#?&^'_+=;:,.~\\/`\\|\\{\\}\\[\\]\\)\\(\\\\]{8,64}$",
                expected: "required: upper, lower; required: digit; allowed: [@$!%*#?&^'_+=;:,.~/`|{}[)(\\]]; minlength: 8; maxlength: 64;"
            },
            {
                name: "Shorthand \\d lookahead only",
                regexp: "^(?=.*\\d)[a-z0-9]{8,20}$",
                expected: "required: digit; allowed: lower; minlength: 8; maxlength: 20;"
            },
            {
                name: "Shorthand before bracket preserves order",
                regexp: "^(?=.*\\d)(?=.*[a-z])[a-z0-9]{8,20}$",
                expected: "required: digit; required: lower; minlength: 8; maxlength: 20;"
            },
            {
                name: "Combined A-Za-z lookahead",
                regexp: "^(?=.*[A-Za-z])[A-Za-z0-9]{8,20}$",
                expected: "required: upper, lower; allowed: digit; minlength: 8; maxlength: 20;"
            },
            {
                name: "\\d in main character class (not in lookahead)",
                regexp: "^(?=.*[0-9])[a-z\\d]{8,20}$",
                expected: "required: digit; allowed: lower; minlength: 8; maxlength: 20;"
            },
            {
                name: "Escaped brackets in main character class",
                regexp: "^(?=.*[0-9])[a-z0-9\\[\\]]{8,20}$",
                expected: "required: digit; allowed: lower, [[]]; minlength: 8; maxlength: 20;"
            },
            {
                name: "Escaped backslash in main character class",
                regexp: "^(?=.*[0-9])[a-z0-9\\\\]{8,20}$",
                expected: "required: digit; allowed: lower, [\\]; minlength: 8; maxlength: 20;"
            },
            {
                name: "\\d in main character class without a lookahead",
                regexp: "^[a-z\\d]{8,}$",
                expected: "allowed: lower, digit; minlength: 8;"
            }
        ];

        testCases.forEach(({ name, regexp, expected }) => {
            const result = PatternRegexpToPasswordRulesConverter.convert(regexp);
            const passed = result === expected;

            console.log(`Test: ${name}`);
            console.log(`Expected: ${expected}`);
            console.log(`Got:      ${result}`);
            console.log(`Status:   ${passed ? '✅ PASS' : '❌ FAIL'}\n`);
            this.recordResult(passed);
        });
    }

    testUnsupportedPatterns() {
        console.log("=== Unsupported Pattern Tests ===\n");

        const testCases = [
            {
                name: "Regex with alternation",
                regexp: "^(?=.*[0-9])(abc|def)[a-z0-9]{8,20}$",
                shouldBeNull: true
            },
            {
                name: "Regex with backreference",
                regexp: "^(?=.*[0-9])([a-z])\\1[a-z0-9]{8,20}$",
                shouldBeNull: true
            },
            {
                name: "Regex with word boundary",
                regexp: "^(?=.*[0-9])\\b[a-z0-9]{8,20}\\b$",
                shouldBeNull: true
            },
            {
                name: "Regex without character class",
                regexp: "^(?=.*[0-9])(?=.*[a-z])abc{8,20}$",
                shouldBeNull: true
            },
            {
                name: "Regex with extra content after",
                regexp: "^(?=.*[0-9])[a-z0-9]{8,20}$extra",
                shouldBeNull: true
            },
            {
                name: "Regex with nested groups",
                regexp: "^(?=.*[0-9])(?:(?=.*[a-z]))[a-z0-9]{8,20}$",
                shouldBeNull: true
            },
            {
                name: "Regex with quantifier on lookahead",
                regexp: "^(?=.*[0-9]){2}[a-z0-9]{8,20}$",
                shouldBeNull: true
            },
            {
                name: "Partial range in lookahead",
                regexp: "^(?=.*[a-y])[a-zA-Z0-9]{8,}$",
                shouldBeNull: true
            },
            {
                name: "Partial range in main character class",
                regexp: "^[a-z2-9]{8,}$",
                shouldBeNull: true
            },
            {
                name: "Negated class in lookahead",
                regexp: "^(?=.*[0-9])(?=.*[^a-zA-Z0-9])[a-zA-Z0-9!@#$]{8,64}$",
                shouldBeNull: true
            },
            {
                name: "Negated class in main character class",
                regexp: "^[^a-z]{8,}$",
                shouldBeNull: true
            },
            {
                name: "Whitespace escape in main character class",
                regexp: "^[a-zA-Z0-9\\s]{8,20}$",
                shouldBeNull: true
            },
            {
                name: "Enumerated alphanumeric class in lookahead",
                regexp: "^(?=.*[0123456789])[a-zA-Z0-9]{8,20}$",
                shouldBeNull: true
            }
        ];

        testCases.forEach(({ name, regexp, shouldBeNull }) => {
            const result = PatternRegexpToPasswordRulesConverter.convert(regexp);
            const passed = (result === null) === shouldBeNull;

            console.log(`Test: ${name}`);
            console.log(`Regex:    ${regexp}`);
            console.log(`Result:   ${result === null ? 'null (rejected)' : result}`);
            console.log(`Status:   ${passed ? '✅ PASS' : '❌ FAIL'}\n`);
            this.recordResult(passed);
        });
    }
}

const tester = new PatternRegexpToPasswordRulesConverterTest();
const passed = tester.runAll();
process.exit(passed ? 0 : 1);
