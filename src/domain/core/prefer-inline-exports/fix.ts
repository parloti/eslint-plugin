import type { Rule } from "eslint";

import type {
  AstNode,
  DeclarationCandidate,
  ExportNamedDeclarationNode,
  ExportSpecifierNode,
  ResolvedSpecifier,
  SourceRange,
} from "./types";

import { getExportedName, getIdentifierName } from "./analysis";
import {
  canRemoveWholeStatement,
  hasCommentsInside,
  hasRange,
} from "./fix-safety";

/** Resolves an export specifier to its local declaration candidates. */
type SpecifierResolver = (
  specifier: ExportSpecifierNode,
) => ResolvedSpecifier[];

/**
 * Builds an autofix for the safe same-name specifiers in one export statement.
 * @param context Rule execution context.
 * @param statement Local named export statement.
 * @param resolvedSpecifiers Declarations resolved from the statement's specifiers.
 * @param resolveSpecifier Scope-aware local binding resolver.
 * @returns Fix callback, or `undefined` when no safe edit is available.
 * @example
 * ```typescript
 * const fix = createNamedExportFix(context, statement, resolved, resolve);
 * ```
 */
export const createNamedExportFix = (
  context: Rule.RuleContext,
  statement: ExportNamedDeclarationNode,
  resolvedSpecifiers: readonly ResolvedSpecifier[],
  resolveSpecifier: SpecifierResolver,
): ((fixer: Rule.RuleFixer) => Rule.Fix[]) | undefined => {
  if (
    !hasRange(statement) ||
    statement.specifiers.some((specifier) => !hasRange(specifier)) ||
    hasCommentsInside(context, statement)
  ) {
    return void 0;
  }

  const removableSpecifiers = new Set<ExportSpecifierNode>();
  const declarationsToExport = new Set<AstNode>();

  for (const {
    candidate,
    hasOnlySupportedDefinitions,
    specifier,
  } of resolvedSpecifiers) {
    const localName = getIdentifierName(specifier.local);
    const exportedName = getExportedName(specifier.exported);
    const isTypeOnly = isTypeOnlySpecifier(statement, specifier);
    const resolvedCandidates = resolveSpecifier(specifier);

    if (!(
      exportedName === localName &&
      hasOnlySupportedDefinitions &&
      localName !== void 0 &&
      resolvedCandidates.length === 1 &&
      (!isTypeOnly || candidate.namespace === "type") &&
      canInlineCandidate(statement, candidate, resolveSpecifier)
    )) {
      continue;
    }

    removableSpecifiers.add(specifier);
    declarationsToExport.add(candidate.node);
  }

  if (removableSpecifiers.size === 0) {
    return void 0;
  }

  for (const declaration of declarationsToExport) {
    if (!hasRange(declaration)) {
      return void 0;
    }
  }

  const remainingSpecifiers = statement.specifiers.filter(
    (specifier) => !removableSpecifiers.has(specifier),
  );

  if (
    remainingSpecifiers.length === 0 &&
    !canRemoveWholeStatement(context, statement)
  ) {
    return void 0;
  }

  const statementReplacement =
    remainingSpecifiers.length === 0
      ? ""
      : buildNamedExportReplacement(
          statement,
          remainingSpecifiers,
          context.sourceCode.text,
        );
  const statementRemovalRange =
    remainingSpecifiers.length === 0
      ? getWholeLineRemovalRange(statement.range, context.sourceCode.text)
      : statement.range;

  return (fixer: Rule.RuleFixer): Rule.Fix[] => {
    const fixes: Rule.Fix[] = Array.from(declarationsToExport, (declaration) =>
      fixer.insertTextBefore(declaration as unknown as Rule.Node, "export "),
    );

    fixes.push(
      fixer.replaceTextRange(statementRemovalRange, statementReplacement),
    );
    return fixes;
  };
};

/**
 * Checks that every name in a declaration already has a same-name export here.
 * @param statement Named export statement being edited.
 * @param candidate Candidate local declaration.
 * @param resolveSpecifier Scope-aware local binding resolver.
 * @returns Whether prefixing this declaration preserves its exported names.
 * @example
 * ```typescript
 * const safe = canInlineCandidate(statement, candidate, resolve);
 * ```
 */
