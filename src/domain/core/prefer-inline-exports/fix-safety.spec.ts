import type { Rule } from "eslint";

import { describe, expect, it } from "vitest";

import type { AstNode, ExportNamedDeclarationNode } from "./types";

import {
  canRemoveWholeStatement,
  getExportInsertionPoint,
  hasCommentsInside,
} from "./fix-safety";

/**
 * Builds a minimal parser node for fix-safety tests.
 * @param type Parser node type discriminator.
 * @param props Child nodes, ranges, and parser-specific properties.
 * @returns Node shaped like the parser output consumed by the rule.
 * @example
 * ```typescript
 * const node = createNode("ExportNamedDeclaration", { range: [0, 10] });
 * ```
 */
const createNode = (type: string, props: object = {}): AstNode => ({
  type,
  ...props,
});

/** Source-code members exposed by the context stub. */
interface ContextOptions {
  /** Top-level statements in the synthetic program. */
  body?: AstNode[];
  /** Comments returned by the source code. */
  comments?: AstNode[];
  /** First token reported for the next statement. */
  firstToken?: unknown;
  /** Source text used for comment-gap checks. */
  text?: string;
  /** Token reported after the inspected statement. */
  tokenAfter?: unknown;
  /** Token reported before the inspected statement. */
  tokenBefore?: unknown;
}

/**
 * Creates a rule context backed by synthetic source-code members.
 * @param options Source-code members to expose on the stub.
 * @returns Context cast to the ESLint rule context type.
 * @example
 * ```typescript
 * const context = createContext({ body: [statement] });
 * ```
 */
const createContext = (options: ContextOptions): Rule.RuleContext =>
  ({
    sourceCode: {
      ast: { body: options.body ?? [] },
      getAllComments: () => options.comments ?? [],
      getFirstToken: () => options.firstToken,
      getTokenAfter: () => options.tokenAfter,
      getTokenBefore: () => options.tokenBefore,
      text: options.text ?? "",
    },
  }) as unknown as Rule.RuleContext;

describe("hasCommentsInside", () => {
  it("returns true for a node without a source range", () => {
    // Arrange
    const node = createNode("ExportNamedDeclaration");
    const context = createContext({});

    // Act
    const actual = hasCommentsInside(context, node);

    // Assert
    expect(actual).toBe(true);
  });
});

describe("getExportInsertionPoint", () => {
  it("returns the declaration when it has no decorators", () => {
    // Arrange
    const node = createNode("ClassDeclaration");
    const context = createContext({});

    // Act
    const actual = getExportInsertionPoint(context, node);

    // Assert
    expect(actual).toBe(node);
  });

  it("returns the declaration when decorators have no source range", () => {
    // Arrange
    const node = createNode("ClassDeclaration", {
      decorators: [createNode("Decorator")],
    });
    const context = createContext({});

    // Act
    const actual = getExportInsertionPoint(context, node);

    // Assert
    expect(actual).toBe(node);
  });

  it("returns the token after the last decorator", () => {
    // Arrange
    const node = createNode("ClassDeclaration", {
      decorators: [
        createNode("Decorator", { range: [0, 6] }),
        createNode("Decorator", { range: [7, 15] }),
      ],
    });
    const token = createNode("Keyword", { value: "class" });
    const context = createContext({ tokenAfter: token });

    // Act
    const actual = getExportInsertionPoint(context, node);

    // Assert
    expect(actual).toBe(token);
  });

  it("returns the declaration when no token follows the decorator", () => {
    // Arrange
    const node = createNode("ClassDeclaration", {
      decorators: [createNode("Decorator", { range: [0, 6] })],
    });
    const context = createContext({});

    // Act
    const actual = getExportInsertionPoint(context, node);

    // Assert
    expect(actual).toBe(node);
  });
});

describe("canRemoveWholeStatement", () => {
  it("returns false when the statement is not in the program body", () => {
    // Arrange
    const statement = createNode("ExportNamedDeclaration", {
      range: [0, 10],
    }) as ExportNamedDeclarationNode;
    const other = createNode("VariableDeclaration");
    const context = createContext({ body: [other] });

    // Act
    const actual = canRemoveWholeStatement(context, statement);

    // Assert
    expect(actual).toBe(false);
  });

  it("returns false when the statement has no source range", () => {
    // Arrange
    const statement = createNode(
      "ExportNamedDeclaration",
    ) as ExportNamedDeclarationNode;
    const context = createContext({ body: [statement] });

    // Act
    const actual = canRemoveWholeStatement(context, statement);

    // Assert
    expect(actual).toBe(false);
  });

  it("ignores comments without a source range", () => {
    // Arrange
    const statement = createNode("ExportNamedDeclaration", {
      range: [0, 10],
    }) as ExportNamedDeclarationNode;
    const comment = createNode("Line");
    const nextToken = createNode("Punctuator");
    const context = createContext({
      body: [statement],
      comments: [comment],
      tokenAfter: nextToken,
    });

    // Act
    const actual = canRemoveWholeStatement(context, statement);

    // Assert
    expect(actual).toBe(true);
  });
});
