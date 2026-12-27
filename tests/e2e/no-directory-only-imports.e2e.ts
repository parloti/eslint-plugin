import { describe, expect, it } from "vitest";

import { codeperfectPlugin } from "#root";

import { runRuleCase } from "../support";

const noDirectoryOnlyImportsRule =
  codeperfectPlugin.rules["no-directory-only-imports"];

describe("no-directory-only-imports e2e", () => {
  it("rejects directory-only static, re-export, type, and dynamic imports", () => {
    // Arrange
    const code = [
      'import "./..";',
      'export * from "..";',
      'export { value } from "../?raw";',
      'type Feature = import(".").Feature;',
      "void import(`../.`);",
    ].join("\n");

    // Act
    const actual = runRuleCase(
      "no-directory-only-imports",
      noDirectoryOnlyImportsRule,
      { code },
    );

    // Assert
    expect(actual.messageIds).toStrictEqual([
      "directoryOnlySpecifier",
      "directoryOnlySpecifier",
      "directoryOnlySpecifier",
      "directoryOnlySpecifier",
      "directoryOnlySpecifier",
    ]);
  });

  it("allows named paths and ignores computed dynamic imports", () => {
    // Arrange
    const code = [
      'import "./feature";',
      'export { value } from "../domain/feature";',
      "void import(`./${feature}`);",
      'void import("@scope/package");',
    ].join("\n");

    // Act
    const actual = runRuleCase(
      "no-directory-only-imports",
      noDirectoryOnlyImportsRule,
      { code },
    );

    // Assert
    expect(actual.messageIds).toStrictEqual([]);
  });
});
