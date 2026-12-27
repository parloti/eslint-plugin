import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  createPackageJson,
  matchPackageImport,
  withTemporaryFiles,
} from "./__tests__";
import { findCandidatePackagePath } from "./package-subpath-import-path-utilities";
import { createPackageSubpathImportMatcher } from "./package-subpath-import-utilities";

describe("package import path utilities", () => {
  it("finds a matching extension file using the filesystem probe", () => {
    // Arrange
    const files = { "src/module.ts": "export {};" };

    // Act
    const actual = withTemporaryFiles(files, (temporaryRoot) =>
      findCandidatePackagePath(
        path.join(temporaryRoot, "src/module"),
        "src/module",
        (candidate) => candidate === "src/module.ts",
      ),
    );

    // Assert
    expect(actual).toBe("src/module.ts");
  });

  it("finds an index file when no direct candidate matches", () => {
    // Arrange
    const files = { "src/module/index.ts": "export {};" };

    // Act
    const actual = withTemporaryFiles(files, (temporaryRoot) =>
      findCandidatePackagePath(
        path.join(temporaryRoot, "src/module"),
        "src/module",
        (candidate) => candidate === "src/module/index.ts",
      ),
    );

    // Assert
    expect(actual).toBe("src/module/index.ts");
  });

  it("returns undefined when no relevant candidate exists on disk", () => {
    // Act
    const actual = withTemporaryFiles({}, (temporaryRoot) =>
      findCandidatePackagePath(
        path.join(temporaryRoot, "src/missing"),
        "src/missing",
        () => true,
      ),
    );

    // Assert
    expect(actual).toBeUndefined();
  });

  it("matches pattern targets with suffixes", () => {
    // Arrange
    const files = {
      "package.json": createPackageJson({ "#ts/*": "./src/*.ts" }),
    };

    // Act
    const actual = matchPackageImport(
      files,
      "src/features/consumer.ts",
      "../feature.ts",
    );

    // Assert
    expect(actual).toBe("#ts/feature");
  });

  it("ignores non-relative and already-aliased specifiers", () => {
    // Arrange
    const files = {
      "package.json": createPackageJson({ "#src/*": "./src/*" }),
    };

    // Act
    const actual = withTemporaryFiles(files, (root) => {
      const matchAlias = createPackageSubpathImportMatcher(
        path.join(root, "src/feature.ts"),
        root,
      );
      return ["node:fs", "package", "#src/other"].map((specifier) =>
        matchAlias(specifier),
      );
    });

    // Assert
    expect(actual).toStrictEqual([void 0, void 0, void 0]);
  });
});
