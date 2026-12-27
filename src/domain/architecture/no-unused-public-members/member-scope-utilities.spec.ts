import path from "node:path";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import { createScopeLinter, withTemporaryProject } from "../../../__tests__";
import { getOptions } from "../no-unused-exports";
import { getMemberAnalysisScope } from "./member-scope-utilities";

describe("no-unused-public-members package ownership", () => {
  it.each([true, false])(
    "normalizes paths and caches a same-folder host lookup when case sensitivity is %s",
    (useCaseSensitiveFileNames) => {
      // Arrange & Act
      const actual = withTemporaryProject(
        "member-scope-case-",
        {
          "src/feature.ts": "export class Feature { used(): void {} }",
          "src/index.ts": "export {};",
        },
        (root, program, resolvePath) => {
          const originalCaseSensitivity = ts.sys.useCaseSensitiveFileNames;
          try {
            ts.sys.useCaseSensitiveFileNames = useCaseSensitiveFileNames;
            const options = getOptions([]);
            const lookup = (
              filename: string,
            ): ReturnType<typeof getMemberAnalysisScope> =>
              getMemberAnalysisScope(program, options, root, filename);
            const scope = lookup(resolvePath("src/feature.ts"));
            const unlisted = path.resolve(root, "src/not-in-program.ts");
            const firstLookup = lookup(unlisted);
            const cachedLookup = lookup(unlisted);
            return {
              cachedLookup: cachedLookup === scope,
              firstLookup: firstLookup === scope,
              scopeRoot: scope.root,
            };
          } finally {
            ts.sys.useCaseSensitiveFileNames = originalCaseSensitivity;
          }
        },
      );

      // Assert
      expect(actual).toMatchObject({ cachedLookup: true, firstLookup: true });
      expect(actual.scopeRoot).toBeTypeOf("string");
    },
  );

  it("isolates completed operation results when production eligibility alternates", () => {
    // Arrange
    const source = "export interface Feature { field: number }";

    // Act
    const actual = withTemporaryProject(
      "member-operation-options-",
      {
        "src/feature.ts": source,
        "src/index.ts": "export {};",
        "src/serialize.spec.ts":
          "import type { Feature } from './feature'; declare const value: Feature; JSON.stringify(value);",
      },
      (root, program, resolvePath) => {
        const baseline = createScopeLinter(root, program);
        const withTests = createScopeLinter(root, program, {
          options: { testFilePatterns: ["never.ts"] },
        });
        const filename = resolvePath("src/feature.ts");
        const first = baseline.linter.verify(source, baseline.config, filename);
        const testsCount = withTests.linter.verify(
          source,
          withTests.config,
          filename,
        );
        const repeated = baseline.linter.verify(
          source,
          baseline.config,
          filename,
        );
        return [first, testsCount, repeated].map((messages) =>
          messages.map((message) => message.messageId),
        );
      },
    );

    // Assert
    expect(actual).toStrictEqual([
      ["unusedPublicMember"],
      [],
      ["unusedPublicMember"],
    ]);
  });

  it("reports sibling-only member use without changing export consumption", () => {
    // Arrange & Act
    const actual = withTemporaryProject(
      "member-sibling-consumer-",
      {
        "packages/a/src/feature.ts":
          "export class Feature { siblingOnly(): void {} }",
        "packages/a/src/index.ts": "export {};",
        "packages/b/src/consumer.ts": [
          'import { Feature } from "../../a/src/feature";',
          "new Feature().siblingOnly();",
        ].join("\n"),
        "packages/b/src/index.ts": "export {};",
      },
      (root, program, resolvePath) => {
        const { config, linter } = createScopeLinter(root, program);
        const filename = resolvePath("packages/a/src/feature.ts");
        const source = "export class Feature { siblingOnly(): void {} }";
        const memberOnly = linter.verify(source, config, filename);
        const both = linter.verify(
          source,
          [...config, { rules: { "codeperfect/no-unused-exports": "error" } }],
          filename,
        );
        const exportOnly = linter.verify(
          source,
          [
            ...config,
            {
              rules: {
                "codeperfect/no-unused-exports": "error",
                "codeperfect/no-unused-public-members": "off",
              },
            },
          ],
          filename,
        );
        return {
          both: both.map((message) => message.messageId),
          exportOnly,
          memberOnly: memberOnly.map((message) => message.messageId),
        };
      },
    );

    // Assert
    expect(actual).toStrictEqual({
      both: ["unusedPublicMember"],
      exportOnly: [],
      memberOnly: ["unusedPublicMember"],
    });
  });

  it("keeps local hosts, internal barrels, and same-package consumers in one scope", () => {
    // Arrange
    const source = [
      "class Local { used(): void {} unused(): void {} }",
      "new Local().used();",
      "export class Feature { used(): void {} unused(): void {} }",
    ].join("\n");

    // Act
    const actual = withTemporaryProject(
      "member-internal-barrels-",
      {
        "src/feature1/consumer.ts": [
          'import { Feature } from "../feature";',
          "new Feature().used();",
        ].join("\n"),
        "src/feature/index.ts": 'export { Feature } from "./service";',
        "src/feature/service.ts": source,
        "src/index.ts": "export {};",
      },
      (root, program, resolvePath) => {
        const { config, linter } = createScopeLinter(root, program);
        return linter
          .verify(source, config, resolvePath("src/feature/service.ts"))
          .map((message) => ({
            line: message.line,
            messageId: message.messageId,
          }));
      },
    );

    // Assert
    expect(actual).toStrictEqual([
      { line: 1, messageId: "unusedPublicMember" },
      { line: 3, messageId: "unusedPublicMember" },
    ]);
  });

  it("does not resolve sibling calls or heritage types while checking the owner's usage", () => {
    // Arrange & Act
    const actual = withTemporaryProject(
      "member-sibling-operations-",
      {
        "packages/a/src/feature.ts":
          "export interface Feature { siblingOnly: number }",
        "packages/a/src/index.ts": "export {};",
        "packages/b/src/consumer.ts": [
          'import type { Feature } from "../../a/src/feature";',
          "interface Sibling extends Feature { siblingOnly: number }",
          "declare const feature: Feature;",
          "JSON.stringify(feature);",
        ].join("\n"),
        "packages/b/src/index.ts": "export {};",
      },
      (root, program, resolvePath) => {
        const checker = program.getTypeChecker();
        const calls = vi.spyOn(checker, "getResolvedSignature");
        const types = vi.spyOn(checker, "getTypeAtLocation");
        const { config, linter } = createScopeLinter(root, program);
        const messages = linter.verify(
          "export interface Feature { siblingOnly: number }",
          config,
          resolvePath("packages/a/src/feature.ts"),
        );
        return {
          messages: messages.map((message) => message.messageId),
          siblingCalls: calls.mock.calls.filter(
            ([call]) =>
              path.resolve(call.getSourceFile().fileName) ===
              resolvePath("packages/b/src/consumer.ts"),
          ).length,
          siblingTypes: types.mock.calls.filter(
            ([node]) =>
              path.resolve(node.getSourceFile().fileName) ===
              resolvePath("packages/b/src/consumer.ts"),
          ).length,
        };
      },
    );

    // Assert
    expect(actual).toStrictEqual({
      messages: ["unusedPublicMember"],
      siblingCalls: 0,
      siblingTypes: 0,
    });
  });

  it("deduplicates entries and isolates alternating per-file API and test options", () => {
    // Arrange
    const source = "export class Feature { tested(): void {} }";

    // Act
    const actual = withTemporaryProject(
      "member-options-isolation-",
      {
        "src/api/index.ts": "export {};",
        "src/feature.spec.ts": [
          'import { Feature } from "./feature";',
          "new Feature().tested();",
        ].join("\n"),
        "src/feature.ts": source,
        "src/index.ts": "export {};",
        "src/public.ts": "export {};",
      },
      (root, program, resolvePath) => {
        const { config, linter } = createScopeLinter(root, program, {
          options: {
            publicApiFiles: ["src/index.ts", "./src/index.ts", "src/public.ts"],
          },
        });
        const filename = resolvePath("src/feature.ts");
        const first = linter.verify(source, config, filename);
        const testsCount = linter.verify(
          source,
          [
            ...config,
            {
              rules: {
                "codeperfect/no-unused-public-members": [
                  "error",
                  {
                    publicApiFiles: ["src/public.ts"],
                    testFilePatterns: ["never.ts"],
                  },
                ],
              },
            },
          ],
          filename,
        );
        const repeated = linter.verify(source, config, filename);
        return [first, testsCount, repeated].map((messages) =>
          messages.map((message) => message.messageId),
        );
      },
    );

    // Assert
    expect(actual).toStrictEqual([
      ["unusedPublicMember"],
      [],
      ["unusedPublicMember"],
    ]);
  });
});
