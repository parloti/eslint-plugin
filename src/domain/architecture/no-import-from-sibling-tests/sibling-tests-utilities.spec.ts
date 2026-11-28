import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  getCompilerOptions,
  getModuleSpecifier,
  getSiblingTestsDirectories,
  isInsideSiblingTestsDirectory,
  resolveModulePath,
} from "./sibling-tests-utilities";

describe("getModuleSpecifier", () => {
  it.each([JSON.parse("null"), "specifier", 42, true])(
    "returns undefined for non-object source %s",
    (sourceNode) => {
      // Act
      const actual = getModuleSpecifier(sourceNode);

      // Assert
      expect(actual).toBeUndefined();
    },
  );

  it("returns the value of a string literal source", () => {
    // Act
    const actual = getModuleSpecifier({ type: "Literal", value: "./helper" });

    // Assert
    expect(actual).toBe("./helper");
  });

  it("returns undefined for a literal with a non-string value", () => {
    // Act
    const actual = getModuleSpecifier({ type: "Literal", value: 42 });

    // Assert
    expect(actual).toBeUndefined();
  });

  it("returns the cooked value of a static template literal", () => {
    // Act
    const actual = getModuleSpecifier({
      expressions: [],
      quasis: [{ value: { cooked: "./helper" } }],
      type: "TemplateLiteral",
    });

    // Assert
    expect(actual).toBe("./helper");
  });

  it("returns undefined for a template literal with expressions", () => {
    // Act
    const actual = getModuleSpecifier({
      expressions: [{}],
      quasis: [{ value: { cooked: "./helper" } }],
      type: "TemplateLiteral",
    });

    // Assert
    expect(actual).toBeUndefined();
  });

  it("returns undefined when the cooked template value is not a string", () => {
    // Act
    const actual = getModuleSpecifier({
      expressions: [],
      quasis: [{ value: { cooked: 42 } }],
      type: "TemplateLiteral",
    });

    // Assert
    expect(actual).toBeUndefined();
  });

  it("returns undefined when the template literal has no quasis", () => {
    // Act
    const actual = getModuleSpecifier({
      expressions: [],
      type: "TemplateLiteral",
    });

    // Assert
    expect(actual).toBeUndefined();
  });

  it("returns undefined for unsupported node types", () => {
    // Act
    const actual = getModuleSpecifier({ name: "helper", type: "Identifier" });

    // Assert
    expect(actual).toBeUndefined();
  });
});

describe("getSiblingTestsDirectories", () => {
  it("finds the tests directory for every enclosing src directory", () => {
    // Act
    const actual = getSiblingTestsDirectories(
      path.resolve("repo", "src", "outer", "src", "inner", "feature.ts"),
    );

    // Assert
    expect(actual).toEqual([
      path.resolve("repo", "src", "outer", "tests"),
      path.resolve("repo", "tests"),
    ]);
  });

  it("returns an empty list when no src directory encloses the file", () => {
    // Act
    const actual = getSiblingTestsDirectories(
      path.resolve("repo", "scripts", "run.ts"),
    );

    // Assert
    expect(actual).toEqual([]);
  });
});

describe("isInsideSiblingTestsDirectory", () => {
  const testsDirectory = path.resolve("repo", "tests");

  it("returns true for a target inside a tests directory", () => {
    // Act
    const actual = isInsideSiblingTestsDirectory(
      path.resolve("repo", "tests", "helper.ts"),
      [testsDirectory],
    );

    // Assert
    expect(actual).toBe(true);
  });

  it("returns true when the target is the tests directory itself", () => {
    // Act
    const actual = isInsideSiblingTestsDirectory(testsDirectory, [
      testsDirectory,
    ]);

    // Assert
    expect(actual).toBe(true);
  });

  it("returns false for a sibling directory sharing the tests prefix", () => {
    // Act
    const actual = isInsideSiblingTestsDirectory(
      path.resolve("repo", "tests-other", "helper.ts"),
      [testsDirectory],
    );

    // Assert
    expect(actual).toBe(false);
  });

  it("returns false for a target above the tests directory", () => {
    // Act
    const actual = isInsideSiblingTestsDirectory(path.resolve("repo"), [
      testsDirectory,
    ]);

    // Assert
    expect(actual).toBe(false);
  });

  it.runIf(process.platform === "win32")(
    "returns false for a target on a different filesystem root",
    () => {
      // Act
      const actual = isInsideSiblingTestsDirectory(
        path.win32.resolve("D:\\", "repo", "tests", "helper.ts"),
        [path.win32.resolve("C:\\", "repo", "tests")],
      );

      // Assert
      expect(actual).toBe(false);
    },
  );
});

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { force: true, recursive: true });
  }
});

const createTemporaryDirectory = (prefix: string): string => {
  const directory = mkdtempSync(path.join(tmpdir(), prefix));
  temporaryDirectories.push(directory);
  return directory;
};

const writeTsConfigFixture = (projectRoot: string): void => {
  mkdirSync(path.join(projectRoot, "src"), { recursive: true });
  writeFileSync(
    path.join(projectRoot, "tsconfig.json"),
    JSON.stringify({ compilerOptions: { strict: true } }),
  );
};

describe("getCompilerOptions", () => {
  it("returns undefined when no tsconfig file can be found", () => {
    // Arrange
    const projectRoot = createTemporaryDirectory("codeperfect-no-tsconfig-");

    // Act
    const actual = getCompilerOptions(
      path.join(projectRoot, "src", "feature.ts"),
      void 0,
    );

    // Assert
    expect(actual).toBeUndefined();
  });

  it("parses the nearest tsconfig and caches the result", () => {
    // Arrange
    const projectRoot = createTemporaryDirectory("codeperfect-tsconfig-");
    writeTsConfigFixture(projectRoot);
    const filename = path.join(projectRoot, "src", "feature.ts");

    // Act
    const actualResults = [
      getCompilerOptions(filename, void 0),
      getCompilerOptions(filename, void 0),
    ];

    // Assert
    expect(actualResults[0]?.strict).toBe(true);
    expect(actualResults[1]).toBe(actualResults[0]);
  });
});

describe("resolveModulePath", () => {
  it("returns undefined when the module cannot be resolved", () => {
    // Act
    const actual = resolveModulePath(
      "./missing",
      JSON.parse("null"),
      path.resolve("src", "feature.ts"),
      void 0,
      void 0,
    );

    // Assert
    expect(actual).toBeUndefined();
  });

  it("returns undefined when the source node is missing from the program map", () => {
    // Act
    const actual = resolveModulePath(
      "./missing",
      { type: "Literal", value: "./missing" },
      path.resolve("src", "feature.ts"),
      { esTreeNodeToTSNodeMap: new Map(), program: {} } as never,
      void 0,
    );

    // Assert
    expect(actual).toBeUndefined();
  });
});