const canInlineCandidate = (
  statement: ExportNamedDeclarationNode,
  candidate: DeclarationCandidate,
  resolveSpecifier: SpecifierResolver,
): boolean => {
  if (
    candidate.boundNames.length === 0 ||
    !candidate.boundNames.every((name) => {
      const matchingSpecifier = statement.specifiers.find((specifier) => {
        const localName = getIdentifierName(specifier.local);
        const exportedName = getExportedName(specifier.exported);

        return localName === name && exportedName === name;
      });

      if (matchingSpecifier === void 0) {
        return false;
      }

      const resolvedCandidates = resolveSpecifier(matchingSpecifier);
      const isSameDeclaration = resolvedCandidates.some(
        ({ candidate: resolved }) => resolved.node === candidate.node,
      );
      const hasOnlySupportedDefinitions = resolvedCandidates.every(
        (resolved) => resolved.hasOnlySupportedDefinitions,
      );
      const isTypeOnly = isTypeOnlySpecifier(statement, matchingSpecifier);

      return (
        isSameDeclaration &&
        hasOnlySupportedDefinitions &&
        resolvedCandidates.length === 1 &&
        (!isTypeOnly || candidate.namespace === "type")
      );
    }) ||
    !hasRange(candidate.node)
  ) {
    return false;
  }

  const decorators = (
    candidate.node as AstNode & { decorators?: readonly AstNode[] }
  ).decorators;

  return decorators === void 0 || decorators.length === 0;
};

/**
 * Checks whether an export statement or specifier is marked type-only.
 * @param statement Export statement containing the specifier.
 * @param specifier Export specifier to inspect.
 * @returns Whether the parser marked either node as type-only.
 * @example
 * ```typescript
 * const typeOnly = isTypeOnlySpecifier(statement, specifier);
 * ```
 */
const isTypeOnlySpecifier = (
  statement: ExportNamedDeclarationNode,
  specifier: ExportSpecifierNode,
): boolean =>
  statement.exportKind === "type" ||
  (specifier as ExportSpecifierNode & { exportKind?: string }).exportKind ===
    "type";

/**
 * Builds an export statement with only its retained specifiers.
 * @param statement Export statement being updated.
 * @param specifiers Specifiers that remain after inlining.
 * @param sourceText Complete source text.
 * @returns Statement text containing the retained specifiers.
 * @example
 * ```typescript
 * const replacement = buildNamedExportReplacement(statement, retained, source);
 * ```
 */
const buildNamedExportReplacement = (
  statement: ExportNamedDeclarationNode,
  specifiers: readonly ExportSpecifierNode[],
  sourceText: string,
): string => {
  const allSpecifiers = statement.specifiers;
  const firstSpecifier = allSpecifiers[0];
  const secondSpecifier = allSpecifiers[1];
  const lastSpecifier = allSpecifiers.at(-1);

  if (
    firstSpecifier === void 0 ||
    lastSpecifier === void 0 ||
    !hasRange(firstSpecifier) ||
    !hasRange(lastSpecifier) ||
    !hasRange(statement)
  ) {
    return sourceText.slice(...(statement.range ?? [0, 0]));
  }

  const prefix = sourceText.slice(statement.range[0], firstSpecifier.range[0]);
  const suffix = sourceText.slice(lastSpecifier.range[1], statement.range[1]);
  const separator =
    secondSpecifier !== void 0 && hasRange(secondSpecifier)
      ? sourceText.slice(firstSpecifier.range[1], secondSpecifier.range[0])
      : ", ";
  const specifierText = specifiers
    .map((specifier) => sourceText.slice(...(specifier.range ?? [0, 0])))
    .join(separator);

  return `${prefix}${specifierText}${suffix}`;
};

/**
 * Extends a statement range through safe trailing whitespace and a newline.
 * @param range Statement range.
 * @param sourceText Complete source text.
 * @returns Range including a trailing line ending when present.
 * @example
 * ```typescript
 * const range = getWholeLineRemovalRange(statement.range, source);
 * ```
 */
const getWholeLineRemovalRange = (
  range: SourceRange,
  sourceText: string,
): SourceRange => {
  let end = range[1];

  while (sourceText[end] === " " || sourceText[end] === "\t") {
    end += 1;
  }

  if (sourceText[end] === "\r" && sourceText[end + 1] === "\n") {
    return [range[0], end + 2];
  }

  if (sourceText[end] === "\n" || sourceText[end] === "\r") {
    return [range[0], end + 1];
  }

  return range;
};
