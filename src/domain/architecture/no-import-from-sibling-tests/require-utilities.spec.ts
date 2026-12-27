import { describe, expect, it } from "vitest";

import { EXPLICIT_NULL } from "../../../explicit-null";
import { runRuleCase } from "./__tests__";
import { isUserDefinedRequire } from "./require-utilities";

const testFiles = {
  "arbitrary-workspace-group/api/tests/helper.ts":
    "export const helper = 1; export interface Helper {}",
};
const testPaths = {
  "@workspace-tests/*": ["arbitrary-workspace-group/api/tests/*"],
};

describe("no-import-from-sibling-tests require detection", () => {
  it("continues with default compiler options after tsconfig parsing fails", () => {
    // Arrange
    const options = {
      code: "export {};",
      filename: "src/feature.ts",
      tsconfigContent: EXPLICIT_NULL,
    };

    // Act
    const actual = runRuleCase(options);

    // Assert
    expect(actual).toStrictEqual([]);
  });

  it("uses explicitly supplied tsconfig contents for the typed project", () => {
    // Act
    const actual = runRuleCase({
      code: "export {};",
      filename: "src/feature.ts",
      tsconfigContent: JSON.stringify({ compilerOptions: { strict: true } }),
    });

    // Assert
    expect(actual).toStrictEqual([]);
  });

  it.each([
    { description: "null initializer", init: EXPLICIT_NULL },
    { description: "non-object initializer", init: 1 },
    { description: "non-call initializer", init: { type: "OtherExpression" } },
    {
      description: "null callee",
      init: { callee: EXPLICIT_NULL, type: "CallExpression" },
    },
    {
      description: "identifier without a string name",
      init: { callee: { name: 1, type: "Identifier" }, type: "CallExpression" },
    },
    {
      description: "computed member callee",
      init: {
        callee: {
          computed: true,
          property: { name: "createRequire" },
          type: "MemberExpression",
        },
        type: "CallExpression",
      },
    },
    {
      description: "member without a property",
      init: {
        callee: {
          computed: false,
          property: EXPLICIT_NULL,
          type: "MemberExpression",
        },
        type: "CallExpression",
      },
    },
    {
      description: "member property without a string name",
      init: {
        callee: {
          computed: false,
          property: { name: 1 },
          type: "MemberExpression",
        },
        type: "CallExpression",
      },
    },
  ])("treats $description as a user-defined require", ({ init }) => {
    // Arrange
    const context = {
      sourceCode: {
        getScope: () => ({
          set: new Map([
            ["require", { defs: [{ node: { init }, type: "Variable" }] }],
          ]),
        }),
      },
    } as never;

    // Act
    const actual = isUserDefinedRequire(context, {
      type: "CallExpression",
    } as never);

    // Assert
    expect(actual).toBe(true);
  });

  it("distinguishes a createRequire binding from an ordinary require binding", () => {
    // Arrange
    const context = {
      sourceCode: {
        getScope: () => ({
          set: new Map([
            [
              "require",
              {
                defs: [
                  {
                    node: {
                      init: {
                        callee: { name: "createRequire", type: "Identifier" },
                        type: "CallExpression",
                      },
                    },
                    type: "Variable",
                  },
                ],
              },
            ],
          ]),
        }),
      },
    } as never;

    // Act
    const actual = isUserDefinedRequire(context, {
      type: "CallExpression",
    } as never);

    // Assert
    expect(actual).toBe(false);
  });

  it("supports the untyped parser path when a config is still requested", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: "export {};",
      filename: "src/feature.ts",
      typed: false,
    });

    // Assert
    expect(actualMessageIds).toStrictEqual([]);
  });

  it.each([true, false])(
    "returns parser diagnostics without rule identifiers for typed=%s",
    (typed) => {
      // Act
      const actualMessageIds = runRuleCase({
        code: "const invalid: number = ;",
        filename: "src/feature.ts",
        typed,
      });

      // Assert
      expect(actualMessageIds).toContain("");
    },
  );

  it("keeps running when a typed project has invalid path aliases", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: "export {};",
      filename: "src/feature.ts",
      paths: { "@workspace/*": [42] } as never,
    });

    // Assert
    expect(actualMessageIds).toStrictEqual([]);
  });

  it("reports untyped require calls without parser services", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'require("../tests/helper");',
      filename: "src/feature.ts",
      files: { "tests/helper.ts": "export const helper = 1;" },
      tsconfig: false,
      typed: false,
    });

    // Assert
    expect(actualMessageIds).toContain("siblingTestsImport");
  });

  it("ignores require bindings initialized to non-call values", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'const require = createRequire;\nrequire("@workspace-tests/helper");',
      filename: "arbitrary-workspace-group/api/src/feature.ts",
      files: testFiles,
      paths: testPaths,
    });

    // Assert
    expect(actualMessageIds).not.toContain("siblingTestsImport");
  });

  it("ignores require bindings initialized to unrelated member calls", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'const require = loaders.create("@workspace-tests/helper");\nrequire("@workspace-tests/helper");',
      filename: "arbitrary-workspace-group/api/src/feature.ts",
      files: testFiles,
      paths: testPaths,
    });

    // Assert
    expect(actualMessageIds).not.toContain("siblingTestsImport");
  });

  it("ignores require bindings initialized through a computed member call", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'const require = loaders["createRequire"](".");\nrequire("@workspace-tests/helper");',
      filename: "arbitrary-workspace-group/api/src/feature.ts",
      files: testFiles,
      paths: testPaths,
    });

    // Assert
    expect(actualMessageIds).not.toContain("siblingTestsImport");
  });

  it("recognizes createRequire calls and non-computed factory properties", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: [
        "declare const loader: { createRequire(path: string): (name: string) => unknown };",
        'const require = loader.createRequire(".");',
        'require("@workspace-tests/helper");',
      ].join("\n"),
      filename: "arbitrary-workspace-group/api/src/feature.ts",
      files: testFiles,
      paths: testPaths,
    });

    // Assert
    expect(actualMessageIds).toContain("siblingTestsImport");
  });
});
