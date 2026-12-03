import { describe, expect, it } from "vitest";

import { withTemporaryProject } from "../no-unused-exports/__tests__/no-unused-exports-utilities-test-helpers";
import { createScopeLinter, runMemberFixtureLint } from "./__tests__";

describe("no-unused-public-members exported type shapes", () => {
  it("recognizes internal interfaces exposed through exported unions and intersections", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts": [
          "interface Buy { isBuy: true; buyOnly: number }",
          "interface Sell { isBuy: false; sellOnly: number }",
          "interface Base { amount: number }",
          "export type Payload = (Buy | Sell) & Base;",
          "export interface Unrelated { unused: boolean }",
        ].join("\n"),
        "src/index.ts": "export type { Payload } from './feature';",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("recognizes nested property types exposed by an exported type alias", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts": [
          "interface Detail { downstream: string }",
          "export type Payload = { detail: Detail };",
          "export const unrelated = { unused: true };",
        ].join("\n"),
        "src/index.ts": "export type { Payload } from './feature';",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("recognizes type members exposed through exported API method signatures", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts": [
          "interface View { createdAt: string; updatedAt: string }",
          "interface Input { accepted: boolean; unused: number }",
          "export class Api {",
          "  list(): readonly View[] { return []; }",
          "  submit(input: Input): void { void input.accepted; }",
          "}",
          "export const unrelated = { unused: true };",
        ].join("\n"),
        "src/index.ts": "export { Api } from './feature';",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("preserves exported class static values and terminates recursive type searches", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts": [
          "interface Detail { downstream: string }",
          "export class Api { static detail: Detail; }",
          "interface Recursive { next: Recursive; }",
          "export type Cycle = Recursive | undefined;",
          "export const unrelated = { unused: true };",
        ].join("\n"),
        "src/index.ts": "export { Api, type Cycle } from './feature';",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("recognizes members exposed by a later overloaded API signature", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts": [
          "interface Detail { downstream: string }",
          "export interface Api {",
          "  (value: string): string;",
          "  (value: number): Detail;",
          "}",
        ].join("\n"),
        "src/index.ts": "export type { Api } from './feature';",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual([]);
  });
});

describe("no-unused-public-members publicApiFiles ownership", () => {
  it.each([
    {
      entry: "src/feature/index.ts",
      options: ["src/index.ts", "src/feature/index.ts"],
    },
    { entry: "src/index.spec.ts", options: ["src/index.spec.ts"] },
    { entry: "src/index.d.ts", options: ["src/index.d.ts"] },
    { entry: "src/other.ts", options: ["src/missing.ts"] },
    { entry: "src/api/public.ts", options: ["src/api/public.ts"] },
    { entry: "src/feature/index.ts", options: ["src/feature/index.ts"] },
  ])(
    "reports invalid ownership with API entry $entry and patterns $options",
    ({ entry, options }) => {
      // Arrange & Act
      const actual = withTemporaryProject(
        "member-invalid-ownership-",
        {
          [entry]: "export {};",
          "src/feature.ts": "export class Feature { unused(): void {} }",
          "src/index.ts": "export {};",
        },
        (root, program, resolvePath) => {
          const { config, linter } = createScopeLinter(root, program, {
            options: { publicApiFiles: options },
          });
          return linter.verify(
            "export class Feature { unused(): void {} }",
            config,
            resolvePath("src/feature.ts"),
          );
        },
      );

      // Assert
      expect(actual).toHaveLength(1);
      expect(actual[0]?.messageId).toBe("invalidPublicApiFiles");
      expect(actual[0]?.message).toContain("Invalid publicApiFiles");
    },
  );

  it("reports invalid ownership when the linted file declares no members", () => {
    // Arrange & Act
    const actual = withTemporaryProject(
      "member-invalid-ownership-empty-",
      {
        "src/feature.ts": "export const value = 1;",
        "src/index.ts": "export {};",
      },
      (root, program, resolvePath) => {
        const { config, linter } = createScopeLinter(root, program, {
          options: { publicApiFiles: ["src/missing.ts"] },
        });
        return linter.verify(
          "export const value = 1;",
          config,
          resolvePath("src/feature.ts"),
        );
      },
    );

    // Assert
    expect(actual.map((message) => message.messageId)).toStrictEqual([
      "invalidPublicApiFiles",
    ]);
  });
});
