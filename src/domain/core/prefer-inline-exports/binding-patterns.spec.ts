import { describe, expect, it } from "vitest";

import type { ExplicitNull } from "../../../explicit-null";
import type { AstNode } from "./types";

import { collectBindingNames } from "./binding-patterns";

/**
 * Builds a minimal parser node for binding-pattern tests.
 * @param type Parser node type discriminator.
 * @param props Child nodes and parser-specific properties.
 * @returns Node shaped like the parser output consumed by the rule.
 * @example
 * ```typescript
 * const node = createNode("Identifier", { name: "value" });
 * ```
 */
const createNode = (type: string, props: object = {}): AstNode => ({
  type,
  ...props,
});

/**
 * Creates an identifier binding node.
 * @param name Identifier spelling.
 * @returns Identifier node for the given name.
 * @example
 * ```typescript
 * const node = createIdentifier("value");
 * ```
 */
const createIdentifier = (name: string): AstNode =>
  createNode("Identifier", { name });

/**
 * Null AST value for absent parser fields such as array-pattern holes.
 * @example
 * ```typescript
 * const elements = [createIdentifier("first"), nullNode];
 * ```
 */
const nullNode = JSON.parse("null") as ExplicitNull;

describe("collectBindingNames", () => {
  it("collects an identifier binding", () => {
    // Act
    const actual = collectBindingNames(createIdentifier("value"));

    // Assert
    expect(actual).toStrictEqual(["value"]);
  });

  it("collects a rest element binding", () => {
    // Arrange
    const argument = createIdentifier("rest");
    const restElement = createNode("RestElement", { argument });

    // Act
    const actual = collectBindingNames(restElement);

    // Assert
    expect(actual).toStrictEqual(["rest"]);
  });

  it("collects an assignment pattern binding", () => {
    // Arrange
    const left = createIdentifier("withDefault");
    const pattern = createNode("AssignmentPattern", { left });

    // Act
    const actual = collectBindingNames(pattern);

    // Assert
    expect(actual).toStrictEqual(["withDefault"]);
  });

  it("collects array pattern bindings and skips holes", () => {
    // Arrange
    const first = createIdentifier("first");
    const secondTarget = createIdentifier("second");
    const second = createNode("AssignmentPattern", { left: secondTarget });
    const restTarget = createIdentifier("rest");
    const rest = createNode("RestElement", { argument: restTarget });
    const pattern = createNode("ArrayPattern", {
      elements: [first, nullNode, second, rest],
    });

    // Act
    const actual = collectBindingNames(pattern);

    // Assert
    expect(actual).toStrictEqual(["first", "second", "rest"]);
  });

  it("collects nested object patterns inside array patterns", () => {
    // Arrange
    const value = createIdentifier("nested");
    const property = createNode("Property", { value });
    const objectPattern = createNode("ObjectPattern", {
      properties: [property],
    });
    const pattern = createNode("ArrayPattern", { elements: [objectPattern] });

    // Act
    const actual = collectBindingNames(pattern);

    // Assert
    expect(actual).toStrictEqual(["nested"]);
  });

  it("returns undefined for an unsupported array element", () => {
    // Arrange
    const element = createNode("MemberExpression");
    const pattern = createNode("ArrayPattern", { elements: [element] });

    // Act
    const actual = collectBindingNames(pattern);

    // Assert
    expect(actual).toBeUndefined();
  });

  it("collects object pattern bindings from properties and rest", () => {
    // Arrange
    const firstValue = createIdentifier("first");
    const first = createNode("Property", { value: firstValue });
    const secondTarget = createIdentifier("second");
    const secondAssignment = createNode("AssignmentPattern", {
      left: secondTarget,
    });
    const second = createNode("Property", { value: secondAssignment });
    const restTarget = createIdentifier("rest");
    const rest = createNode("RestElement", { argument: restTarget });
    const pattern = createNode("ObjectPattern", {
      properties: [first, second, rest],
    });

    // Act
    const actual = collectBindingNames(pattern);

    // Assert
    expect(actual).toStrictEqual(["first", "second", "rest"]);
  });

  it("collects nested patterns inside object properties", () => {
    // Arrange
    const value = createIdentifier("deep");
    const innerProperty = createNode("Property", { value });
    const innerPattern = createNode("ObjectPattern", {
      properties: [innerProperty],
    });
    const outerProperty = createNode("Property", { value: innerPattern });
    const pattern = createNode("ObjectPattern", {
      properties: [outerProperty],
    });

    // Act
    const actual = collectBindingNames(pattern);

    // Assert
    expect(actual).toStrictEqual(["deep"]);
  });

  it("returns undefined for an unsupported object property value", () => {
    // Arrange
    const value = createNode("MemberExpression");
    const property = createNode("Property", { value });
    const pattern = createNode("ObjectPattern", { properties: [property] });

    // Act
    const actual = collectBindingNames(pattern);

    // Assert
    expect(actual).toBeUndefined();
  });

  it("returns undefined for an unsupported rest argument", () => {
    // Arrange
    const argument = createNode("MemberExpression");
    const pattern = createNode("RestElement", { argument });

    // Act
    const actual = collectBindingNames(pattern);

    // Assert
    expect(actual).toBeUndefined();
  });

  it("returns undefined for an unsupported assignment target", () => {
    // Arrange
    const left = createNode("MemberExpression");
    const pattern = createNode("AssignmentPattern", { left });

    // Act
    const actual = collectBindingNames(pattern);

    // Assert
    expect(actual).toBeUndefined();
  });

  it("returns undefined for an unsupported node type", () => {
    // Act
    const actual = collectBindingNames(createNode("MemberExpression"));

    // Assert
    expect(actual).toBeUndefined();
  });
});
