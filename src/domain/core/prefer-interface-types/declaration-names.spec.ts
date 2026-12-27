import { describe, expect, it } from "vitest";

import { EXPLICIT_NULL } from "../../../explicit-null";
import { runFix } from "./__tests__";
import { collectScopeNames, collectTopLevelNames } from "./declaration-names";

/**
 * Builds a minimal identifier-shaped AST node.
 * @param name Identifier spelling.
 * @returns Identifier-shaped AST node.
 * @example
 * ```typescript
 * const node = identifier("value");
 * void node;
 * ```
 */
const identifier = (name: string) => ({ name, type: "Identifier" });

describe("prefer interface types declaration collisions", () => {
  it("collects scope and top-level names from all supported declaration shapes", () => {
    // Arrange
    const scopeManager = {
      scopes: [
        { variables: [{ name: "scoped" }, { name: 42 }] },
        { variables: void 0 },
      ],
    };
    const statements = [
      {
        specifiers: [{ local: { name: "imported" } }],
        type: "ImportDeclaration",
      },
      { declaration: EXPLICIT_NULL, type: "ExportNamedDeclaration" },
      {
        declaration: {
          id: identifier("defaultClass"),
          type: "ClassDeclaration",
        },
        type: "ExportDefaultDeclaration",
      },
      {
        declarations: [
          { id: identifier("plain") },
          { id: { left: identifier("assigned"), type: "AssignmentPattern" } },
          { id: { argument: identifier("rest"), type: "RestElement" } },
          {
            id: {
              elements: [identifier("arrayValue"), EXPLICIT_NULL],
              type: "ArrayPattern",
            },
          },
          {
            id: {
              properties: [
                { type: "Property", value: identifier("objectValue") },
                { argument: identifier("objectRest"), type: "RestElement" },
              ],
              type: "ObjectPattern",
            },
          },
        ],
        type: "VariableDeclaration",
      },
      {
        declarations: [{ id: { name: "unknown", type: "MemberExpression" } }],
        type: "VariableDeclaration",
      },
      { id: EXPLICIT_NULL, type: "TSModuleDeclaration" },
      { expression: identifier("ignored"), type: "ExpressionStatement" },
    ];

    // Act
    const actual = {
      scopeNames: collectScopeNames(scopeManager as never),
      topLevelNames: collectTopLevelNames(statements),
    };

    // Assert
    expect(actual.scopeNames).toStrictEqual(new Set(["scoped"]));
    expect(actual.topLevelNames).toStrictEqual(
      new Set([
        "arrayValue",
        "assigned",
        "defaultClass",
        "imported",
        "objectRest",
        "objectValue",
        "plain",
        "rest",
      ]),
    );
  });

  it("reserves exported and destructured top-level value names", () => {
    // Arrange
    const code = [
      "declare const values: unknown[];",
      "declare const objectValue: Record<string, unknown>;",
      "export const [Input = values[0], , ...Input1] = values;",
      "export const { value: Input2, ...Input3 } = objectValue;",
      "export default function Input4(): void {}",
      "export { Input4 };",
      "function demo(input: { value: string }): void {}",
    ].join("\n");

    // Act
    const actualOutput = runFix(code).output;

    // Assert
    expect(actualOutput).toContain("function demo(input: Input5)");
    expect(actualOutput).toContain("interface Input5 { value: string }");
  });
});
