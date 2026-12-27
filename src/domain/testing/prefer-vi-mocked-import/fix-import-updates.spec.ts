import { describe, expect, it } from "vitest";

import { buildCombinedUpdateFixes } from "./fix-import-updates";

describe("prefer-vi-mocked-import fix-import-updates", () => {
  it("exports the combined update helper", () => {
    // Arrange
    const expectedType = "function";

    // Act
    const actualType = typeof buildCombinedUpdateFixes;

    // Assert
    expect(actualType).toBe(expectedType);
  });

  it("merges and sorts compatible import updates while skipping new imports", () => {
    // Arrange
    const replacements: { range: [number, number]; text: string }[] = [];
    const fixer = {
      replaceTextRange: (range: [number, number], text: string): never => {
        replacements.push({ range, text });
        return {} as never;
      },
    } as never;
    const plans = new Map([
      [
        "./first",
        {
          moduleSpecifier: "./first",
          names: new Set(["alpha", "zeta"]),
          update: {
            existingNamedImports: [],
            range: [0, 10] as [number, number],
          },
        },
      ],
      ["./new", { moduleSpecifier: "./new", names: new Set(["newName"]) }],
      [
        "./second",
        {
          moduleSpecifier: "./second",
          names: new Set(["beta", "gamma"]),
          update: {
            existingNamedImports: [],
            range: [11, 22] as [number, number],
          },
        },
      ],
    ]) as never;

    // Act
    const actual = buildCombinedUpdateFixes(plans, fixer);

    // Assert
    expect(actual).toHaveLength(2);
    expect(replacements).toStrictEqual([
      { range: [0, 10], text: 'import { alpha, zeta } from "./first";' },
      { range: [11, 22], text: 'import { beta, gamma } from "./second";' },
    ]);
  });
});
