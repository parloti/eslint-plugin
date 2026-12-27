import { Linter } from "eslint";
import { parser } from "typescript-eslint";
import { describe, expect, it } from "vitest";

import { noMixedPlatformPathMockRule } from "./rule";

/**
 * Lints one snippet with the rule enabled.
 * @param code Source code to lint.
 * @returns Reported lint messages.
 * @example
 * ```typescript
 * const messages = lint("vi.mock('node:path');");
 * ```
 */
function lint(code: string): Linter.LintMessage[] {
  return new Linter({ configType: "flat" }).verify(
    code,
    [
      {
        files: ["**/*.ts"],
        languageOptions: { parser, sourceType: "module" },
        plugins: {
          codeperfect: {
            rules: {
              "no-mixed-platform-path-mock": noMixedPlatformPathMockRule,
            },
          },
        },
        rules: { "codeperfect/no-mixed-platform-path-mock": "error" },
      },
    ],
    "example.spec.ts",
  );
}

describe("no-mixed-platform-path-mock rule", () => {
  it("reports a posix member mixed with the host default export", () => {
    // Arrange
    const code = [
      'vi.doMock("node:path", async (importOriginal) => {',
      '  const actual = await importOriginal<typeof import("node:path")>();',
      "  return {",
      "    ...actual,",
      "    default: { ...(actual.default ?? actual), relative: actual.posix.relative },",
      "  };",
      "});",
    ].join("\n");

    // Act
    const actual = lint(code);

    // Assert
    expect(
      actual.map(({ column, line, message }) => ({ column, line, message })),
    ).toStrictEqual([
      {
        column: 47,
        line: 5,
        message:
          "`posix.relative` is mixed with members from another `node:path` implementation; host members such as `sep` differ between Windows and Linux CI. Mock the complete `path.posix` implementation instead.",
      },
    ]);
  });

  it.each([
    'vi.mock("path", () => ({ ...path, join: path.win32.join }));',
    'jest.mock("node:path", () => ({ ...path.win32, join: path.posix.join }));',
    'vi.mock(import("node:path"), () => ({ ...actual, sep: actual["posix"].sep }));',
    'vi.unstable_mockModule("node:path", () => ({ ...actual, relative: posix.relative }));',
    'vi.mock("node:path", () => ({ ...path, ...path.posix }));',
    'vi.mock("node:path", () => ({ ...path.posix, sep: actual.sep }));',
    'vi.mock("node:path", () => ({ join: path.posix.join, sep: path.sep }));',
    'vi.mock("node:path", () => ({ relative: path.posix.relative, sep: actual.default.sep }));',
  ])("reports mixed platform sources: %s", (code) => {
    // Act
    const actual = lint(code);

    // Assert
    expect(actual.map(({ messageId }) => messageId)).toStrictEqual([
      "mixedPlatformPathMock",
    ]);
  });

  it.each([
    'vi.doMock("node:path", async () => { const actual = await import("node:path"); return { ...actual.posix, default: actual.posix }; });',
    'vi.mock("node:path", () => ({ ...path.posix, relative: path.posix.relative }));',
    'vi.mock("node:path", () => ({ relative: path.posix.relative }));',
    'vi.mock("node:path", () => ({ ...actual, relative: vi.fn() }));',
    'vi.mock("node:path", () => ({ ...path.posix, custom: helpers.custom }));',
    'vi.mock("node:path", () => ({ ...path.posix, sep: factory().sep }));',
    'vi.mock("node:fs", () => ({ ...actual, relative: path.posix.relative }));',
    "const mocked = { ...actual, relative: path.posix.relative };",
    "register({ ...actual, relative: path.posix.relative });",
    'other.mock("node:path", () => ({ ...actual, relative: path.posix.relative }));',
    "vi.mock(modulePath, () => ({ ...actual, relative: path.posix.relative }));",
    'vi.mock("node:path", () => ({ ...actual, relative: path.posix[name] }));',
    'vi.mock("node:path", factory, { ...actual, relative: path.posix.relative });',
    'vi.mock("node:path");',
  ])("accepts consistent or unrelated objects: %s", (code) => {
    // Act
    const actual = lint(code);

    // Assert
    expect(actual).toStrictEqual([]);
  });
});
