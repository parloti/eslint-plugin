import { writeFileSync } from "node:fs";
import path from "node:path";
import { vi } from "vitest";

import { createPackageSubpathImportMatcher } from "../package-subpath-import-utilities";
import {
  createPackageJson,
  withTemporaryFiles,
} from "./package-subpath-import-test-helpers";

/**
 * Matches the nearest workspace package alias in a monorepo fixture.
 * @returns App and root alias matches.
 * @example
 * ```typescript
 * const result = runMonorepoMatch();
 * void result;
 * ```
 */
export const runMonorepoMatch = (): RunMonorepoMatch =>
  withTemporaryFiles(
    {
      "package.json": createPackageJson({ "#root/*": "./src/*" }),
      "packages/app/package.json": createPackageJson({ "#app/*": "./src/*" }),
    },
    (temporaryRoot) => {
      const appMatch = createPackageSubpathImportMatcher(
        path.join(temporaryRoot, "packages/app/src/features/feature.ts"),
        temporaryRoot,
      );
      const rootMatch = createPackageSubpathImportMatcher(
        path.join(temporaryRoot, "src/features/root.ts"),
        temporaryRoot,
      );

      return { app: appMatch("../util"), root: rootMatch("../util") };
    },
  );

/**
 * Matches aliases before and after changing the temporary package manifest.
 * @returns Matches from the old and refreshed manifests.
 * @example
 * ```typescript
 * const result = runManifestRefresh();
 * void result;
 * ```
 */
export const runManifestRefresh = (): RunManifestRefresh =>
  withTemporaryFiles(
    {
      "consumer.ts": "export {};",
      "package.json": createPackageJson({ "#old/*": "./src/*" }),
      "src/feature.ts": "export {};",
    },
    (temporaryRoot) => {
      const packageJsonPath = path.join(temporaryRoot, "package.json");
      const filename = path.join(temporaryRoot, "consumer.ts");
      const firstMatch = createPackageSubpathImportMatcher(
        filename,
        temporaryRoot,
      )("./src/feature");
      writeFileSync(
        packageJsonPath,
        createPackageJson({ "#updated/*": "./src/*" }),
      );
      const secondMatch = createPackageSubpathImportMatcher(
        filename,
        temporaryRoot,
      )("./src/feature");

      return { firstMatch, secondMatch };
    },
  );

/**
 * Runs lazy lookups for non-relative and repeated relative specifiers.
 * @returns Lookup results in call order.
 * @example
 * ```typescript
 * const result = runLazyLookup();
 * void result;
 * ```
 */
export const runLazyLookup = (): (string | undefined)[] =>
  withTemporaryFiles(
    {
      "consumer.ts": "export {};",
      "package.json": createPackageJson({ "#shared/*": "./shared/*" }),
      "shared/feature.ts": "export {};",
    },
    (temporaryRoot) => {
      const matcher = createPackageSubpathImportMatcher(
        path.join(temporaryRoot, "consumer.ts"),
        temporaryRoot,
      );

      return [
        matcher("node:fs"),
        matcher("./shared/feature"),
        matcher("./shared/feature"),
      ];
    },
  );

/**
 * Matches relative specifiers across enough packages to evict cache entries.
 * @returns Alias match for each package fixture.
 * @example
 * ```typescript
 * const result = runCacheEviction();
 * void result;
 * ```
 */
export const runCacheEviction = (): (string | undefined)[] => {
  const files: Record<string, string> = {};

  for (let index = 0; index < 130; index += 1) {
    const directory = `packages/pkg${String(index)}`;
    files[`${directory}/package.json`] = createPackageJson({
      "#shared/*": "./shared/*",
    });
    files[`${directory}/shared/feature.ts`] = "export {};";
    files[`${directory}/src/consumer.ts`] = "export {};";
  }

  return withTemporaryFiles(files, (temporaryRoot) => {
    const matchers: ((specifier: string) => string | undefined)[] = [];
    for (let index = 0; index < 130; index += 1) {
      const filename = path.join(
        temporaryRoot,
        `packages/pkg${String(index)}/src/consumer.ts`,
      );
      matchers.push(createPackageSubpathImportMatcher(filename, temporaryRoot));
    }
    return matchers.map((match) => match("../shared/feature"));
  });
};

/**
 * Matches a relative filename against a shared alias fixture.
 * @returns Alias match for the relative fixture filename.
 * @example
 * ```typescript
 * const result = runRelativeFilenameMatch();
 * void result;
 * ```
 */
export const runRelativeFilenameMatch = (): string | undefined =>
  withTemporaryFiles(
    {
      "consumer.ts": "export {};",
      "package.json": createPackageJson({ "#shared/*": "./shared/*" }),
      "shared/feature.ts": "export {};",
    },
    (temporaryRoot) =>
      createPackageSubpathImportMatcher(
        "consumer.ts",
        temporaryRoot,
      )("./shared/feature"),
  );

/**
 * Checks lazy loading when the root manifest disappears before reading it.
 * @returns Alias match result.
 * @example
 * ```typescript
 * const result = await runMissingRootManifest();
 * void result;
 * ```
 */
export const runMissingRootManifest = async (): Promise<string | undefined> => {
  const rootPackageJson = `${path.parse(path.resolve("feature.ts")).root}package.json`;
  const filename = path.resolve("src", "feature.ts");
  vi.resetModules();
  vi.doMock("node:fs", async (importOriginal) => {
    const original = await importOriginal<typeof import("node:fs")>();
    return {
      ...original,
      existsSync: (candidate: string) => candidate === rootPackageJson,
    };
  });
  try {
    const { createPackageSubpathImportMatcher: createMatcher } =
      await import("../package-subpath-import-utilities");
    return createMatcher(filename)("./feature");
  } finally {
    vi.doUnmock("node:fs");
    vi.resetModules();
  }
};

// TODO: Review this autogenerated type name
interface RunManifestRefresh {
  firstMatch: string | undefined;
  secondMatch: string | undefined;
}

// TODO: Review this autogenerated type name
interface RunMonorepoMatch {
  app: string | undefined;
  root: string | undefined;
}
