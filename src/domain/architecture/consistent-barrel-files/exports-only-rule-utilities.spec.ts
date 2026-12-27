import type { AST } from "eslint";

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { cwd } from "node:process";
import ts from "typescript";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getCompilerOptionsWithUnrecoverableDiagnostic,
  runTypedBarrel,
} from "./__tests__";
import {
  getCompilerOptions,
  getTypeScriptParserServices,
  hasLocalExportTarget,
} from "./exports-only-rule-utilities";

const filename = path.join(cwd(), "tmp", "barrel", "index.ts");
const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { force: true, recursive: true });
  }
});

const createExport = (source: unknown): AST.Program["body"][number] =>
  ({
    attributes: [],
    exportKind: "value",
    source,
    specifiers: [],
    type: "ExportNamedDeclaration",
  }) as unknown as AST.Program["body"][number];

const checkTarget = (statement: unknown, options: Options = {}): boolean =>
  hasLocalExportTarget(
    statement as never,
    options.filename ?? filename,
    options.parserServices as never,
    options.compilerOptions,
  );

describe("exports-only rule utilities", () => {
  it("returns no TypeScript services when the rule context has no parser maps", () => {
    // Act
    const actual = getTypeScriptParserServices({} as never);

    // Assert
    expect(actual).toBeUndefined();
  });

  it("returns no compiler options when no TypeScript config is available", () => {
    // Arrange
    const fileWithoutConfig = path.join(tmpdir(), "barrel", "index.ts");

    // Act
    const actualOptions = getCompilerOptions(fileWithoutConfig, void 0);

    // Assert
    expect(actualOptions).toBeUndefined();
  });

  describe("invalid nearby TypeScript configs", () => {
    let projectRoot: string;

    beforeEach(() => {
      projectRoot = mkdtempSync(
        path.join(tmpdir(), "codeperfect-invalid-barrel-tsconfig-"),
      );
      temporaryDirectories.push(projectRoot);
    });

    it("handles diagnostics", () => {
      // Arrange
      writeFileSync(path.join(projectRoot, "tsconfig.json"), "{");

      // Act
      const actualOptions = getCompilerOptions(
        path.join(projectRoot, "src", "index.ts"),
        void 0,
      );

      // Assert
      expect(actualOptions?.["configFilePath"]).toBe(
        path.join(projectRoot, "tsconfig.json").replaceAll("\\", "/"),
      );
    });

    it("handles a config removed after discovery", () => {
      // Arrange
      const configFileName = path.join(projectRoot, "tsconfig.json");
      writeFileSync(configFileName, JSON.stringify({ compilerOptions: {} }));
      const fileExists = ts.sys.fileExists;
      const fileExistsSpy = vi
        .spyOn(ts.sys, "fileExists")
        .mockImplementation((candidate) => {
          const exists = fileExists(candidate);
          if (
            exists &&
            candidate.replaceAll("\\", "/") ===
              configFileName.replaceAll("\\", "/")
          ) {
            rmSync(candidate);
          }
          return exists;
        });

      // Act
      const actualOptions = getCompilerOptions(
        path.join(projectRoot, "src", "index.ts"),
        void 0,
      );

      // Assert
      expect(actualOptions).toBeUndefined();
      expect(fileExistsSpy).toHaveBeenCalled();
    });

    it("ignores an unrecoverable config diagnostic", async () => {
      // Arrange
      const configFileName = path.join(projectRoot, "tsconfig.json");
      writeFileSync(configFileName, JSON.stringify({ compilerOptions: {} }));

      // Act
      const actualOptions =
        await getCompilerOptionsWithUnrecoverableDiagnostic(projectRoot);

      // Assert
      expect(actualOptions).toBeUndefined();
    });
  });

  it.each([
    [
      "allows statements that are not export declarations",
      {
        source: { type: "Literal", value: "./feature" },
        type: "ImportDeclaration",
      } as never,
    ],
    [
      "allows export declarations without a module source",
      createExport(void 0),
    ],
  ])("%s", (_label, statement) => {
    // Act
    const actualResult = checkTarget(statement);

    // Assert
    expect(actualResult).toBe(true);
  });

  it.each([
    ["a non-object source", 42],
    ["a non-string module specifier", { type: "Literal", value: 42 }],
    ["an empty module specifier", { type: "Literal", value: "" }],
  ])("rejects %s", (_label, source) => {
    // Arrange
    const statement = createExport(source);

    // Act
    const actualResult = checkTarget(statement);

    // Assert
    expect(actualResult).toBe(false);
  });

  it.each([
    ["a sibling target", "../outside", false],
    ["a descendant target", "./feature", true],
  ])(
    "resolves %s from the barrel folder without compiler options",
    (_label, moduleSpecifier, expected) => {
      // Arrange
      const statement = createExport({
        raw: `'${moduleSpecifier}'`,
        type: "Literal",
        value: moduleSpecifier,
      });

      // Act
      const actualResult = checkTarget(statement);

      // Assert
      expect(actualResult).toBe(expected);
    },
  );

  it("uses mapped TypeScript string-literal nodes only for export resolution", () => {
    // Arrange
    const source = { raw: "'./feature'", type: "Literal", value: "./feature" };
    const sourceFile = ts.createSourceFile(
      filename,
      "export * from './feature';\nconst value = 1;",
      ts.ScriptTarget.Latest,
    );
    const exportDeclaration = sourceFile.statements[0] as ts.ExportDeclaration;
    const getModeForUsageLocation = vi.fn((): undefined => undefined);
    const createServices = (map: Map<unknown, unknown>): never =>
      ({
        esTreeNodeToTSNodeMap: map,
        program: { getModeForUsageLocation },
      }) as never;
    const mappedServices = createServices(
      new Map([[source, exportDeclaration.moduleSpecifier]]),
    );
    const nonLiteralServices = createServices(
      new Map([[source, sourceFile.statements[1]]]),
    );
    const unmappedServices = createServices(new Map());

    // Act
    const actual = {
      mapped: checkTarget(createExport(source), {
        compilerOptions: {},
        parserServices: mappedServices,
      }),
      nonLiteral: checkTarget(createExport(source), {
        compilerOptions: {},
        parserServices: nonLiteralServices,
      }),
      unmapped: checkTarget(createExport(source), {
        compilerOptions: {},
        parserServices: unmappedServices,
      }),
    };

    // Assert
    expect(actual).toStrictEqual({
      mapped: true,
      nonLiteral: true,
      unmapped: true,
    });
    expect(getModeForUsageLocation).toHaveBeenCalledOnce();
  });

  it("uses compiler options without parser services and accepts resolved local files", () => {
    // Arrange
    const source = {
      raw: "'./consistent-barrel-files'",
      type: "Literal",
      value: "./consistent-barrel-files",
    };
    const sourceFilename = path.resolve(
      "src",
      "domain",
      "architecture",
      "index.ts",
    );
    const compilerOptions: ts.CompilerOptions = {
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
    };

    // Act
    const actualResult = checkTarget(createExport(source), {
      compilerOptions,
      filename: sourceFilename,
    });

    // Assert
    expect(actualResult).toBe(true);
  });

  it("rejects unresolved bare export sources when no compiler options are available", () => {
    // Arrange
    const statement = createExport({ type: "Literal", value: "external" });

    // Act
    const actualResult = checkTarget(statement);

    // Assert
    expect(actualResult).toBe(false);
  });
});

describe("exports-only rule test helpers", () => {
  it("handles parser diagnostics without message identifiers", () => {
    // Arrange
    const invalidSource = "export const = ;";

    // Act
    const actualReports = runTypedBarrel(invalidSource);

    // Assert
    expect(actualReports).toStrictEqual([""]);
  });
});

// TODO: Review this autogenerated type name
interface Options {
  compilerOptions?: ts.CompilerOptions;
  filename?: string;
  parserServices?: unknown;
}
