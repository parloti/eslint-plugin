import type { AST } from "eslint";

import type { NoReexportsOutsideBarrelsOptions } from "./types";

import {
  isBarrelFile as isBarrelModuleFile,
  isLintableModuleFile,
  normalizeAllowedBarrelNames,
} from "./barrel-file-utilities";

/** Type definition for rule data. */
interface NoReexportsOutsideBarrelsState {
  /** AllowedBarrelNames field value. */
  allowedBarrelNames: string[];

  /** AllowedBarrelNamesSet field value. */
  allowedBarrelNamesSet: Set<string>;
}

/**
 * Builds the rule options state from raw options.
 * @param options Raw rule options.
 * @returns Normalized rule options.
 * @example
 * ```typescript
 * const state = getOptions([{}]);
 * ```
 */
export const getOptions = (
  options: readonly unknown[],
): NoReexportsOutsideBarrelsState => {
  const rawOptions = options[0] as NoReexportsOutsideBarrelsOptions | undefined;
  const allowedBarrelNames = normalizeAllowedBarrelNames(
    rawOptions?.allowedBarrelNames,
  );

  return {
    allowedBarrelNames,
    allowedBarrelNamesSet: new Set(allowedBarrelNames),
  };
};

/**
 * Determines whether a file should be linted by this rule.
 * @param filename Absolute filename.
 * @param options Normalized rule options.
 * @returns True when the file should be checked.
 * @example
 * ```typescript
 * const ok = shouldLintFile("/repo/src/index.ts", state);
 * ```
 */
export const shouldLintFile = (
  filename: string,
  options: NoReexportsOutsideBarrelsState,
): boolean => {
  return (
    isLintableModuleFile(filename) && options.allowedBarrelNames.length > 0
  );
};

/**
 * Determines whether a file is a barrel file under the rule options.
 * @param filename Absolute filename.
 * @param options Normalized rule options.
 * @returns True when the file is a barrel file.
 * @example
 * ```typescript
 * const ok = isBarrelFile("/repo/src/index.ts", state);
 * ```
 */
export const isBarrelFile = (
  filename: string,
  options: NoReexportsOutsideBarrelsState,
): boolean => {
  return isBarrelModuleFile(filename, options.allowedBarrelNamesSet);
};

/**
 * Collects imported identifiers from the program body.
 * @param body Program body statements.
 * @returns Set of local imported identifiers.
 * @example
 * ```typescript
 * const names = collectImportedNames(program.body);
 * ```
 */
export const collectImportedNames = (
  body: AST.Program["body"],
): Set<string> => {
  const importedNames = new Set<string>();

  for (const statement of body) {
    if (statement.type === "ImportDeclaration") {
      for (const specifier of statement.specifiers) {
        importedNames.add(specifier.local.name);
      }
    }
  }

  return importedNames;
};

/**
 * Checks whether an export specifier references an imported identifier.
 * @param statement Export named declaration statement.
 * @param importedNames Set of imported identifiers.
 * @returns True when any export specifier references an import.
 * @example
 * ```typescript
 * const ok = hasImportedExport(statement, names);
 * ```
 */
export const hasImportedExport = (
  statement: AST.Program["body"][number],
  importedNames: Set<string>,
): boolean => {
  return (
    statement.type === "ExportNamedDeclaration" &&
    (statement.source === null || statement.source === void 0) &&
    (statement.declaration === null || statement.declaration === void 0) &&
    statement.specifiers.some(
      (specifier) =>
        specifier.local.type === "Identifier" &&
        importedNames.has(specifier.local.name),
    )
  );
};

const isObjectRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object";

const getRootTypeName = (value: unknown): string | undefined => {
  if (!isObjectRecord(value)) {
    return undefined;
  }

  if (value["type"] === "Identifier" && typeof value["name"] === "string") {
    return value["name"];
  }

  return value["type"] === "TSQualifiedName"
    ? getRootTypeName(value["left"])
    : undefined;
};

const hasImportedTypeReference = (
  value: unknown,
  importedNames: Set<string>,
): boolean => {
  if (
    !isObjectRecord(value) ||
    value["type"] !== "TSTypeReference" ||
    (value["typeArguments"] !== null && value["typeArguments"] !== void 0)
  ) {
    return false;
  }

  const rootTypeName = getRootTypeName(value["typeName"]);

  return rootTypeName !== void 0 && importedNames.has(rootTypeName);
};

/**
 * Checks whether an exported type alias directly names an imported type.
 * @param statement Export declaration statement.
 * @param importedNames Set of imported identifiers.
 * @returns True when the type alias forwards an imported type.
 * @example
 * ```typescript
 * const ok = hasImportedTypeAlias(statement, names);
 * ```
 */
export const hasImportedTypeAlias = (
  statement: AST.Program["body"][number],
  importedNames: Set<string>,
): boolean => {
  const declaration: unknown =
    statement.type === "ExportNamedDeclaration"
      ? statement.declaration
      : undefined;

  return (
    statement.type === "ExportNamedDeclaration" &&
    (statement.source === null || statement.source === void 0) &&
    isObjectRecord(declaration) &&
    declaration["type"] === "TSTypeAliasDeclaration" &&
    hasImportedTypeReference(declaration["typeAnnotation"], importedNames)
  );
};

/**
 * Collects local type aliases that directly name imported types.
 * @param body Program body statements.
 * @param importedNames Set of imported identifiers.
 * @returns Set of local aliases that forward imported types.
 * @example
 * ```typescript
 * const names = collectImportedTypeAliasNames(program.body, importedNames);
 * ```
 */
export const collectImportedTypeAliasNames = (
  body: AST.Program["body"],
  importedNames: Set<string>,
): Set<string> => {
  const importedTypeAliasNames = new Set<string>();

  for (const statement of body) {
    const declaration: unknown =
      statement.type === "ExportNamedDeclaration"
        ? statement.declaration
        : statement;

    if (
      !isObjectRecord(declaration) ||
      declaration["type"] !== "TSTypeAliasDeclaration"
    ) {
      continue;
    }

    const identifier = declaration["id"];

    if (
      isObjectRecord(identifier) &&
      identifier["type"] === "Identifier" &&
      typeof identifier["name"] === "string" &&
      hasImportedTypeReference(declaration["typeAnnotation"], importedNames)
    ) {
      importedTypeAliasNames.add(identifier["name"]);
    }
  }

  return importedTypeAliasNames;
};

/**
 * Checks whether an export specifier exposes a local alias of an imported type.
 * @param statement Export named declaration statement.
 * @param importedTypeAliasNames Set of local aliases that forward imported types.
 * @returns True when an export specifier exposes one of the aliases.
 * @example
 * ```typescript
 * const ok = hasImportedTypeAliasExport(statement, aliases);
 * ```
 */
export const hasImportedTypeAliasExport = (
  statement: AST.Program["body"][number],
  importedTypeAliasNames: Set<string>,
): boolean => {
  return (
    statement.type === "ExportNamedDeclaration" &&
    (statement.source === null || statement.source === void 0) &&
    (statement.declaration === null || statement.declaration === void 0) &&
    statement.specifiers.some(
      (specifier) =>
        specifier.local.type === "Identifier" &&
        importedTypeAliasNames.has(specifier.local.name),
    )
  );
};
