import type { Linter } from "eslint";

import { codeperfectPlugin, codeperfectRules } from "./codeperfect-plugin";

/** Represents a ready-to-use preset exported by the package. */
export type CodeperfectPreset = Pick<Linter.Config, "plugins" | "rules">;

/** Represents the enabled rule entries inside a preset. */
type CodeperfectRuleEntries = Partial<
  Record<CodeperfectRuleKey, Linter.RuleEntry>
>;

/** Namespaces a package-owned rule under the `codeperfect/` prefix. */
type CodeperfectRuleKey = `codeperfect/${CodeperfectRuleName}`;

/** Enumerates the package-owned rule names. */
type CodeperfectRuleName = keyof typeof codeperfectRules;

/** Rule names grouped into the architecture preset. */
const architectureRuleNames = [
  "barrel-files-exports-only",
  "consistent-barrel-files",
  "no-directory-only-imports",
  "no-import-export-aliases",
  "no-import-export-extensions",
  "no-import-from-sibling-tests",
  "prefer-package-subpath-imports",
  "no-unused-exports",
  "no-reexports-outside-barrels",
  "no-unused-public-members",
] as const satisfies readonly CodeperfectRuleName[];

/** Rule names grouped into the core preset. */
const coreRuleNames = [
  "no-multiple-declarators",
  "no-useless-delegation",
  "prefer-inline-exports",
  "prefer-interface-types",
] as const satisfies readonly CodeperfectRuleName[];

/** Rule names grouped into the documentation preset. */
const documentationRuleNames = [
  "no-interface-member-docs",
  "require-example-language",
  "single-line-jsdoc",
] as const satisfies readonly CodeperfectRuleName[];

/** Rule names grouped into the AAA-focused preset. */
const aaaRuleNames = [
  "enforce-aaa-structure",
] as const satisfies readonly CodeperfectRuleName[];

/** Rule names grouped into the broader testing preset. */
const testingRuleNames = [
  "assert-actual-expected-names",
  "enforce-aaa-structure",
  "no-mixed-platform-path-mock",
  "prefer-vi-mocked-import",
  "require-act-result-capture",
  "require-test-companion",
  "single-act-statement",
] as const satisfies readonly CodeperfectRuleName[];

/** Rule names used by the all-rules preset. */
const allRuleNames = [
  "assert-actual-expected-names",
  "barrel-files-exports-only",
  "consistent-barrel-files",
  "enforce-aaa-structure",
  "no-directory-only-imports",
  "no-import-export-aliases",
  "no-import-export-extensions",
  "no-import-from-sibling-tests",
  "no-interface-member-docs",
  "no-mixed-platform-path-mock",
  "no-multiple-declarators",
  "no-useless-delegation",
  "no-reexports-outside-barrels",
  "no-unused-exports",
  "no-unused-public-members",
  "prefer-inline-exports",
  "prefer-interface-types",
  "prefer-package-subpath-imports",
  "prefer-vi-mocked-import",
  "require-act-result-capture",
  "require-example-language",
  "require-test-companion",
  "single-act-statement",
  "single-line-jsdoc",
] as const satisfies readonly CodeperfectRuleName[];

/**
 * Creates a preset for the provided rule names.
 * @param ruleNames Rule names to enable.
 * @returns ESLint preset containing the package plugin and enabled rules.
 * @example
 * ```typescript
 * const preset = createPreset(["no-multiple-declarators"]);
 * ```
 */
function createPreset(
  ruleNames: readonly CodeperfectRuleName[],
): CodeperfectPreset {
  return {
    plugins: { codeperfect: codeperfectPlugin },
    rules: createRules(ruleNames),
  };
}

/**
 * Creates the rule entry map for a preset.
 * @param ruleNames Rule names to enable.
 * @returns Rule entry map keyed by `codeperfect/` rule name.
 * @example
 * ```typescript
 * const rules = createRules(["prefer-interface-types"]);
 * ```
 */
function createRules(
  ruleNames: readonly CodeperfectRuleName[],
): CodeperfectRuleEntries {
  return Object.fromEntries(
    ruleNames.map((ruleName) => [`codeperfect/${ruleName}`, "error"]),
  );
}

/** Preset that enables every package-owned rule. */
export const all = createPreset(allRuleNames);

/** Preset that enables architecture-focused rules. */
export const architecture = createPreset(architectureRuleNames);

/** Preset that enables core rules. */
export const core = createPreset(coreRuleNames);

/** Preset that enables documentation rules. */
export const documentation = createPreset(documentationRuleNames);

/** Preset that enables testing rules. */
export const testing = createPreset(testingRuleNames);

/** Preset that enables AAA-specific testing rules. */
export const aaa = createPreset(aaaRuleNames);
