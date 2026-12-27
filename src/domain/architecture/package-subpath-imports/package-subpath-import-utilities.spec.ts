import { describe, expect, it } from "vitest";

import {
  createPackageJson,
  matchPackageImport,
  runCacheEviction,
  runLazyLookup,
  runManifestRefresh,
  runMissingRootManifest,
  runMonorepoMatch,
  runRelativeFilenameMatch,
} from "./__tests__";

const CONSUMER = "src/features/consumer.ts";

describe("package subpath import matcher", () => {
  it.each([
    [
      "exact alias",
      createPackageJson({ "#config": "./src/config.json" }),
      "../config.json",
      CONSUMER,
      "#config",
    ],
    [
      "wildcard with query suffix",
      createPackageJson({ "#assets/*": "./src/assets/*" }),
      "./assets/logo.svg?url",
      "src/feature.ts",
      "#assets/logo.svg?url",
    ],
    [
      "most specific alias",
      createPackageJson({ "#*": "./src/*", "#src/*": "./src/*" }),
      "../feature",
      CONSUMER,
      "#src/feature",
    ],
    [
      "normalized Windows separators",
      createPackageJson({ "#src/*": "./src\\*" }),
      "../feature",
      CONSUMER,
      "#src/feature",
    ],
    [
      "conditional alias with one target",
      createPackageJson({
        "#same": { default: "./src/config.js", node: "./src/config.js" },
      }),
      "./config.js",
      "src/feature.ts",
      "#same",
    ],
    [
      "array targets that converge and sort tied aliases",
      createPackageJson({
        "#array/*": ["./src/*", { default: "./src/*" }],
        "#first/*": "./src/*",
        "#invalid/*": false,
        "#other/*": "./src/*",
      }),
      "../feature",
      CONSUMER,
      "#array/feature",
    ],
    [
      "manifest with byte order mark",
      `\u{FEFF}${createPackageJson({ "#src/*": "./src/*" })}`,
      "../util",
      CONSUMER,
      "#src/util",
    ],
    [
      "same-directory import inside alias scope",
      createPackageJson({ "#*": "./*" }),
      "./sibling",
      "src/feature.ts",
      void 0,
    ],
    [
      "extension candidate matching alias suffix",
      createPackageJson({ "#typed/*": "./src/*.ts" }),
      "./src/feature",
      "consumer.ts",
      "#typed/feature",
    ],
    [
      "cached failed extension probes across aliases",
      createPackageJson({
        "#first/*": "./src/*.ts",
        "#second/*": "./src/*.ts",
      }),
      "../missing",
      CONSUMER,
      void 0,
    ],
    [
      "unresolved bare specifier",
      createPackageJson({ "#config": "./src/config.json" }),
      "external",
      "src/feature.ts",
      void 0,
    ],
  ])(
    "resolves %s",
    (_label, packageJson, sourceSpecifier, filename, expected) => {
      // Arrange
      const files = {
        "package.json": packageJson,
        "shared/feature.ts": "export {};",
        "src/feature.ts": "export {};",
        "src/sibling.ts": "export {};",
      };

      // Act
      const actual = matchPackageImport(files, filename, sourceSpecifier);

      // Assert
      expect(actual).toBe(expected);
    },
  );

  it.each([
    [
      "no root alias fallback when workspace package lacks imports",
      {
        "package.json": createPackageJson({ "#root/*": "./src/*" }),
        "packages/app/package.json": '{"name":"app"}',
      },
      "packages/app/src/feature.ts",
      "./util",
    ],
    [
      "paths outside the owning package",
      {
        "packages/app/package.json": createPackageJson({ "#app/*": "./src/*" }),
      },
      "packages/app/src/feature.ts",
      "../../../shared/util",
    ],
    [
      "null conditional branches",
      {
        "package.json":
          '{"imports":{"#blocked":{"default":null,"node":"./src/config.js"}}}',
      },
      "src/feature.ts",
      "./config.js",
    ],
    [
      "mixed conditional branches",
      {
        "package.json": createPackageJson({
          "#mixed": {
            default: "./src/config.js",
            node: "./src/config.node.js",
          },
        }),
      },
      "src/feature.ts",
      "./config.js",
    ],
    [
      "invalid manifest JSON",
      { "package.json": "{ invalid json" },
      "src/feature.ts",
      "./feature",
    ],
    [
      "non-object imports metadata",
      { "package.json": createPackageJson("invalid") },
      "src/feature.ts",
      "./feature",
    ],
    [
      "manifest without imports",
      { "package.json": createPackageJson(void 0) },
      "src/feature.ts",
      "./feature",
    ],
    ["missing manifest", {}, "src/feature.ts", "./feature"],
    [
      "manifest path that is a directory",
      { "package.json/marker.txt": "not a manifest" },
      "src/feature.ts",
      "./config",
    ],
  ])("returns undefined for %s", (_label, files, filename, specifier) => {
    // Act
    const actual = matchPackageImport(files, filename, specifier);

    // Assert
    expect(actual).toBeUndefined();
  });

  it.each([
    { imports: { "#external": "dependency" } },
    { imports: { "#escape": "./../outside.js" } },
    { imports: { "#empty": "./" } },
    { imports: { "#two**": "./src/**" } },
    { imports: { "#mismatch*": "./src/config.js" } },
    { imports: { "relative/*": "./src/*" } },
  ])("ignores unsupported import declarations: $imports", ({ imports }) => {
    // Act
    const actual = matchPackageImport(
      { "package.json": createPackageJson(imports) },
      "src/feature.ts",
      "./config.js",
    );

    // Assert
    expect(actual).toBeUndefined();
  });

  it("uses the nearest workspace package.json in a monorepo", () => {
    // Act
    const actual = runMonorepoMatch();

    // Assert
    expect(actual).toStrictEqual({ app: "#app/util", root: "#root/util" });
  });

  it("refreshes cached manifests after their contents change", () => {
    // Act
    const actual = runManifestRefresh();

    // Assert
    expect(actual).toStrictEqual({
      firstMatch: "#old/feature",
      secondMatch: "#updated/feature",
    });
  });

  it("loads package state lazily and ignores non-relative specifiers", () => {
    // Act
    const actual = runLazyLookup();

    // Assert
    expect(actual).toStrictEqual([
      void 0,
      "#shared/feature",
      "#shared/feature",
    ]);
  });

  it("evicts old manifest entries after the package cache reaches its limit", () => {
    // Act
    const actual = runCacheEviction();

    // Assert
    expect(actual).toStrictEqual(
      Array.from({ length: 130 }, () => "#shared/feature"),
    );
  });

  it("accepts a filename relative to its working directory", () => {
    // Act
    const actual = runRelativeFilenameMatch();

    // Assert
    expect(actual).toBe("#shared/feature");
  });

  it("handles a root manifest that disappears before it can be read", async () => {
    // Act
    const actual = await runMissingRootManifest();

    // Assert
    expect(actual).toBeUndefined();
  });
});
