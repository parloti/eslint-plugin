import { describe, expect, it } from "vitest";

import { codeperfectPlugin } from "#root";

import { runRuleCase } from "../support";

const preferViMockedImportRule =
  codeperfectPlugin.rules["prefer-vi-mocked-import"];

describe("prefer-vi-mocked-import e2e", () => {
  it.each([
    {
      code: [
        "const installDevelopmentDependencies = vi.fn();",
        'vi.mock(import("./dependencies"), () => ({ installDevelopmentDependencies }));',
        "installDevelopmentDependencies.mockResolvedValue(void 0);",
        "",
      ].join("\n"),
      errors: [{ messageId: "preferViMockedImport" }],
      filename: "example.spec.ts",
      output: [
        'import { installDevelopmentDependencies } from "./dependencies";',
        "",
        'vi.mock(import("./dependencies"), () => ({ installDevelopmentDependencies: vi.fn() }));',
        "vi.mocked(installDevelopmentDependencies).mockResolvedValue(void 0);",
        "",
      ].join("\n"),
    },
    {
      code: [
        "/** Mocked getParentFolder utility. */",
        "const installDevelopmentDependencies = vi.fn();",
        'vi.mock(import("./dependencies"), () => ({ installDevelopmentDependencies }));',
        "installDevelopmentDependencies.mockResolvedValue(void 0);",
        "",
        "const x = 0",
        "",
        "const dependencies = vi.fn();",
        'vi.mock(import("./dep"), () => ({ dependencies }));',
        "dependencies.mockResolvedValue(void 0);",
        "",
      ].join("\n"),
      errors: [
        { messageId: "preferViMockedImport" },
        { messageId: "preferViMockedImport" },
      ],
      filename: "example.spec.ts",
      output: [
        'import { dependencies } from "./dep";',
        'import { installDevelopmentDependencies } from "./dependencies";',
        "",
        'vi.mock(import("./dependencies"), () => ({ installDevelopmentDependencies: vi.fn() }));',
        "vi.mocked(installDevelopmentDependencies).mockResolvedValue(void 0);",
        "",
        "const x = 0",
        "",
        'vi.mock(import("./dep"), () => ({ dependencies: vi.fn() }));',
        "vi.mocked(dependencies).mockResolvedValue(void 0);",
        "",
      ].join("\n"),
    },
  ])("rewrites direct mocks to vi.mocked imports %#", (testCase) => {
    // Arrange
    const ruleName = "prefer-vi-mocked-import";

    // Act
    const result = runRuleCase(ruleName, preferViMockedImportRule, testCase);

    // Assert
    expect(result.messageIds).toStrictEqual(
      testCase.errors.map((error) => error.messageId),
    );
    expect(result.output).toBe(testCase.output);
  });

  it("accepts reused mock bindings", () => {
    // Arrange
    const testCase = {
      code: [
        "const installDevelopmentDependencies = vi.fn();",
        "console.log(installDevelopmentDependencies);",
        'vi.mock(import("./dependencies"), () => ({ installDevelopmentDependencies }));',
        "installDevelopmentDependencies.mockResolvedValue(void 0);",
        "",
      ].join("\n"),
      filename: "example.spec.ts",
    };

    // Act
    const result = runRuleCase(
      "prefer-vi-mocked-import",
      preferViMockedImportRule,
      testCase,
    );

    // Assert
    expect(result.messageIds).toStrictEqual([]);
  });

  it("adds mocked names to an existing import from the same module", () => {
    // Arrange
    const testCase = {
      code: [
        'import { existing } from "./dependencies";',
        "const installDevelopmentDependencies = vi.fn();",
        'vi.mock(import("./dependencies"), () => ({ installDevelopmentDependencies }));',
        "installDevelopmentDependencies.mockResolvedValue(void 0);",
        "",
      ].join("\n"),
      errors: [{ messageId: "preferViMockedImport" }],
      filename: "example.spec.ts",
      output: [
        'import { existing, installDevelopmentDependencies } from "./dependencies";',
        'vi.mock(import("./dependencies"), () => ({ installDevelopmentDependencies: vi.fn() }));',
        "vi.mocked(installDevelopmentDependencies).mockResolvedValue(void 0);",
        "",
      ].join("\n"),
    };

    // Act
    const result = runRuleCase(
      "prefer-vi-mocked-import",
      preferViMockedImportRule,
      testCase,
    );

    // Assert
    expect(result.messageIds).toStrictEqual(["preferViMockedImport"]);
    expect(result.output).toBe(testCase.output);
  });

  it("skips a mocked name that collides with another import", () => {
    // Arrange
    const testCase = {
      code: [
        'import { installDevelopmentDependencies } from "./other";',
        "installDevelopmentDependencies.mockResolvedValue(void 0);",
        'vi.mock(import("./dependencies"), () => ({ installDevelopmentDependencies: vi.fn() }));',
      ].join("\n"),
      filename: "example.spec.ts",
    };

    // Act
    const result = runRuleCase(
      "prefer-vi-mocked-import",
      preferViMockedImportRule,
      testCase,
    );

    // Assert
    expect(result.messageIds).toStrictEqual([]);
  });
});
