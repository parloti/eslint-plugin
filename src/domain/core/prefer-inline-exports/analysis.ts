import type {
  AstNode,
  DeclarationCandidate,
  ExportSpecifierNode,
  IdentifierNode,
  NamedDeclarationNode,
  ProgramNode,
  ProgramScope,
  ResolvedSpecifier,
  ScopeDefinition,
  ScopeManagerView,
  VariableDeclarationNode,
} from "./types";

import { collectBindingNames } from "./binding-patterns";

/**
 * Collects supported top-level declarations by each bound name.
 * @param program Source program to inspect.
 * @returns Declaration candidates indexed by bound name.
 * @example
 * ```typescript
 * const candidates = collectDeclarationCandidates(program);
 * ```
 */
export const collectDeclarationCandidates = (
  program: ProgramNode,
): Map<string, DeclarationCandidate[]> => {
  const candidatesByName = new Map<string, DeclarationCandidate[]>();

  for (const statement of program.body) {
    const candidate = createDeclarationCandidate(statement);

    if (candidate === void 0) {
      continue;
    }

    for (const name of candidate.boundNames) {
      const candidates = candidatesByName.get(name) ?? [];
      candidates.push(candidate);
      candidatesByName.set(name, candidates);
    }
  }

  return candidatesByName;
};

/**
 * Finds the module scope for the parsed Program.
 * @param scopeManager ESLint scope manager.
 * @param program Source program.
 * @returns Program scope when the parser supplied one.
 * @example
 * ```typescript
 * const scope = getProgramScope(scopeManager, program);
 * ```
 */
export const getProgramScope = (
  scopeManager: ScopeManagerView | undefined,
  program: ProgramNode,
): ProgramScope | undefined => {
  const scopes = scopeManager?.scopes;

  return (
    scopes?.find(
      (scope) => scope.block === program && scope.type === "module",
    ) ?? scopes?.find((scope) => scope.block === program)
  );
};

/**
 * Gets an exported name from an identifier or string-literal endpoint.
 * @param node Exported specifier endpoint.
 * @returns Exported name when it has a supported spelling.
 * @example
 * ```typescript
 * const name = getExportedName(specifier.exported);
 * ```
 */
export const getExportedName = (node: AstNode): string | undefined => {
  const identifierName = getIdentifierName(node);

  if (identifierName !== void 0) {
    return identifierName;
  }

  if (node.type === "Literal") {
    const value = (node as AstNode & { value?: unknown }).value;
    return typeof value === "string" ? value : void 0;
  }

  return void 0;
};

/**
 * Gets an identifier name from a local or exported specifier node.
 * @param node Specifier endpoint.
 * @returns Identifier name when the endpoint is an identifier.
 * @example
 * ```typescript
 * const name = getIdentifierName(specifier.local);
 * ```
 */
export const getIdentifierName = (node: AstNode): string | undefined =>
  node.type === "Identifier" ? (node as IdentifierNode).name : void 0;

/**
 * Resolves a local export specifier to its Program-scope declarations.
 * @param specifier Export specifier to resolve.
 * @param candidatesByName Supported declarations indexed by local name.
 * @param programScope Program scope returned by the parser.
 * @returns Matching declarations paired with the specifier.
 * @example
 * ```typescript
 * const matches = resolveExportSpecifier(specifier, candidates, scope);
 * ```
 */
export const resolveExportSpecifier = (
  specifier: ExportSpecifierNode,
  candidatesByName: ReadonlyMap<string, readonly DeclarationCandidate[]>,
  programScope: ProgramScope | undefined,
): ResolvedSpecifier[] => {
  const localName = getIdentifierName(specifier.local);

  if (localName === void 0) {
    return [];
  }

  const candidates = resolveLocalName(
    localName,
    candidatesByName,
    programScope,
  );
  const definitions = programScope?.set?.get(localName)?.defs ?? [];
  const hasOnlySupportedDefinitions = definitions.every((definition) =>
    candidates.some((candidate) =>
      definitionDefinesNode(definition, candidate.node),
    ),
  );

  return candidates.map((candidate) => ({
    candidate,
    hasOnlySupportedDefinitions,
    specifier,
  }));
};

/**
 * Resolves a local name to its supported Program-scope declarations.
 * @param name Local binding name.
 * @param candidatesByName Supported declarations indexed by local name.
 * @param programScope Program scope returned by the parser.
 * @returns Matching declarations.
 * @example
 * ```typescript
 * const matches = resolveLocalName("value", candidates, scope);
 * ```
 */
export const resolveLocalName = (
  name: string,
  candidatesByName: ReadonlyMap<string, readonly DeclarationCandidate[]>,
  programScope: ProgramScope | undefined,
): DeclarationCandidate[] => {
  const variable = programScope?.set?.get(name);

  return variable === void 0
    ? []
    : (candidatesByName.get(name) ?? []).filter((candidate) =>
        (variable.defs ?? []).some((definition) =>
          definitionDefinesNode(definition, candidate.node),
        ),
      );
};

/**
 * Creates a candidate for a supported top-level declaration.
 * @param node Top-level statement to inspect.
 * @returns Candidate declaration or `undefined` when the form is unsupported.
 * @example
 * ```typescript
 * const candidate = createDeclarationCandidate(statement);
 * ```
 */
const createDeclarationCandidate = (
  node: AstNode,
): DeclarationCandidate | undefined => {
  if (node.type === "VariableDeclaration") {
    const declaration = node as VariableDeclarationNode;

    if (!["const", "let", "var"].includes(declaration.kind)) {
      return void 0;
    }

    const names: string[] = [];

    for (const declarator of declaration.declarations) {
      const declaratorNames = collectBindingNames(declarator.id);

      if (declaratorNames === void 0) {
        return void 0;
      }

      names.push(...declaratorNames);
    }

    return { boundNames: [...new Set(names)], namespace: "value", node };
  }

  if (
    [
      "ClassDeclaration",
      "FunctionDeclaration",
      "TSDeclareFunction",
      "TSEnumDeclaration",
    ].includes(node.type)
  ) {
    const declaration = node as NamedDeclarationNode;

    return declaration.id === null
      ? void 0
      : { boundNames: [declaration.id.name], namespace: "value", node };
  }

  if (
    node.type === "TSInterfaceDeclaration" ||
    node.type === "TSTypeAliasDeclaration"
  ) {
    const declaration = node as NamedDeclarationNode;

    return declaration.id === null
      ? void 0
      : { boundNames: [declaration.id.name], namespace: "type", node };
  }

  return void 0;
};

/**
 * Checks whether a scope definition belongs to a candidate declaration.
 * @param definition Scope-manager definition.
 * @param declaration Candidate declaration.
 * @returns Whether the definition points to the declaration or its declarator.
 * @example
 * ```typescript
 * const matches = definitionDefinesNode(definition, declaration);
 * ```
 */
const definitionDefinesNode = (
  definition: ScopeDefinition,
  declaration: AstNode,
): boolean =>
  [definition.node, definition.parent].some(
    (node) =>
      node === declaration ||
      node?.parent === declaration ||
      node?.parent?.parent === declaration,
  );
