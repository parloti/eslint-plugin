import { afterAll, describe, expect, it } from "vitest";

import { codeperfectPlugin } from "#root";

import { createTemporaryFixtureManager, runRuleCase } from "../support";

const noReexportsOutsideBarrelsRule =
  codeperfectPlugin.rules["no-reexports-outside-barrels"];

describe("no-reexports-outside-barrels e2e", () => {
  const { cleanupTemporaryDirectories, createFixtureSet } =
    createTemporaryFixtureManager();

  afterAll(cleanupTemporaryDirectories);

  const barrelFile = createFixtureSet({
    "index.ts": 'export * from "./feature";',
  });
  const exportFromFile = createFixtureSet({
    "feature.ts": 'export * from "./dependency";',
  });
  const importedExportFile = createFixtureSet({
    "feature.ts": [
      'import { feature } from "./dependency";',
      "export { feature };",
    ].join("\n"),
  });
  const importedTypeAliasFile = createFixtureSet({
    "feature.ts": [
      'import type { FeatureOptions as ImportedFeatureOptions } from "./dependency";',
      "export type FeatureOptions = ImportedFeatureOptions;",
    ].join("\n"),
  });
  const importedNamespaceTypeAliasFile = createFixtureSet({
    "feature.ts": [
      'import type * as Dependency from "./dependency";',
      "export type FeatureOptions = Dependency.FeatureOptions;",
    ].join("\n"),
  });
  const localExportFile = createFixtureSet({
    "feature.ts": "export const feature = 1;",
  });
  const customBarrelFile = createFixtureSet({
    "mod.ts": 'export * from "./feature";',
  });

  it.each([
    {
      code: 'export * from "./dependency";',
      errors: [{ messageId: "reexportNotAllowed" }],
      filename: exportFromFile.getFilePath("feature.ts"),
    },
    {
      code: [
        'import { feature } from "./dependency";',
        "export { feature };",
      ].join("\n"),
      errors: [{ messageId: "reexportedImport" }],
      filename: importedExportFile.getFilePath("feature.ts"),
    },
    {
      code: [
        'import type { FeatureOptions as ImportedFeatureOptions } from "./dependency";',
        "export type FeatureOptions = ImportedFeatureOptions;",
      ].join("\n"),
      errors: [{ messageId: "reexportedImport" }],
      filename: importedTypeAliasFile.getFilePath("feature.ts"),
    },
    {
      code: [
        'import type * as Dependency from "./dependency";',
        "export type FeatureOptions = Dependency.FeatureOptions;",
      ].join("\n"),
      errors: [{ messageId: "reexportedImport" }],
      filename: importedNamespaceTypeAliasFile.getFilePath("feature.ts"),
    },
  ])("rejects re-exports outside barrels %#", (testCase) => {
    // Arrange
    const ruleName = "no-reexports-outside-barrels";

    // Act
    const result = runRuleCase(
      ruleName,
      noReexportsOutsideBarrelsRule,
      testCase,
    );

    // Assert
    expect(result.messageIds).toStrictEqual(
      testCase.errors.map((error) => error.messageId),
    );
  });

  it.each([
    {
      code: 'export * from "./feature";',
      filename: barrelFile.getFilePath("index.ts"),
    },
    {
      code: 'export * from "./feature";',
      filename: customBarrelFile.getFilePath("mod.ts"),
      options: [{ allowedBarrelNames: ["mod"] }],
    },
    {
      code: "export const feature = 1;",
      filename: localExportFile.getFilePath("feature.ts"),
    },
    {
      code: [
        'import type { FeatureOptions } from "./dependency";',
        "export type FeatureOptionsCollection<T> = FeatureOptions<T>;",
      ].join("\n"),
      filename: importedTypeAliasFile.getFilePath("feature.ts"),
    },
    {
      code: [
        "type InternalOptions = string;",
        "export type PublicOptions = InternalOptions;",
      ].join("\n"),
      filename: localExportFile.getFilePath("feature.ts"),
    },
  ])("accepts local exports and barrels %#", (testCase) => {
    // Arrange
    const ruleName = "no-reexports-outside-barrels";

    // Act
    const result = runRuleCase(
      ruleName,
      noReexportsOutsideBarrelsRule,
      testCase,
    );

    // Assert
    expect(result.messageIds).toStrictEqual([]);
  });
});
