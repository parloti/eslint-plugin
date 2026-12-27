import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const testsDirectory = path.resolve("repo", "tests");
const temporaryDirectories: string[] = [];

/** Cases for module specifiers that yield undefined. */
export const MODULE_SPECIFIER_UNDEFINED_CASES: readonly [string, unknown][] = [
  ["null source", JSON.parse("null")],
  ["string source", "specifier"],
  ["number source", 42],
  ["boolean source", true],
  ["literal with non-string value", { type: "Literal", value: 42 }],
  [
    "template literal with expressions",
    {
      expressions: [{}],
      quasis: [{ value: { cooked: "./helper" } }],
      type: "TemplateLiteral",
    },
  ],
  [
    "template literal with non-string cooked value",
    {
      expressions: [],
      quasis: [{ value: { cooked: 42 } }],
      type: "TemplateLiteral",
    },
  ],
  [
    "template literal without quasis",
    { expressions: [], type: "TemplateLiteral" },
  ],
  ["unsupported node type", { name: "helper", type: "Identifier" }],
];

/** Cases for module specifiers that yield a string. */
export const MODULE_SPECIFIER_VALUE_CASES: readonly [
  string,
  unknown,
  string,
][] = [
  ["string literal", { type: "Literal", value: "./helper" }, "./helper"],
  [
    "static template literal",
    {
      expressions: [],
      quasis: [{ value: { cooked: "./helper" } }],
      type: "TemplateLiteral",
    },
    "./helper",
  ],
];

/** Cases for sibling tests directory membership checks. */
export const INSIDE_TESTS_DIRECTORY_CASES: readonly [
  string,
  string,
  readonly string[],
  boolean,
][] = [
  [
    "a target inside a tests directory",
    path.resolve("repo", "tests", "helper.ts"),
    [testsDirectory],
    true,
  ],
  ["the tests directory itself", testsDirectory, [testsDirectory], true],
  [
    "a sibling directory sharing the tests prefix",
    path.resolve("repo", "tests-other", "helper.ts"),
    [testsDirectory],
    false,
  ],
  [
    "a target above the tests directory",
    path.resolve("repo"),
    [testsDirectory],
    false,
  ],
];

/**
 * Creates a directory and its parents.
 * @param directory Directory path to create.
 * @example
 * ```typescript
 * createDirectory(path.join(root, "src"));
 * ```
 */
export const createDirectory = (directory: string): void => {
  mkdirSync(directory, { recursive: true });
};

/**
 * Creates a temporary directory tracked for cleanup.
 * @param prefix Name prefix used for the created directory.
 * @returns Created temporary directory path.
 * @example
 * ```typescript
 * const directory = createTemporaryDirectory("fixture-");
 * void directory;
 * ```
 */
export const createTemporaryDirectory = (prefix: string): string => {
  const directory = mkdtempSync(path.join(tmpdir(), prefix));
  temporaryDirectories.push(directory);
  return directory;
};

/**
 * Writes a tsconfig fixture and creates its source directory.
 * @param projectRoot Temporary project root.
 * @example
 * ```typescript
 * writeTsConfigFixture(projectRoot);
 * ```
 */
export const writeTsConfigFixture = (projectRoot: string): void => {
  createDirectory(path.join(projectRoot, "src"));
  writeFileSync(
    path.join(projectRoot, "tsconfig.json"),
    JSON.stringify({ compilerOptions: { strict: true } }),
  );
};

/**
 * Removes all temporary directories created by the fixture helpers.
 * @example
 * ```typescript
 * cleanupTemporaryDirectories();
 * ```
 */
export const cleanupTemporaryDirectories = (): void => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { force: true, recursive: true });
  }
};
