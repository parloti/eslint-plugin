import type {
  ParserServicesWithTypeInformation,
  TSESTree,
} from "@typescript-eslint/utils";
import type { Rule } from "eslint";

import { ESLintUtils } from "@typescript-eslint/utils";
import path from "node:path";
import ts from "typescript";

/** Describes a possible literal module source. */
interface ModuleSourceCandidate {
  /** Expressions in a template literal. */
  expressions?: unknown[];

  /** Template literal sections. */
  quasis?: { value?: { cooked?: unknown } }[];

  /** AST node type. */
  type?: unknown;

  /** Literal value for a module source. */
  value?: unknown;
}

/** Compiler options used when no TypeScript project config is available. */
const defaultCompilerOptions: ts.CompilerOptions = {
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
};

/** Parsed compiler options cached per discovered tsconfig file. */
const compilerOptionsCache = new Map<string, ts.CompilerOptions | undefined>();

/** Whether the platform filesystem treats paths case-insensitively. */
const caseInsensitiveFileSystem =
  process.platform === "win32" || process.platform === "darwin";

/**
 * Normalizes a path for directory comparisons on case-insensitive file systems.
 * @param value Absolute path to normalize.
 * @returns Lowercased path on case-insensitive platforms, unchanged otherwise.
 * @example
 * ```typescript
 * const normalized = normalizePathForComparison("/Repo/Tests");
 * ```
 */
const normalizePathForComparison = (value: string): string =>
  caseInsensitiveFileSystem ? value.toLowerCase() : value;

/**
 * Gets compiler options from parser services or the nearest TypeScript config.
 * @param filename Importing file path.
 * @param parserServices TypeScript parser services when available.
 * @returns Compiler options when available.
 * @example
 * ```typescript
 * const compilerOptions = getCompilerOptions(filename, parserServices);
 * ```
 */
export const getCompilerOptions = (
  filename: string,
  parserServices: ParserServicesWithTypeInformation | undefined,
): ts.CompilerOptions | undefined => {
  if (parserServices !== void 0) {
    return parserServices.program.getCompilerOptions();
  }

  const configFileName = ts.findConfigFile(
    path.dirname(filename),
    (candidate) => ts.sys.fileExists(candidate),
  );

  if (configFileName === void 0) {
    return void 0;
  }

  if (compilerOptionsCache.has(configFileName)) {
    return compilerOptionsCache.get(configFileName);
  }

  const compilerOptions = ts.getParsedCommandLineOfConfigFile(
    configFileName,
    {},
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (): void => void 0 },
  )?.options;

  compilerOptionsCache.set(configFileName, compilerOptions);

  return compilerOptions;
};

/**
 * Gets the module specifier from a literal or a static template literal.
 * @param sourceNode Candidate AST source node.
 * @returns Static module specifier, if present.
 * @example
 * ```typescript
 * const specifier = getModuleSpecifier({ type: "Literal", value: "./file" });
 * ```
 */
export const getModuleSpecifier = (sourceNode: unknown): string | undefined => {
  if (sourceNode === null || typeof sourceNode !== "object") {
    return void 0;
  }

  const candidate = sourceNode as ModuleSourceCandidate;

  if (typeof candidate.value === "string") {
    return candidate.value;
  }

  if (
    candidate.type !== "TemplateLiteral" ||
    candidate.expressions?.length !== 0
  ) {
    return void 0;
  }

  const cooked = candidate.quasis?.[0]?.value?.cooked;

  return typeof cooked === "string" ? cooked : void 0;
};

/**
 * Gets TypeScript parser services when type information is available.
 * @param context Rule execution context.
 * @returns Parser services when available.
 * @example
 * ```typescript
 * const parserServices = getParserServices(context);
 * ```
 */
export const getParserServices = (
  context: Rule.RuleContext,
): ParserServicesWithTypeInformation | undefined => {
  try {
    return ESLintUtils.getParserServices(context as never);
  } catch {
    return void 0;
  }
};

/**
 * Gets a module resolution mode for a source node when TypeScript can map it.
 * @param sourceNode Module source node.
 * @param parserServices TypeScript parser services when available.
 * @returns TypeScript resolution mode when known.
 * @example
 * ```typescript
 * const mode = getResolutionMode(sourceNode, parserServices);
 * ```
 */
