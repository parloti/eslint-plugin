import type * as ESTree from "estree";

import { describe, expect, it } from "vitest";

import {
  getAssertOperands,
  getExpectOperands,
  getIdentifierName,
  isAssertionCall,
} from "./analyzer.assertions.operands";

describe("aAA analyzer assertions operands", () => {
  it("extracts expect operands and detects assertion call expressions", () => {
    // Arrange
    const expression = {
      arguments: [{ name: "actualResult", type: "Identifier" }],
      callee: { name: "expect", type: "Identifier" },
      type: "CallExpression",
    } as unknown as ESTree.CallExpression;

    // Act
    const actual = {
      assertionCall: isAssertionCall(expression),
      operands: getExpectOperands(expression),
    };

    // Assert
    expect(actual).toStrictEqual({
      assertionCall: true,
      operands: {
        actual: { name: "actualResult", type: "Identifier" },
        expected: void 0,
      },
    });
  });

  it.each(["expectTypeOf", "assertType"])(
    "treats %s() as an assertion call",
    (calleeName) => {
      // Arrange
      const expression = {
        arguments: [],
        callee: { name: calleeName, type: "Identifier" },
        type: "CallExpression",
      } as unknown as ESTree.CallExpression;

      // Act
      const actual = isAssertionCall(expression);

      // Assert
      expect(actual).toBe(true);
    },
  );

  it("handles non-assertion callees, spreads, and nested expect chains", () => {
    // Arrange
    const identifier = { name: "value", type: "Identifier" };
    const spread = { type: "SpreadElement" };
    const expectCall = {
      arguments: [identifier],
      callee: { name: "expect", type: "Identifier" },
      type: "CallExpression",
    } as unknown as ESTree.CallExpression;
    const nonExpectCall = {
      arguments: [],
      callee: { name: "build", type: "Identifier" },
      type: "CallExpression",
    } as unknown as ESTree.CallExpression;
    const assertSpreadCall = {
      arguments: [spread],
      callee: {
        object: { name: "assert", type: "Identifier" },
        property: { name: "equal", type: "Identifier" },
        type: "MemberExpression",
      },
      type: "CallExpression",
    } as unknown as ESTree.CallExpression;
    const spreadExpectCall = {
      arguments: [spread],
      callee: { name: "expect", type: "Identifier" },
      type: "CallExpression",
    } as unknown as ESTree.CallExpression;
    const nestedSpreadCall = {
      arguments: [spread],
      callee: {
        object: expectCall,
        property: { name: "toBe", type: "Identifier" },
        type: "MemberExpression",
      },
      type: "CallExpression",
    } as unknown as ESTree.CallExpression;
    const unknownMemberCall = {
      arguments: [],
      callee: {
        object: nonExpectCall,
        property: { name: "run", type: "Identifier" },
        type: "MemberExpression",
      },
      type: "CallExpression",
    } as unknown as ESTree.CallExpression;

    // Act
    const actual = {
      assertNonAssertion: getAssertOperands(expectCall),
      assertSpread: getAssertOperands(assertSpreadCall),
      identifierName: getIdentifierName({ type: "Literal", value: 1 } as never),
      nestedSpread: getExpectOperands(nestedSpreadCall),
      nestedUnknown: getExpectOperands(unknownMemberCall),
      spreadExpect: getExpectOperands(spreadExpectCall),
    };

    // Assert
    expect(actual).toStrictEqual({
      assertNonAssertion: void 0,
      assertSpread: void 0,
      identifierName: void 0,
      nestedSpread: { actual: identifier, expected: void 0 },
      nestedUnknown: void 0,
      spreadExpect: { actual: void 0, expected: void 0 },
    });
  });
});
