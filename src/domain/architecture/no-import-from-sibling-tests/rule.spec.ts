import { describe, expect, it } from "vitest";

import { runRuleCase } from "./__tests__/test-helpers";

const testFiles = {
  "arbitrary-workspace-group/api/tests/helper.ts":
    "export const helper = 1; export interface Helper {}",
};
const testPaths = {
  "@workspace-tests/*": ["arbitrary-workspace-group/api/tests/*"],
};

describe("no-import-from-sibling-tests rule", () => {
  it("reports imports from root-level sibling directories", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'import "../tests/helper";',
      filename: "src/feature.ts",
      files: { "tests/helper.ts": "export const helper = 1;" },
    });

    // Assert
    expect(actualMessageIds).toContain("siblingTestsImport");
  });

  it("matches a workspace under an arbitrary grouping directory", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'import "@workspace-tests/helper";',
      filename: "arbitrary-workspace-group/api/src/feature.ts",
      files: testFiles,
      paths: testPaths,
    });

    // Assert
    expect(actualMessageIds).toContain("siblingTestsImport");
  });

  it.each([
    'import { helper } from "@workspace-tests/helper";',
    'export { helper } from "@workspace-tests/helper";',
    'export * from "@workspace-tests/helper";',
    'void import("@workspace-tests/helper");',
    'void import("@workspace-tests/helper", { with: { type: "json" } });',
    "void import(`@workspace-tests/helper`);",
    'require("@workspace-tests/helper");',
    "require(`@workspace-tests/helper`);",
    'import helper = require("@workspace-tests/helper");',
    'type Helper = import("@workspace-tests/helper").Helper;',
  ])("checks resolved module sources: %s", (code) => {
    // Act
    const actualMessageIds = runRuleCase({
      code,
      filename: "arbitrary-workspace-group/api/src/feature.ts",
      files: testFiles,
      paths: testPaths,
    });

    // Assert
    expect(actualMessageIds).toContain("siblingTestsImport");
  });

  it("allows imports from a tests directory nested beneath src", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'import "../tests/helper";',
      filename: "src/path/feature.ts",
      files: { "src/tests/helper.ts": "export const helper = 1;" },
    });

    // Assert
    expect(actualMessageIds).not.toContain("siblingTestsImport");
  });

  it("allows imports from another workspace's tests directory", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'import "@other-tests/helper";',
      filename: "packages/workspace-a/src/feature.ts",
      files: {
        "extensions/workspace-b/tests/helper.ts": "export const helper = 1;",
      },
      paths: { "@other-tests/*": ["extensions/workspace-b/tests/*"] },
    });

    // Assert
    expect(actualMessageIds).not.toContain("siblingTestsImport");
  });

  it("allows imports from tests when the importer is outside src", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'import "../tests/helper";',
      filename: "scripts/run.ts",
      files: { "tests/helper.ts": "export const helper = 1;" },
    });

    // Assert
    expect(actualMessageIds).not.toContain("siblingTestsImport");
  });

  it("ignores unresolved aliases", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'import "@workspace-tests/missing";',
      filename: "arbitrary-workspace-group/api/src/feature.ts",
      paths: testPaths,
    });

    // Assert
    expect(actualMessageIds).not.toContain("siblingTestsImport");
  });

  it("resolves aliases from the nearest tsconfig without parser services", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'import "@workspace-tests/helper";',
      filename: "arbitrary-workspace-group/api/src/feature.ts",
      files: testFiles,
      paths: testPaths,
      typed: false,
    });

    // Assert
    expect(actualMessageIds).toContain("siblingTestsImport");
  });

  it("resolves relative directory imports from tsconfig without parser services", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'import "../tests";',
      filename: "src/feature.ts",
      files: { "tests/index.ts": "export const helper = 1;" },
      typed: false,
    });

    // Assert
    expect(actualMessageIds).toContain("siblingTestsImport");
  });

  it("ignores computed dynamic imports", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'void import(`@workspace-tests/${"helper"}`);',
      filename: "arbitrary-workspace-group/api/src/feature.ts",
      files: testFiles,
      paths: testPaths,
    });

    // Assert
    expect(actualMessageIds).not.toContain("siblingTestsImport");
  });

  it("allows resolved imports within src", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'export { local } from "./local";',
      filename: "src/feature.ts",
      files: { "src/local.ts": "export const local = 1;" },
    });

    // Assert
    expect(actualMessageIds).not.toContain("siblingTestsImport");
  });

  it("uses relative paths when no TypeScript project is available", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'import "../tests";',
      filename: "src/feature.ts",
      files: { "tests/index.ts": "export const helper = 1;" },
      tsconfig: false,
      typed: false,
    });

    // Assert
    expect(actualMessageIds).toContain("siblingTestsImport");
  });

  it("ignores unresolved relative imports", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'import "../tests/missing";',
      filename: "src/feature.ts",
      tsconfig: false,
      typed: false,
    });

    // Assert
    expect(actualMessageIds).not.toContain("siblingTestsImport");
  });

  it("ignores require calls bound to a user-defined function", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'function require(specifier: string): unknown { return specifier; }\nrequire("@workspace-tests/helper");',
      filename: "arbitrary-workspace-group/api/src/feature.ts",
      files: testFiles,
      paths: testPaths,
    });

    // Assert
    expect(actualMessageIds).not.toContain("siblingTestsImport");
  });

  it("reports require functions produced by createRequire", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'import { createRequire } from "node:module";\nconst require = createRequire(import.meta.url);\nrequire("@workspace-tests/helper");',
      filename: "arbitrary-workspace-group/api/src/feature.ts",
      files: testFiles,
      paths: testPaths,
    });

    // Assert
    expect(actualMessageIds).toContain("siblingTestsImport");
  });

  it("reports require functions produced by a member createRequire call", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'import module from "node:module";\nconst require = module.createRequire(import.meta.url);\nrequire("@workspace-tests/helper");',
      filename: "arbitrary-workspace-group/api/src/feature.ts",
      files: testFiles,
      paths: testPaths,
    });

    // Assert
    expect(actualMessageIds).toContain("siblingTestsImport");
  });

  it("ignores require functions produced by a computed member call", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'const require = module["createRequire"](import.meta.url);\nrequire("@workspace-tests/helper");',
      filename: "arbitrary-workspace-group/api/src/feature.ts",
      files: testFiles,
      paths: testPaths,
    });

    // Assert
    expect(actualMessageIds).not.toContain("siblingTestsImport");
  });

  it("ignores require bindings declared without an initializer", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'let require: unknown;\nrequire("@workspace-tests/helper");',
      filename: "arbitrary-workspace-group/api/src/feature.ts",
      files: testFiles,
      paths: testPaths,
    });

    // Assert
    expect(actualMessageIds).not.toContain("siblingTestsImport");
  });

  it("ignores import-equals declarations with non-external module references", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: "namespace NS { export const helper = 1; }\nimport alias = NS.helper;",
      filename: "arbitrary-workspace-group/api/src/feature.ts",
      files: testFiles,
      paths: testPaths,
    });

    // Assert
    expect(actualMessageIds).not.toContain("siblingTestsImport");
  });

  it("ignores call expressions without arguments or non-import callees", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'require();\nloader.require("@workspace-tests/helper");',
      filename: "arbitrary-workspace-group/api/src/feature.ts",
      files: testFiles,
      paths: testPaths,
    });

    // Assert
    expect(actualMessageIds).not.toContain("siblingTestsImport");
  });

  it.runIf(process.platform === "win32" || process.platform === "darwin")(
    "matches src and tests directory casing on case-insensitive file systems",
    () => {
      // Act
      const actualMessageIds = runRuleCase({
        code: 'import "../TESTS/helper";',
        filename: "SRC/feature.ts",
        files: { "TESTS/helper.ts": "export const helper = 1;" },
      });

      // Assert
      expect(actualMessageIds).toContain("siblingTestsImport");
    },
  );
});
