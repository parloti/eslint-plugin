import type { Rule } from "eslint";

import { describe, expect, it } from "vitest";

import type {
  DeclarationCandidate,
  ExportNamedDeclarationNode,
  ExportSpecifierNode,
  ResolvedSpecifier,
} from "./types";

import { createNamedExportFix } from "./fix";

/**
 * Creates a ranged local export specifier fixture.
 * @param localName Local binding name.
 * @param exportedName Publicly exported name.
 * @param range Source range for the specifier.
 * @returns Ranged export specifier fixture.
 * @example
 * ```typescript
 * const specifier = createSpecifier("value", "value", [9, 14]);
 * void specifier;
 * ```
 */
const createSpecifier = (
  localName: string,
  exportedName: string,
  range: [number, number],
): ExportSpecifierNode => ({
  exported: { name: exportedName, type: "Identifier" } as never,
  local: { name: localName, type: "Identifier" } as never,
  range,
  type: "ExportSpecifier",
});

/**
 * Creates a minimal source-code context for named export fix tests.
 * @param text Complete source text.
 * @param statement Export statement node.
 * @returns Minimal rule context for the fixture.
 * @example
 * ```typescript
 * const context = createContext("export { value };", statement);
 * void context;
 * ```
 */
const createContext = (text: string, statement: ExportNamedDeclarationNode) =>
  ({
    sourceCode: {
      ast: { body: [statement] },
      getAllComments: (): never[] => [],
      getText: (): string => text,
      getTokenAfter: (): undefined => void 0,
      getTokenBefore: (): undefined => void 0,
      text,
    },
  }) as unknown as Rule.RuleContext;

describe("prefer-inline-exports named export fixer", () => {
  it("inlines same-name exports and retains aliased specifiers", () => {
    // Arrange
    const text = "export { value, other as publicOther };";
    const inlineSpecifier = createSpecifier("value", "value", [9, 14]);
    const retainedSpecifier = createSpecifier("other", "publicOther", [16, 39]);
    const statement: ExportNamedDeclarationNode = {
      range: [0, text.length],
      specifiers: [inlineSpecifier, retainedSpecifier],
      type: "ExportNamedDeclaration",
    };
    const candidate: DeclarationCandidate = {
      boundNames: ["value"],
      namespace: "value",
      node: { range: [0, 18], type: "VariableDeclaration" },
    };
    const resolved: ResolvedSpecifier = {
      candidate,
      hasOnlySupportedDefinitions: true,
      specifier: inlineSpecifier,
    };
    const context = createContext(text, statement);
    const replaced: unknown[] = [];
    const fixer = {
      insertTextBefore: (node: unknown, value: string): never => {
        replaced.push({ node, value });
        return {} as never;
      },
      replaceTextRange: (range: [number, number], value: string): never => {
        replaced.push({ range, value });
        return {} as never;
      },
    } as unknown as Rule.RuleFixer;

    // Act
    const actualFixes = createNamedExportFix(
      context,
      statement,
      [resolved],
      (specifier) => (specifier === inlineSpecifier ? [resolved] : []),
    )?.(fixer);

    // Assert
    expect(actualFixes).toHaveLength(2);
    expect(replaced).toStrictEqual([
      { node: candidate.node, value: "export " },
      { range: [0, text.length], value: "export { other as publicOther };" },
    ]);
  });

  it("ignores aliased names that cannot be safely inlined", () => {
    // Arrange
    const text = "export { value as publicValue };";
    const specifier = createSpecifier("value", "publicValue", [9, 31]);
    const statement: ExportNamedDeclarationNode = {
      range: [0, text.length],
      specifiers: [specifier],
      type: "ExportNamedDeclaration",
    };
    const candidate: DeclarationCandidate = {
      boundNames: ["value"],
      namespace: "value",
      node: { range: [0, 18], type: "VariableDeclaration" },
    };
    const resolved: ResolvedSpecifier = {
      candidate,
      hasOnlySupportedDefinitions: true,
      specifier,
    };

    // Act
    const actual = createNamedExportFix(
      createContext(text, statement),
      statement,
      [resolved],
      () => [resolved],
    );

    // Assert
    expect(actual).toBeUndefined();
  });
});
