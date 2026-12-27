import { Linter } from "eslint";
import path from "node:path";
import { parser } from "typescript-eslint";
import { describe, expect, it } from "vitest";

import { runMemberFixtureLint } from "../../../__tests__";
import { captureMemberAnalysisError } from "./__tests__";
import {
  createNoUnusedPublicMembersListener,
  noUnusedPublicMembersRule,
} from "./rule";

describe("no-unused-public-members rule", () => {
  it("returns an empty listener when parser services are unavailable", () => {
    // Arrange
    const context = {
      filename: path.resolve("src", "feature.ts"),
      options: [],
      sourceCode: { parserServices: {} },
    } as never;

    // Act
    const actual = createNoUnusedPublicMembersListener()(context);

    // Assert
    expect(actual).toStrictEqual({});
  });

  it("returns when the linted file is absent from the TypeScript program", () => {
    // Arrange
    const projectRoot = path.resolve();
    const program = {
      getCurrentDirectory: () => projectRoot,
      getSourceFiles: () => [],
    };
    const context = {
      filename: path.join(projectRoot, "src", "feature.ts"),
      options: [],
      parserPath: "@typescript-eslint/parser",
      sourceCode: {
        parserServices: {
          esTreeNodeToTSNodeMap: new Map(),
          program,
          tsNodeToESTreeNodeMap: new Map(),
        },
      },
    } as never;

    // Act
    const actual = (() => {
      const listener = createNoUnusedPublicMembersListener()(context);
      return { listener, programResult: listener.Program?.({} as never) };
    })();

    // Assert
    expect(actual.listener.Program).toBeTypeOf("function");
    expect(actual.programResult).toBeUndefined();
  });

  it("rethrows unexpected errors from member analysis", async () => {
    // Arrange
    const analysisError = new Error("Unexpected member analysis failure");
    const projectRoot = path.resolve("temporary-member-program");
    const filename = path.join(projectRoot, "src", "feature.ts");

    // Act
    const actualError = await captureMemberAnalysisError(
      analysisError,
      projectRoot,
      filename,
    );

    // Assert
    expect(actualError).toBe(analysisError);
  });

  it("defines its metadata contract", () => {
    // Arrange
    const metadata = noUnusedPublicMembersRule.meta;

    // Act
    const actualResult = {
      description: metadata?.docs?.description,
      messages: Object.keys(metadata?.messages ?? {}),
      schemaIsArray: Array.isArray(metadata?.schema),
      type: metadata?.type,
    };

    // Assert
    expect(actualResult).toStrictEqual({
      description:
        "Disallow public members that are unused by production code unless their host is part of the public API.",
      messages: ["invalidPublicApiFiles", "unusedPublicMember"],
      schemaIsArray: true,
      type: "problem",
    });
  });

  it("does not report when TypeScript parser services are unavailable", () => {
    // Arrange
    const linter = new Linter({ configType: "flat" });
    const config = [
      {
        files: ["**/*.ts"],
        languageOptions: { ecmaVersion: 2022, parser, sourceType: "module" },
        plugins: {
          codeperfect: {
            rules: { "no-unused-public-members": noUnusedPublicMembersRule },
          },
        },
        rules: { "codeperfect/no-unused-public-members": "error" },
      },
    ] as Parameters<typeof linter.verify>[1];

    // Act
    const actualMessages = {
      outsideAnalysisScope: linter.verify(
        "export class Example { unused(): void {} }",
        config,
        "README.ts",
      ),
      parserServicesUnavailable: linter.verify(
        "export class Example { unused(): void {} }",
        config,
        "src/example.ts",
      ),
    };

    // Assert
    expect(actualMessages.parserServicesUnavailable).toStrictEqual([]);
    expect(actualMessages.outsideAnalysisScope).toStrictEqual([]);
  });

  it("reports invalid overlapping API scopes and accepts an empty member set", async () => {
    // Arrange
    const invalidScopeRun = {
      files: {
        "src/api/index.ts": "export {};",
        "src/api/nested/feature.ts":
          "export class Feature { unused(): void {} }",
      },
      ruleOptions: [
        { publicApiFiles: ["src/api/**/*.ts", "src/api/nested/**/*.ts"] },
      ],
      targetRelativePath: "src/api/nested/feature.ts",
    };
    const emptyMembersRun = {
      files: {
        "src/feature.ts": "export class Feature { private hidden(): void {} }",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessageIds = await Promise.all([
      runMemberFixtureLint(invalidScopeRun),
      runMemberFixtureLint(emptyMembersRun),
    ]);

    // Assert
    expect(actualMessageIds).toStrictEqual([["invalidPublicApiFiles"], []]);
  });

  it("checks direct public class members and ignores private, protected, and nested declarations", async () => {
    // Arrange
    const run = {
      files: {
        "src/consumer.ts":
          'import { Feature } from "./feature";\nconst feature = new Feature();\nfeature.usedElsewhere();\nvoid feature.value;',
        "src/feature.ts":
          "export class Feature {\n  unusedMethod(): void {}\n  unusedField = 1;\n  usedElsewhere(): void {}\n  private hiddenMethod(): void {}\n  protected hiddenField = 2;\n  #secret = 3;\n  get value(): number { return 1; }\n  set value(next: number) { void next; }\n  constructor() { this.usedLocally(); }\n  usedLocally(): void {}\n}",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual([
      "unusedPublicMember",
      "unusedPublicMember",
    ]);
  });

  it("checks direct interface and type-literal members used from production files", async () => {
    // Arrange
    const run = {
      files: {
        "src/consumer.ts":
          'import type { Contract, Shape } from "./feature";\ndeclare const contract: Contract;\ndeclare const shape: Shape;\ncontract.run();\nconst { selected: localSelected } = shape;\ntype Indexed = Shape["indexed"];\ndeclare const indexed: Indexed;\nfunction consume({ indexed: localIndexed }: Shape): void {\n  void localIndexed;\n}\nvoid localSelected;\nvoid indexed;',
        "src/feature.ts":
          "export interface Contract {\n  run(): void;\n  unusedRun(): void;\n}\nexport type Shape = {\n  selected: string;\n  indexed: number;\n  unused: boolean;\n};",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual([
      "unusedPublicMember",
      "unusedPublicMember",
    ]);
  });

  it("links member use through implemented and inherited contracts", async () => {
    // Arrange
    const run = {
      files: {
        "src/consumer.ts":
          'import { Feature } from "./feature";\nimport type { Runner } from "./contract";\nconst runner: Runner = new Feature();\nrunner.run();\nconst feature = new Feature();\nfeature.inherited();',
        "src/contract.ts": "export interface Runner {\n  run(): void;\n}",
        "src/feature.ts":
          'import type { Runner } from "./contract";\nclass Base { inherited(): void {} }\nexport class Feature extends Base implements Runner {\n  run(): void {}\n  unused(): void {}\n}',
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("exempts members reachable through conditional public API types", async () => {
    // Arrange
    const run = {
      files: {
        "src/handle.ts":
          "interface EventEmitter<R> { event: R }\ninterface ObjectHandle<T> { release(): void }\nexport interface EventEmitterHandle<R>\n  extends ObjectHandle<EventEmitter<R>> {\n  addListener(event: R): void;\n  removeListener(event: R): void;\n  unused(event: R): void;\n}\nexport type Handle<T> = T extends EventEmitter<infer R>\n  ? EventEmitterHandle<R>\n  : ObjectHandle<T>;",
        "src/index.ts": 'export type { Handle } from "./handle";',
      },
      targetRelativePath: "src/handle.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("links const object methods to their declared contract and counts same-file use", async () => {
    // Arrange
    const run = {
      files: {
        "src/contract.ts":
          "export interface ServiceContract {\n  run(): void;\n  unused(): void;\n}",
        "src/feature.ts":
          'import type { ServiceContract } from "./contract";\nexport const service: ServiceContract = {\n  run(): void {},\n  unused(): void {},\n};\nservice.run();',
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("exempts hosts reached through API barrels and honors custom API and test patterns", async () => {
    // Arrange
    const run = {
      files: {
        "src/api.ts": 'export { Feature } from "./barrel";',
        "src/barrel.ts": 'export { Feature } from "./feature";',
        "src/feature.ts": "export class Feature { downstreamOnly(): void {} }",
        "src/internal.ts":
          "export class InternalFeature { testOnly(): void {} }",
        "tests/feature.ts":
          'import { InternalFeature } from "../src/internal";\nnew InternalFeature().testOnly();',
      },
      ruleOptions: [
        {
          publicApiFiles: ["**/src/api.ts"],
          testFilePatterns: ["**/tests/**/*.ts"],
        },
      ],
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const [actualApiMessages, actualTestOnlyMessages] = await Promise.all([
      runMemberFixtureLint(run),
      runMemberFixtureLint({ ...run, targetRelativePath: "src/internal.ts" }),
    ]);

    // Assert
    expect(actualApiMessages).toStrictEqual([]);
    expect(actualTestOnlyMessages).toStrictEqual(["unusedPublicMember"]);
  });
});
