import type * as ESTree from "estree";

import { parser } from "typescript-eslint";
import { describe, expect, it } from "vitest";

import { hasCapturableActResult } from "./analyzer.classification.helpers";
import {
  getExpressionName,
  isUtilityConstructor,
  isUtilityNamespaceCall,
} from "./analyzer.super";

/** Parser options used by the fixture adapter. */
interface ParseForEslintOptions {
  /** Enables location metadata. */
  loc: boolean;

  /** Enables range metadata. */
  range: boolean;

  /** Parses the fixture as a module. */
  sourceType: "module";
}

/** Parser surface used by the tests. */
interface ParserFixtureAdapter {
  /** Parses source text with ESLint-compatible options. */
  parseForESLint: (
    sourceText: string,
    options: ParseForEslintOptions,
  ) => ParserParseResult;
}

/** Parser result returned by the fixture adapter. */
interface ParserParseResult {
  /** Parsed ESTree program. */
  ast: ESTree.Program;
}

/**
 * Parses a fixture program.
 * @param code Input code value.
 * @returns Return value output.
 * @example
 * ```typescript
 * parseProgram("class Example {}");
 * ```
 */
const parseProgram = (code: string): ESTree.Program =>
  (parser as unknown as ParserFixtureAdapter).parseForESLint(code, {
    loc: true,
    range: true,
    sourceType: "module",
  }).ast;

/**
 * Gets the first class-method statement from a fixture.
 * @param code Input code value.
 * @returns Return value output.
 * @throws {TypeError} Thrown when the fixture does not contain a class method statement.
 * @example
 * ```typescript
 * getFirstClassMethodStatement("class Example { demo() {} }");
 * ```
 */

/**
 * Builds a fixture call with a member callee.
 * @param objectName Callee object identifier.
 * @returns Call-expression fixture.
 * @example
 * ```typescript
 * const call = createNamespaceCall("vi");
 * void call;
 * ```
 */
const createNamespaceCall = (objectName: string): never => {
  return {
    callee: {
      object: { name: objectName, type: "Identifier" },
      property: { name: "fn", type: "Identifier" },
      type: "MemberExpression",
    },
    type: "CallExpression",
  } as never;
};

const getFirstClassMethodStatement = (code: string): ESTree.Statement => {
  const [declaration] = parseProgram(code).body;
  const member =
    declaration?.type === "ClassDeclaration"
      ? declaration.body.body[0]
      : void 0;
  const statement =
    member?.type === "MethodDefinition" ? member.value.body.body[0] : void 0;
  if (statement === void 0) {
    throw new TypeError("Expected a class method statement.");
  }

  return statement;
};

describe("aAA analyzer super handling", () => {
  it("handles super member expressions as unnamed invocations", () => {
    // Arrange
    const statement = getFirstClassMethodStatement(
      "class Child extends Base {\n  demo() {\n    super.run();\n  }\n}",
    );

    // Act
    const actualResult = hasCapturableActResult(statement);

    // Assert
    expect(actualResult).toBe(true);
  });

  it("treats constructor super calls as capturable actions", () => {
    // Arrange
    const statement = getFirstClassMethodStatement(
      "class Child extends Base {\n  constructor() {\n    super();\n  }\n}",
    );

    // Act
    const actualResult = hasCapturableActResult(statement);

    // Assert
    expect(actualResult).toBe(true);
  });

  it("resolves expression names and utility constructors conservatively", () => {
    // Arrange
    const namedMember = {
      property: { name: "run", type: "Identifier" },
      type: "MemberExpression",
    } as never;
    const computedMember = {
      property: { type: "Literal", value: "run" },
      type: "MemberExpression",
    } as never;
    const call = { type: "CallExpression" } as never;
    const mapConstruction = { type: "NewExpression" } as never;
    const unknownConstruction = { type: "NewExpression" } as never;

    // Act
    const actual = {
      callIsUtility: isUtilityConstructor(call, "Map"),
      computedName: getExpressionName(computedMember),
      mapIsUtility: isUtilityConstructor(mapConstruction, "Map"),
      namedMember: getExpressionName(namedMember),
      unknownIsUtility: isUtilityConstructor(unknownConstruction, "Widget"),
    };

    // Assert
    expect(actual).toStrictEqual({
      callIsUtility: false,
      computedName: void 0,
      mapIsUtility: true,
      namedMember: "run",
      unknownIsUtility: false,
    });
  });

  it("recognizes only approved utility namespaces", () => {
    // Arrange
    const viCall = createNamespaceCall("vi");
    const customCall = createNamespaceCall("custom");
    const plainCall = {
      callee: { name: "run", type: "Identifier" },
      type: "CallExpression",
    } as never;

    // Act
    const actual = [
      isUtilityNamespaceCall(viCall),
      isUtilityNamespaceCall(customCall),
      isUtilityNamespaceCall(plainCall),
    ];

    // Assert
    expect(actual).toStrictEqual([true, false, false]);
  });
});
