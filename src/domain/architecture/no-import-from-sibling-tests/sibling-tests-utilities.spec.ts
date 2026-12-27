import { rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  cleanupTemporaryDirectories,
  createDirectory,
  createTemporaryDirectory,
  INSIDE_TESTS_DIRECTORY_CASES,
  MODULE_SPECIFIER_UNDEFINED_CASES,
  MODULE_SPECIFIER_VALUE_CASES,
  writeTsConfigFixture,
} from "./__tests__";
import {
  getCompilerOptions,
  getModuleSpecifier,
  getParserServices,
  getSiblingTestsDirectories,
  isInsideSiblingTestsDirectory,
  resolveModulePath,
} from "./sibling-tests-utilities";

const platformDescriptor = Object.getOwnPropertyDescriptor(process, "platform");

const arrangePlatform = (value: string): void => {
  Object.defineProperty(process, "platform", { configurable: true, value });
};

afterEach(() => {
  vi.doUnmock("node:path");
  vi.resetModules();
  if (platformDescriptor !== void 0) {
    Object.defineProperty(process, "platform", platformDescriptor);
  }
  cleanupTemporaryDirectories();
});

describe("getModuleSpecifier", () => {
  it.each(MODULE_SPECIFIER_UNDEFINED_CASES)(
    "returns undefined for %s",
    (_label, sourceNode) => {
      // Act
      const actual = getModuleSpecifier(sourceNode);

      // Assert
      expect(actual).toBeUndefined();
    },
  );

  it.each(MODULE_SPECIFIER_VALUE_CASES)(
    "returns the value of a %s",
    (_label, sourceNode, expected) => {
      // Act
      const actual = getModuleSpecifier(sourceNode);

      // Assert
      expect(actual).toBe(expected);
    },
  );
});

describe("getSiblingTestsDirectories", () => {
  it("finds enclosing tests directories and returns an empty list without src", () => {
    // Act
    const actual = {
      nested: getSiblingTestsDirectories(
        path.resolve("repo", "src", "outer", "src", "inner", "feature.ts"),
      ),
      none: getSiblingTestsDirectories(
        path.resolve("repo", "scripts", "run.ts"),
      ),
    };

    // Assert
    expect(actual).toStrictEqual({
      nested: [
        path.resolve("repo", "src", "outer", "tests"),
        path.resolve("repo", "tests"),
      ],
      none: [],
    });
  });
});

describe("isInsideSiblingTestsDirectory", () => {
  it.each(INSIDE_TESTS_DIRECTORY_CASES)(
    "matches directory membership for %s",
    (_label, target, directories, expected) => {
      // Act
      const actual = isInsideSiblingTestsDirectory(target, [...directories]);

      // Assert
      expect(actual).toBe(expected);
    },
  );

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

describe("getCompilerOptions", () => {
  it("uses compiler options from parser services", () => {
    // Arrange
    const compilerOptions = { strict: true };
    const parserServices = {
      program: { getCompilerOptions: () => compilerOptions },
    };

    // Act
    const actual = getCompilerOptions(
      "/repo/src/feature.ts",
      parserServices as never,
    );

    // Assert
    expect(actual).toBe(compilerOptions);
  });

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

  it("handles a config removed after discovery", () => {
    // Arrange
    const projectRoot = createTemporaryDirectory(
      "codeperfect-invalid-tsconfig-",
    );
    const configFileName = path.join(projectRoot, "tsconfig.json");
    writeTsConfigFixture(projectRoot);
    const fileExists = ts.sys.fileExists;
    const fileExistsSpy = vi
      .spyOn(ts.sys, "fileExists")
      .mockImplementation((candidate) => {
        const exists = fileExists(candidate);
        if (
          exists &&
          candidate.replaceAll("\\", "/") ===
            configFileName.replaceAll("\\", "/")
        ) {
          rmSync(candidate);
        }
        return exists;
      });

    // Act
    const actual = getCompilerOptions(
      path.join(projectRoot, "src", "feature.ts"),
      void 0,
    );

    // Assert
    expect(actual).toBeUndefined();
    expect(fileExistsSpy).toHaveBeenCalled();
  });
});

describe("getParserServices", () => {
  it("returns undefined when type information is unavailable", () => {
    // Act
    const actual = getParserServices({} as never);

    // Assert
    expect(actual).toBeUndefined();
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

  it("resolves a module when the mapped TypeScript node is not a string literal", () => {
    // Arrange
    const projectRoot = createTemporaryDirectory(
      "codeperfect-resolution-mode-",
    );
    const sourceFileName = path.join(projectRoot, "src", "feature.ts");
    createDirectory(path.dirname(sourceFileName));
    writeFileSync(sourceFileName, "const dependency = 1; export {};\n");
    writeFileSync(path.join(projectRoot, "src", "helper.ts"), "export {};\n");
    const program = ts.createProgram([sourceFileName], {
      moduleResolution: ts.ModuleResolutionKind.Bundler,
    });
    const sourceFile = program.getSourceFile(sourceFileName);
    const identifier = sourceFile?.statements[0];
    if (identifier === void 0 || !ts.isVariableStatement(identifier)) {
      throw new Error("Missing identifier resolution fixture");
    }
    const sourceNode = { type: "Literal", value: "./helper" };
    const services = {
      esTreeNodeToTSNodeMap: new Map([[sourceNode, identifier]]),
      program,
    } as never;

    // Act
    const actual = resolveModulePath(
      "./helper",
      sourceNode,
      sourceFileName,
      services,
      program.getCompilerOptions(),
    );

    // Assert
    expect(actual).toBe(path.join(projectRoot, "src", "helper.ts"));
  });
});

it("loads the case-sensitive normalization path on non-Windows platforms", async () => {
  // Arrange
  arrangePlatform("linux");
  vi.resetModules();
  vi.doMock("node:path", async (importOriginal) => {
    const actual = await importOriginal<typeof import("node:path")>();
    const importedPath = actual as unknown as {
      default?: typeof import("node:path");
    };
    return {
      ...actual,
      default: {
        ...(importedPath.default ?? actual),
        relative: actual.posix.relative,
      },
    };
  });

  // Act
  const actual = await (async () => {
    const utilities = await import("./sibling-tests-utilities");
    return utilities.isInsideSiblingTestsDirectory("/repo/Tests/helper.ts", [
      "/repo/tests",
    ]);
  })();

  // Assert
  expect(actual).toBe(true);
});
