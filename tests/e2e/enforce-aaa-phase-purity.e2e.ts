import { Linter } from "eslint";
import { parser } from "typescript-eslint";
import { describe, expect, it } from "vitest";

import { codeperfectPlugin } from "#root";

import { runRuleCase } from "../support";

const enforceAaaStructureRule =
  codeperfectPlugin.rules["enforce-aaa-structure"];

/**
 * Provides deterministic ordering for optional message identifiers.
 * @param left First message id.
 * @param right Second message id.
 * @returns Comparison result suitable for Array#toSorted.
 * @example
 * ```typescript
 * const result = compareMessageIds("a", "b");
 * void result;
 * ```
 */
function compareMessageIds(left = "", right = ""): number {
  return left.localeCompare(right);
}

/**
 * Runs the rule against inline source text and returns emitted message ids.
 * @param code Source code to lint.
 * @returns Emitted message ids for the supplied source.
 * @example
 * ```typescript
 * const messageIds = runRule('it("demo", () => {});');
 * void messageIds;
 * ```
 */
function runRule(code: string): (string | undefined)[] {
  const linter = new Linter({ configType: "flat" });

  return linter
    .verify(
      code,
      [
        {
          files: ["**/*.ts"],
          languageOptions: { ecmaVersion: 2022, parser, sourceType: "module" },
          plugins: {
            codeperfect: {
              rules: { "enforce-aaa-structure": enforceAaaStructureRule },
            },
          },
          rules: { "codeperfect/enforce-aaa-structure": "error" },
        },
      ],
      "example.spec.ts",
    )
    .map((message) => message.messageId);
}