const getResolutionMode = (
  sourceNode: unknown,
  parserServices: ParserServicesWithTypeInformation | undefined,
): ts.ResolutionMode => {
  if (sourceNode === null || parserServices === void 0) {
    return void 0;
  }

  const typeScriptNodes = parserServices.esTreeNodeToTSNodeMap;
  const estreeNode = sourceNode as TSESTree.Node;

  if (!typeScriptNodes.has(estreeNode)) {
    return void 0;
  }

  const typeScriptNode = typeScriptNodes.get(estreeNode);

  return ts.isStringLiteralLike(typeScriptNode)
    ? parserServices.program.getModeForUsageLocation(
        typeScriptNode.getSourceFile(),
        typeScriptNode,
      )
    : void 0;
};

/**
 * Finds sibling `tests` directories for all enclosing `src` directories.
 * @param filename Importing file path.
 * @returns Absolute sibling `tests` directory paths.
 * @example
 * ```typescript
 * const directories = getSiblingTestsDirectories("/repo/packages/api/src/index.ts");
 * ```
 */
export const getSiblingTestsDirectories = (filename: string): string[] => {
  const directories: string[] = [];
  let currentDirectory = path.dirname(path.resolve(filename));

  for (;;) {
    const normalizedBaseName = normalizePathForComparison(
      path.basename(currentDirectory),
    );

    if (normalizedBaseName === "src") {
      directories.push(path.join(path.dirname(currentDirectory), "tests"));
    }

    const parentDirectory = path.dirname(currentDirectory);

    if (parentDirectory === currentDirectory) {
      return directories;
    }

    currentDirectory = parentDirectory;
  }
};

/**
 * Checks whether a target path is inside a directory.
 * @param targetPath Resolved import target.
 * @param directory Candidate sibling `tests` directory.
 * @returns True when the target is inside the directory.
 * @example
 * ```typescript
 * const isTestTarget = isInsideDirectory("/repo/tests/helper.ts", "/repo/tests");
 * ```
 */
const isInsideDirectory = (targetPath: string, directory: string): boolean => {
  const relativePath = path.relative(
    normalizePathForComparison(directory),
    normalizePathForComparison(targetPath),
  );

  return (
    relativePath.length === 0 ||
    (!path.isAbsolute(relativePath) &&
      relativePath !== ".." &&
      !relativePath.startsWith(`..${path.sep}`))
  );
};

/**
 * Checks whether a resolved target is inside a sibling `tests` directory.
 * @param targetPath Resolved import target.
 * @param siblingTestsDirectories Candidate sibling `tests` directories.
 * @returns True when the target is inside one of the directories.
 * @example
 * ```typescript
 * const isTestTarget = isInsideSiblingTestsDirectory("/repo/tests/helper.ts", ["/repo/tests"]);
 * ```
 */
export const isInsideSiblingTestsDirectory = (
  targetPath: string,
  siblingTestsDirectories: string[],
): boolean =>
  siblingTestsDirectories.some((directory) =>
    isInsideDirectory(targetPath, directory),
  );

/**
 * Resolves an import source with TypeScript compiler options when available.
 * @param moduleSpecifier Module path from the source literal.
 * @param sourceNode Import source AST node.
 * @param filename Importing file path.
 * @param parserServices TypeScript parser services when available.
 * @param compilerOptions TypeScript compiler options when available.
 * @returns Resolved target path when it can be determined.
 * @example
 * ```typescript
 * const target = resolveModulePath("../tests/helper", source, filename, services, options);
 * ```
 */
export const resolveModulePath = (
  moduleSpecifier: string,
  sourceNode: unknown,
  filename: string,
  parserServices: ParserServicesWithTypeInformation | undefined,
  compilerOptions: ts.CompilerOptions | undefined,
): string | undefined => {
  const resolutionMode = getResolutionMode(sourceNode, parserServices);
  const resolvedModule = ts.resolveModuleName(
    moduleSpecifier,
    filename,
    compilerOptions ?? defaultCompilerOptions,
    ts.sys,
    void 0,
    void 0,
    resolutionMode,
  ).resolvedModule;

  return resolvedModule === void 0
    ? void 0
    : path.resolve(resolvedModule.resolvedFileName);
};
