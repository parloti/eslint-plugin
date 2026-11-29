import type { Linter, Rule } from "eslint";

import { ESLint } from "eslint";
import { parser } from "typescript-eslint";

import { codeperfectPlugin } from "#root";

import type { TemporaryFixtureManager } from "./temporary-fixtures";

import { temporaryProjectTsconfig } from "./no-unused-exports-fixtures";

/** One fixture-backed lint run input. */
export interface NoUnusedPublicMembersFixtureRun {
  /** Files written to the temporary project. */
  files: Record<string, string>;

  /** Optional rule implementation override for adapter-specific fixtures. */
  ruleModule?: Rule.RuleModule;

  /** Optional rule options. */
  ruleOptions?: unknown[];

  /** Relative path of the file being linted. */
  targetRelativePath: string;
}

/** Optional rule overrides for the typed ESLint fixture. */
interface TypedRuleEslintOverrides {
  /** Optional rule implementation override for adapter-specific fixtures. */
  ruleModule?: Rule.RuleModule | undefined;

  /** Optional rule options. */
  ruleOptions?: undefined | unknown[];
}

/**
 * Creates a typed ESLint instance configured with the new rule.
 * @param directory Fixture project root.
 * @param tsconfigPath Absolute project tsconfig path.
 * @param overrides Optional rule overrides.
 * @returns Configured ESLint instance.
 * @example
 * ```typescript
 * const eslint = createTypedRuleEslint(directory, tsconfigPath);
 * ```
 */
const createTypedRuleEslint = (
  directory: string,
  tsconfigPath: string,
  overrides: TypedRuleEslintOverrides = {},
): ESLint => {
  const ruleOptions = overrides.ruleOptions ?? [];
  const ruleModule =
    overrides.ruleModule ?? codeperfectPlugin.rules["no-unused-public-members"];
  const ruleEntry: Linter.RuleEntry = ["error", ...ruleOptions];

  return new ESLint({
    cwd: directory,
    fix: false,
    ignore: false,
    overrideConfig: [
      {
        files: ["**/*.ts"],
        languageOptions: {
          parser,
          parserOptions: {
            ecmaVersion: 2022,
            project: [tsconfigPath],
            sourceType: "module",
            tsconfigRootDir: directory,
          },
        },
        plugins: {
          codeperfect: { rules: { "no-unused-public-members": ruleModule } },
        },
        rules: { "codeperfect/no-unused-public-members": ruleEntry },
      },
    ],
    overrideConfigFile: true,
  });
};

/**
 * Creates a fixture lint callback for one temporary project manager.
 * @param fixtureManager Temporary fixture manager.
 * @returns Callback that lints a fixture and returns message identifiers.
 * @example
 * ```typescript
 * const lintFixture = createFixtureLintRunner(fixtureManager);
 * ```
 */
export const createFixtureLintRunner =
  (fixtureManager: TemporaryFixtureManager) =>
  async (run: NoUnusedPublicMembersFixtureRun): Promise<string[]> => {
    const fixtureSet = fixtureManager.createFixtureSet(
      {
        "src/index.ts": "export {};",
        ...run.files,
        "tsconfig.json": temporaryProjectTsconfig,
      },
      "tmp",
    );
    const eslint = createTypedRuleEslint(
      fixtureSet.directory,
      fixtureSet.getFilePath("tsconfig.json"),
      { ruleModule: run.ruleModule, ruleOptions: run.ruleOptions },
    );
    const [result] = await eslint.lintFiles([
      fixtureSet.getFilePath(run.targetRelativePath),
    ]);
    return (result?.messages ?? []).map((message) => message.messageId ?? "");
  };
