import type { Linter as LinterTypes, Rule } from "eslint";
import type * as ts from "typescript";

import { Linter } from "eslint";
import { parser } from "typescript-eslint";

import type { NoUnusedExportsOptions } from "../../no-unused-exports/types";

import { noUnusedExportsRule } from "../../no-unused-exports/rule";
import { noUnusedPublicMembersRule } from "../rule";

/** Optional member-rule overrides for the scope linter fixture. */
export interface ScopeLinterOverrides {
  /** Member-rule options. */
  options?: NoUnusedExportsOptions | undefined;

  /** Member-rule implementation to register. */
  ruleModule?: Rule.RuleModule | undefined;
}

/**
 * Creates a typed linter for scope and rule-independence fixtures.
 * @param root Temporary project directory.
 * @param program Fixture TypeScript program.
 * @param overrides Optional member-rule overrides.
 * @returns Linter and its explicit flat configuration.
 * @example
 * ```typescript
 * const { config, linter } = createScopeLinter(root, program);
 * ```
 */
export const createScopeLinter = (
  root: string,
  program: ts.Program,
  overrides: ScopeLinterOverrides = {},
) => {
  const { options = {}, ruleModule = noUnusedPublicMembersRule } = overrides;

  return {
    config: [
      {
        files: ["**/*.ts"],
        languageOptions: {
          parser,
          parserOptions: { programs: [program], tsconfigRootDir: root },
        },
        plugins: {
          codeperfect: {
            rules: {
              "no-unused-exports": noUnusedExportsRule,
              "no-unused-public-members": ruleModule,
            },
          },
        },
        rules: {
          "codeperfect/no-unused-exports": "off",
          "codeperfect/no-unused-public-members": ["error", options],
        },
      },
    ] satisfies LinterTypes.Config[],
    linter: new Linter({ configType: "flat", cwd: root }),
  };
};
