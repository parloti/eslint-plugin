import type { Rule } from "eslint";

import { ESLint } from "eslint";
import { afterAll, describe, expect, it, vi } from "vitest";

import {
  createFixtureLintRunner,
  createTemporaryFixtureManager,
} from "./index";

describe("no-unused-public-members fixture runner", () => {
  const fixtureManager = createTemporaryFixtureManager();
  const runFixtureLint = createFixtureLintRunner(fixtureManager);

  afterAll(() => {
    fixtureManager.cleanupTemporaryDirectories();
  });

  it("lints a fixture with the default rule configuration", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts": [
          "export class Feature {",
          "  unusedMethod(): void {}",
          "}",
        ].join("\n"),
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual(["unusedPublicMember"]);
  });

  it("honors explicit rule options", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts": [
          "export class Feature {",
          "  unusedMethod(): void {}",
          "}",
        ].join("\n"),
      },
      ruleOptions: [
        {
          publicApiFiles: ["**/src/feature.ts"],
          testFilePatterns: ["**/*.spec.ts"],
        },
      ],
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual([]);
  });

  it("uses a custom rule module override", async () => {
    // Arrange
    const ruleModule: Rule.RuleModule = {
      create: () => ({}),
      meta: { schema: [] },
    };
    const run = {
      files: { "src/feature.ts": "export const value = 1;\n" },
      ruleModule,
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual([]);
  });

  it("returns an empty message id for non-rule messages", async () => {
    // Arrange
    const run = {
      files: { "src/broken.ts": "export const = ;\n" },
      targetRelativePath: "src/broken.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual([""]);
  });

  it("returns no message ids when ESLint reports no result entries", async () => {
    // Arrange
    vi.spyOn(ESLint.prototype, "lintFiles").mockResolvedValue([]);
    const run = {
      files: { "src/feature.ts": "export const value = 1;\n" },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual([]);
  });
});
