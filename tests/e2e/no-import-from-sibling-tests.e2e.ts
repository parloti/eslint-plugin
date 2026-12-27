import { describe, expect, it } from "vitest";

import { codeperfectPlugin } from "#root";

import { runRuleCase } from "../support";

const noImportFromSiblingTestsRule =
  codeperfectPlugin.rules["no-import-from-sibling-tests"];

const siblingFixturePath = "../tests/e2e/no-import-from-sibling-tests.e2e";

describe("no-import-from-sibling-tests e2e", () => {
  it("rejects static, dynamic, and type-only sibling-test imports", () => {
    // Arrange
    const code = [
      `import "${siblingFixturePath}";`,
      `export * from "${siblingFixturePath}";`,
      `export { default as sibling } from "${siblingFixturePath}";`,
      `void import("${siblingFixturePath}");`,
      `const sibling = require("${siblingFixturePath}");`,
      `type Sibling = import("${siblingFixturePath}").Sibling;`,
      `import sibling = require("${siblingFixturePath}");`,
      'import { createRequire } from "node:module";',
      "const require = createRequire(import.meta.url);",
      `void require("${siblingFixturePath}");`,
    ].join("\n");

    // Act
    const actual = runRuleCase(
      "no-import-from-sibling-tests",
      noImportFromSiblingTestsRule,
      { code, filename: "src/coverage-probe.ts" },
    );

    // Assert
    expect(actual.messageIds).toStrictEqual([
      "siblingTestsImport",
      "siblingTestsImport",
      "siblingTestsImport",
      "siblingTestsImport",
      "siblingTestsImport",
      "siblingTestsImport",
      "siblingTestsImport",
      "siblingTestsImport",
    ]);
  });

  it("allows unresolved paths and ignores user-defined require and computed imports", () => {
    // Arrange
    const code = [
      'import "../tests/e2e/no-import-from-sibling-tests.e2e";',
      "const require = (specifier: string): string => specifier;",
      `void require("${siblingFixturePath}");`,
      "void import(`../tests/e2e/no-import-from-sibling-tests.e2e/${suffix}`);",
      'void import("../not-a-sibling-test");',
    ].join("\n");

    // Act
    const actual = runRuleCase(
      "no-import-from-sibling-tests",
      noImportFromSiblingTestsRule,
      { code, filename: "src/coverage-probe.ts" },
    );

    // Assert
    expect(actual.messageIds).toStrictEqual(["siblingTestsImport"]);
  });
});
