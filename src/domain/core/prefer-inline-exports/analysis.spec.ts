import { describe, expect, it } from "vitest";

import type { ExplicitNull } from "../../../explicit-null";
import type {
  AstNode,
  ExportSpecifierNode,
  ProgramNode,
  ProgramScope,
} from "./types";

import {
  collectDeclarationCandidates,
  getExportedName,
  getIdentifierName,
  getProgramScope,
  resolveExportSpecifier,
  resolveLocalName,
} from "./analysis";

/**
 * Builds a minimal parser node for analysis tests.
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
 * Creates a Program node wrapping top-level statements.
 * @param body Top-level statement nodes.
 * @returns Program node for scope and candidate lookups.
 * @example
 * ```typescript
 * const node = createProgram([createNode("VariableDeclaration")]);
 * ```
 */
const createProgram = (body: AstNode[]): ProgramNode =>
  createNode("Program", { body }) as ProgramNode;

/**
 * Null AST value for absent parser fields such as declaration identifiers.
 * @example
 * ```typescript
 * const declaration = createNode("FunctionDeclaration", { id: nullNode });
 * ```
 */
const nullNode = JSON.parse("null") as ExplicitNull;

describe("getProgramScope", () => {
  it("finds the module scope for the program", () => {
    // Arrange
    const node = createProgram([]);
    const scope = { block: node, type: "module" };

    // Act
    const actual = getProgramScope({ scopes: [scope] }, node);

    // Assert
    expect(actual).toBe(scope);
  });

  it("falls back to the program-block scope without a module type", () => {
    // Arrange
    const node = createProgram([]);
    const scope = { block: node };

    // Act
    const actual = getProgramScope({ scopes: [scope] }, node);

    // Assert
    expect(actual).toBe(scope);
  });

  it("returns undefined without a matching scope", () => {
    // Arrange
    const node = createProgram([]);
    const otherProgram = createNode("Program");
    const scope = { block: otherProgram, type: "module" };

    // Act
    const actual = getProgramScope({ scopes: [scope] }, node);

    // Assert
    expect(actual).toBeUndefined();
  });

  it("returns undefined without a scope manager", () => {
    // Act
    const actual = getProgramScope(undefined, createProgram([]));

    // Assert
    expect(actual).toBeUndefined();
  });
});

describe("getExportedName", () => {
  it("reads an identifier exported name", () => {
    // Act
    const actual = getExportedName(createNode("Identifier", { name: "value" }));

    // Assert
    expect(actual).toBe("value");
  });

  it("reads a string literal exported name", () => {
    // Arrange
    const node = createNode("Literal", { value: "value-name" });

    // Act
    const actual = getExportedName(node);

    // Assert
    expect(actual).toBe("value-name");
  });

  it("returns undefined for a non-string literal", () => {
    // Arrange
    const node = createNode("Literal", { value: 42 });

    // Act
    const actual = getExportedName(node);

    // Assert
    expect(actual).toBeUndefined();
  });

  it("returns undefined for an unsupported exported node", () => {
    // Act
    const actual = getExportedName(createNode("TemplateLiteral"));

    // Assert
    expect(actual).toBeUndefined();
  });
});

describe("getIdentifierName", () => {
  it("returns undefined for a non-identifier node", () => {
    // Act
    const actual = getIdentifierName(createNode("Literal"));

    // Assert
    expect(actual).toBeUndefined();
  });
});

describe("collectDeclarationCandidates", () => {
  it("skips variable declarations with unsupported kinds", () => {
    // Arrange
    const declarator = createNode("VariableDeclarator", {
      id: createNode("Identifier", { name: "value" }),
    });
    const node = createProgram([
      createNode("VariableDeclaration", {
        declarations: [declarator],
        kind: "using",
      }),
    ]);

    // Act
    const actual = collectDeclarationCandidates(node);

    // Assert
    expect(actual.size).toBe(0);
  });

  it("skips declarations with unsupported binding patterns", () => {
    // Arrange
    const declarator = createNode("VariableDeclarator", {
      id: createNode("MemberExpression"),
    });
    const node = createProgram([
      createNode("VariableDeclaration", {
        declarations: [declarator],
        kind: "const",
      }),
    ]);

    // Act
    const actual = collectDeclarationCandidates(node);

    // Assert
    expect(actual.size).toBe(0);
  });

  it("skips named declarations without an identifier", () => {
    // Arrange
    const node = createProgram([
      createNode("FunctionDeclaration", { id: nullNode }),
      createNode("ClassDeclaration", { id: nullNode }),
      createNode("TSDeclareFunction", { id: nullNode }),
      createNode("TSEnumDeclaration", { id: nullNode }),
      createNode("TSInterfaceDeclaration", { id: nullNode }),
      createNode("TSTypeAliasDeclaration", { id: nullNode }),
    ]);

    // Act
    const actual = collectDeclarationCandidates(node);

    // Assert
    expect(actual.size).toBe(0);
  });

  it("collects supported declarations by bound name", () => {
    // Arrange
    const declarator = createNode("VariableDeclarator", {
      id: createNode("Identifier", { name: "value" }),
    });
    const valueDeclaration = createNode("VariableDeclaration", {
      declarations: [declarator],
      kind: "const",
    });
    const interfaceDeclaration = createNode("TSInterfaceDeclaration", {
      id: createNode("Identifier", { name: "User" }),
    });
    const node = createProgram([
      valueDeclaration,
      interfaceDeclaration,
      createNode("ExpressionStatement"),
    ]);

    // Act
    const actual = collectDeclarationCandidates(node);

    // Assert
    expect(actual.get("value")).toHaveLength(1);
    expect(actual.get("User")).toHaveLength(1);
    expect(actual.get("value")?.[0]?.namespace).toBe("value");
    expect(actual.get("User")?.[0]?.namespace).toBe("type");
  });
});

describe("resolveLocalName", () => {
  it("returns an empty list without a program scope", () => {
    // Arrange
    const candidates = new Map();

    // Act
    const actual = resolveLocalName("value", candidates, undefined);

    // Assert
    expect(actual).toStrictEqual([]);
  });

  it("returns an empty list for a name missing from the scope", () => {
    // Arrange
    const candidates = new Map();
    const scope: ProgramScope = { set: new Map() };

    // Act
    const actual = resolveLocalName("value", candidates, scope);

    // Assert
    expect(actual).toStrictEqual([]);
  });

  it("returns an empty list when the variable has no definitions", () => {
    // Arrange
    const declaration = createNode("VariableDeclaration", {
      declarations: [],
      kind: "const",
    });
    const candidate = {
      boundNames: ["value"],
      namespace: "value" as const,
      node: declaration,
    };
    const candidates = new Map([["value", [candidate]]]);
    const scope: ProgramScope = { set: new Map([["value", {}]]) };

    // Act
    const actual = resolveLocalName("value", candidates, scope);

    // Assert
    expect(actual).toStrictEqual([]);
  });
});

describe("resolveExportSpecifier", () => {
  it("returns an empty list for a non-identifier local binding", () => {
    // Arrange
    const specifier: ExportSpecifierNode = {
      exported: createNode("Identifier", { name: "value" }),
      local: createNode("Literal", { value: "value" }),
      type: "ExportSpecifier",
    };

    // Act
    const actual = resolveExportSpecifier(specifier, new Map(), undefined);

    // Assert
    expect(actual).toStrictEqual([]);
  });
});
