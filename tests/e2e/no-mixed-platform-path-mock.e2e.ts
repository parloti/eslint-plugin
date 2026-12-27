import { describe, expect, it } from "vitest";

import { codeperfectPlugin } from "#root";

import { runRuleCase } from "../support";

const noMixedPlatformPathMockRule =
  codeperfectPlugin.rules["no-mixed-platform-path-mock"];

describe("no-mixed-platform-path-mock e2e", () => {
  it("rejects a posix member over the host path implementation", () => {
    // Arrange
    const testCase = {
      code: [
        'vi.doMock("node:path", async (importOriginal) => {',
        '  const actual = await importOriginal<typeof import("node:path")>();',
        "  return {",
        "    ...actual,",
        "    default: {",
        "      ...(actual.default ?? actual),",
        "      relative: actual.posix.relative,",
        "    },",
        "  };",
        "});",
      ].join("\n"),
      filename: "example.spec.ts",
    };

    // Act
    const result = runRuleCase(
      "no-mixed-platform-path-mock",
      noMixedPlatformPathMockRule,
      testCase,
    );

    // Assert
    expect(result.diagnostics).toStrictEqual([
      {
        column: 7,
        line: 7,
        messageId: "mixedPlatformPathMock",
        nodeType: void 0,
      },
    ]);
  });

  it("accepts a complete platform implementation", () => {
    // Arrange
    const testCase = {
      code: [
        'vi.doMock("node:path", async (importOriginal) => {',
        '  const actual = await importOriginal<typeof import("node:path")>();',
        "  return { ...actual.posix, default: actual.posix };",
        "});",
      ].join("\n"),
      filename: "example.spec.ts",
    };

    // Act
    const result = runRuleCase(
      "no-mixed-platform-path-mock",
      noMixedPlatformPathMockRule,
      testCase,
    );

    // Assert
    expect(result.messageIds).toStrictEqual([]);
  });
});
