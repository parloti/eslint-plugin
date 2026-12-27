import { describe, expect, it } from "vitest";

import { createPackageJson } from "./__tests__";
import { parsePackageSubpathImportAliases } from "./package-subpath-import-alias-utilities";

describe("package subpath import alias parsing", () => {
  it("orders aliases with matching prefixes by their suffix", () => {
    // Arrange
    const packageJson = createPackageJson({
      "#typed/*a": "./src/*",
      "#typed/*z": "./src/*",
    });

    // Act
    const actual = parsePackageSubpathImportAliases(packageJson);

    // Assert
    expect(actual.map((alias) => alias.aliasSuffix)).toStrictEqual(["a", "z"]);
  });

  it("returns no aliases for a JSON value that is not an object", () => {
    // Act
    const actual = parsePackageSubpathImportAliases("[]");

    // Assert
    expect(actual).toStrictEqual([]);
  });
});
