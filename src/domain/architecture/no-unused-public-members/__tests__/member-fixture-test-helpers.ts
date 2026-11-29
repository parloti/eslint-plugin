import type { Rule } from "eslint";

import { readFileSync } from "node:fs";

import type { NoUnusedExportsOptions } from "../../no-unused-exports/types";

import { withTemporaryProject } from "../../no-unused-exports/__tests__/no-unused-exports-utilities-test-helpers";
import { createScopeLinter } from "./member-scope-test-helpers";

/** One fixture-backed no-unused-public-members lint run. */
export interface MemberFixtureRun {
  /** Files written to the temporary project. */
  files: Record<string, string>;

  /** Optional rule implementation override for adapter-specific fixtures. */
  ruleModule?: Rule.RuleModule;

  /** Optional rule options passed as one options object. */
  ruleOptions?: NoUnusedExportsOptions[];

  /** Relative path of the file being linted. */
  targetRelativePath: string;
}

/**
 * Runs the member rule against one temporary TypeScript project.
 * @param run Fixture files, target file, and optional rule overrides.
 * @returns Message identifiers emitted for the target file.
 * @example
 * ```typescript
 * const messageIds = runMemberFixtureLint({
 *   files: { "src/feature.ts": "export class Feature { unused(): void {} }" },
 *   targetRelativePath: "src/feature.ts",
 * });
 * ```
 */
export const runMemberFixtureLint = (
  run: MemberFixtureRun,
): Promise<(string | undefined)[]> =>
  Promise.resolve(
    withTemporaryProject(
      "member-fixture-",
      { "src/index.ts": "export {};", ...run.files },
      (root, program, resolvePath) => {
        const { config, linter } = createScopeLinter(root, program, {
          options: run.ruleOptions?.[0],
          ruleModule: run.ruleModule,
        });
        const filename = resolvePath(run.targetRelativePath);

        return linter
          .verify(readFileSync(filename, "utf8"), config, filename)
          .map((message) => message.messageId);
      },
    ),
  );
