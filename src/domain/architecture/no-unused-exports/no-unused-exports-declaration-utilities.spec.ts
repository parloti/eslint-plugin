import type { AST } from "eslint";

import { describe, expect, it } from "vitest";

import { parseProgram } from "../../../__tests__";
import { EXPLICIT_NULL } from "../../../explicit-null";
import { collectExportedElements } from "./no-unused-exports-declaration-utilities";

describe("no-unused-exports declaration utilities", () => {
  it("collects value and type declarations, aliases, and default exports", () => {
    // Arrange
    const program = parseProgram(
      "export const value = 1;\nexport type Alias = string;\nexport interface Shape { size: number; }\nconst local = value;\nexport { value as renamed, local as localAlias };\nexport default value;",
    );

    // Act
    const actual = collectExportedElements(program.body).map(
      ({ exportedName, exportKind }) => ({ exportedName, exportKind }),
    );

    // Assert
    expect(actual).toStrictEqual([
      { exportedName: "value", exportKind: "value" },
      { exportedName: "Alias", exportKind: "type" },
      { exportedName: "Shape", exportKind: "type" },
      { exportedName: "renamed", exportKind: "value" },
      { exportedName: "localAlias", exportKind: "value" },
      { exportedName: "default", exportKind: "value" },
    ]);
  });

  it("collects destructured declarations and named declaration forms", () => {
    // Arrange
    const program = parseProgram(
      "const source = { nested: { value: 1 }, list: [2] };\nexport const [first, ...rest] = source.list;\nexport const { nested: { value }, ...other } = source;\nexport function build() {}\nexport class Feature {}\nexport enum Kind { Value }",
    );

    // Act
    const actual = collectExportedElements(program.body).map(
      (element) => element.exportedName,
    );

    // Assert
    expect(actual).toStrictEqual([
      "first",
      "rest",
      "value",
      "other",
      "build",
      "Feature",
      "Kind",
    ]);
  });

  it("marks type-only specifiers and retains their declaration nodes", () => {
    // Arrange
    const program = parseProgram(
      "interface Shape { size: number; }\nconst value = 1;\nexport type { Shape };\nexport type { value as ValueShape };",
    );

    // Act
    const actual = collectExportedElements(program.body).map(
      ({ exportedName, exportKind, node }) => ({
        exportedName,
        exportKind,
        nodeType: node.type,
      }),
    );

    // Assert
    expect(actual).toStrictEqual([
      {
        exportedName: "Shape",
        exportKind: "type",
        nodeType: "TSInterfaceDeclaration",
      },
      {
        exportedName: "ValueShape",
        exportKind: "type",
        nodeType: "VariableDeclaration",
      },
    ]);
  });

  it("ignores re-exports and imported bindings", () => {
    // Arrange
    const program = parseProgram(
      "import { external } from './external';\nconst local = 1;\nexport { external as renamedExternal, local as renamedLocal };\nexport { external as passThrough } from './external';\nexport * from './external';",
    );

    // Act
    const actual = collectExportedElements(program.body).map(
      (element) => element.exportedName,
    );

    // Assert
    expect(actual).toStrictEqual(["renamedLocal"]);
  });

  it("ignores malformed declarations", () => {
    // Arrange
    const malformed = [
      {
        declaration: { id: { name: "broken" } },
        source: void 0,
        specifiers: [],
        type: "ExportNamedDeclaration",
      },
      { declarations: [void 0], type: "VariableDeclaration" },
      { type: "VariableDeclaration" },
    ] as unknown as AST.Program["body"];

    // Act

    const actual = collectExportedElements(malformed).map(
      ({ exportedName, exportKind }) => ({ exportedName, exportKind }),
    );

    // Assert
    expect(actual).toStrictEqual([
      { exportedName: "broken", exportKind: "value" },
    ]);
  });

  it("skips malformed named declarations, variable lists, and export specifiers", () => {
    // Arrange
    const malformed = [
      {
        declaration: { id: EXPLICIT_NULL, type: "TSInterfaceDeclaration" },
        source: void 0,
        specifiers: [],
        type: "ExportNamedDeclaration",
      },
      {
        declaration: { type: "VariableDeclaration" },
        source: void 0,
        specifiers: [],
        type: "ExportNamedDeclaration",
      },
      {
        declaration: EXPLICIT_NULL,
        exportKind: "value",
        source: void 0,
        specifiers: [
          {
            exported: { name: "bad" },
            exportKind: "value",
            local: EXPLICIT_NULL,
          },
          {
            exported: EXPLICIT_NULL,
            exportKind: "value",
            local: { name: "value" },
          },
        ],
        type: "ExportNamedDeclaration",
      },
    ] as unknown as AST.Program["body"];

    // Act
    const actual = collectExportedElements(malformed);

    // Assert
    expect(actual).toStrictEqual([]);
  });
});