describe("enforce-aaa-phase-purity e2e", () => {
  it.each([
    {
      code: [
        'it("keeps async work out of arrange", async () => {',
        "  // Arrange",
        "  let expectedValue = 1;",
        "  const actualResult = await run();",
        "",
        "  // Act",
        "  setupHarness();",
        "",
        "  // Assert",
        "  expectedValue = 2;",
        "  expect(actualResult).toBe(expectedValue);",
        "});",
      ].join("\n"),
      errors: [
        { messageId: "missingMeaningfulAct" },
        { messageId: "awaitOutsideAct" },
        { messageId: "asyncInArrange" },
        { messageId: "actionInArrange" },
        { messageId: "setupAfterAct" },
        { messageId: "mutationAfterAct" },
      ],
      filename: "example.spec.ts",
    },
    {
      code: [
        'test("keeps assertions in assert", () => {',
        "  // Arrange",
        "  const expectedValue = 1;",
        "",
        "  // Act",
        "  expect(run()).toBe(expectedValue);",
        "",
        "  // Assert",
        "  const actualResult = 1;",
        "  expect(actualResult).toBe(expectedValue);",
        "});",
      ].join("\n"),
      errors: [{ messageId: "assertionOutsideAssert" }],
      filename: "example.spec.ts",
    },
  ])("rejects impure AAA phases %#", (testCase) => {
    // Arrange
    const ruleName = "enforce-aaa-phase-purity";

    // Act
    const actual = runRuleCase(
      ruleName,
      enforceAaaStructureRule,
      testCase,
    ).messageIds.toSorted(compareMessageIds);

    // Assert
    expect(actual).toStrictEqual(
      testCase.errors
        .map((error) => error.messageId)
        .toSorted(compareMessageIds),
    );
  });

  it.each([
    {
      code: [
        'it("keeps phases pure", async () => {',
        "  // Arrange",
        "  const input = 1;",
        "  const expectedValue = 2;",
        "",
        "  // Act",
        "  const actualResult = await run(input);",
        "",
        "  // Assert",
        "  expect(actualResult).toBe(expectedValue);",
        "});",
      ].join("\n"),
      filename: "example.spec.ts",
    },
    {
      code: [
        'it("allows combined act and assert markers", () => {',
        "",
        "  // Arrange",
        "  const input = 1;",
        "",
        "  // Act & Assert",
        "  const actualResult = run(input);",
        "  expect(actualResult).toBe(1);",
        "});",
      ].join("\n"),
      filename: "example.spec.ts",
    },
    {
      code: [
        'it("allows assertion-local projections", () => {',
        "  // Act",
        "  const reportDescriptor = run();",
        "",
        "  // Assert",
        "  const actualSuggestions = reportDescriptor?.suggest as",
        "    | Rule.SuggestionReportDescriptor[]",
        "    | undefined;",
        '  expect(reportDescriptor).toMatchObject({ messageId: "emptyExample" });',
        "  expect(actualSuggestions).toHaveLength(1);",
        "  expect(actualSuggestions).toMatchObject([",
        '    { messageId: "removeEmptyExample" },',
        "  ]);",
        "});",
      ].join("\n"),
      filename: "example.spec.ts",
    },
  ])("accepts pure AAA phases %#", (testCase) => {
    // Arrange
    const ruleName = "enforce-aaa-phase-purity";

    // Act
    const result = runRuleCase(ruleName, enforceAaaStructureRule, testCase);

    // Assert
    expect(result.messageIds).toStrictEqual([]);
  });

  it("rejects evaluated expressions inside expect", () => {
    // Arrange
    const testCase = {
      code: [
        'it("keeps evaluation out of assert", () => {',
        "  // Arrange",
        "  const input = core;",
        "",
        "  // Act & Assert",
        "  expect(getRuleKeys(input)).toStrictEqual([",
        '    "codeperfect/no-multiple-declarators",',
        '    "codeperfect/prefer-interface-types",',
        "  ]);",
        "});",
      ].join("\n"),
      errors: [{ messageId: "nonAssertionInAssert" }],
      filename: "example.spec.ts",
    };

    // Act
    const result = runRuleCase(
      "enforce-aaa-structure",
      enforceAaaStructureRule,
      testCase,
    );

    // Assert
    expect(result.messageIds).toStrictEqual(
      testCase.errors.map((error) => error.messageId),
    );
    expect(result.output).toBeUndefined();
  });

  it("tracks bindings from array and nested object destructuring", () => {
    // Arrange
    const testCase = {
      code: [
        'it("tracks destructured values", () => {',
        "  // Arrange",
        "  const [input = 1, ...remaining] = [1, 2];",
        "  const { expected: expectedValue } = { expected: 1 };",
        "",
        "  // Act",
        "  const actualResult = run(input);",
        "",
        "  // Assert",
        "  expect(actualResult).toBe(expectedValue);",
        "  expect(remaining).toStrictEqual([2]);",
        "});",
      ].join("\n"),
      filename: "example.spec.ts",
    };

    // Act
    const result = runRuleCase(
      "enforce-aaa-structure",
      enforceAaaStructureRule,
      testCase,
    );

    // Assert
    expect(result.messageIds).toStrictEqual([]);
  });
});

describe("enforce-aaa-phase-purity current limitations", () => {
  it("currently reports metadata-only self-tests as assertions outside assert", () => {
    // Arrange
    const code = [
      'it("defines metadata and messages", () => {',
      "  // Arrange",
      '  expect(rule.meta?.messages).toHaveProperty("missingMeaningfulAct");',
      "",
      "  // Act & Assert",
      '  expect(rule.meta?.docs?.description).toContain("phases");',
      "});",
    ].join("\n");

    // Act
    const actualMessageIds = runRule(code);

    // Assert
    expect(actualMessageIds).toStrictEqual(["assertionOutsideAssert"]);
  });

  it("currently reports helper-driven utility specs as setup after act", () => {
    // Arrange
    const code = [
      'it("checks lintable filenames", () => {',
      "  // Arrange",
      "  const state = getOptions([]);",
      "",
      "  // Act",
      '  const filename = "src/index.ts";',
      "  const lintable = shouldLintFile(filename, state.folders, state.names);",
      "",
      "  // Assert",
      "  expect(lintable).toBe(true);",
      "});",
    ].join("\n");

    // Act
    const actualMessageIds = runRule(code);

    // Assert
    expect(actualMessageIds).toStrictEqual(["setupAfterAct"]);
  });
});
