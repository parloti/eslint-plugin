import type { Rule } from "eslint";

import type {
  ExportDefaultDeclarationNode,
  ExportNamedDeclarationNode,
  ExportSpecifierNode,
  ProgramNode,
  ResolvedSpecifier,
  ScopeManagerView,
} from "./types";

import {
  collectDeclarationCandidates,
  getIdentifierName,
  getProgramScope,
  resolveExportSpecifier,
  resolveLocalName,
} from "./analysis";
import { createNamedExportFix } from "./fix";

/** ESLint rule preferring inline exports for local declarations. */
export const preferInlineExportsRule: Rule.RuleModule = {
  /**
   * Creates listeners that report separated local exports.
   * @param context Rule execution context.
   * @returns Listener map for module-level exports.
   * @example
   * ```typescript
   * const listeners = preferInlineExportsRule.create(context);
   * ```
   */
  create(context: Rule.RuleContext): Rule.RuleListener {
    const program = context.sourceCode.ast as unknown as ProgramNode;
    const scopeManager = context.sourceCode.scopeManager as unknown as
      ScopeManagerView | undefined;
    const programScope = getProgramScope(scopeManager, program);
    const candidatesByName = collectDeclarationCandidates(program);

    const resolvedSpecifiersCache = new Map<
      ExportSpecifierNode,
      ResolvedSpecifier[]
    >();

    /**
     * Resolves a specifier to declarations in the Program scope, caching
     * results because fix construction resolves the same specifiers again.
     * @param specifier Export specifier to resolve.
     * @returns Declarations matched by the referenced local binding.
     * @example
     * ```typescript
     * const matches = resolveSpecifier(specifier);
     * ```
     */
    const resolveSpecifier = (
      specifier: ExportSpecifierNode,
    ): ResolvedSpecifier[] => {
      const cached = resolvedSpecifiersCache.get(specifier);

      if (cached !== void 0) {
        return cached;
      }

      const resolved = resolveExportSpecifier(
        specifier,
        candidatesByName,
        programScope,
      );
      resolvedSpecifiersCache.set(specifier, resolved);
      return resolved;
    };

    return {
      Program(): void {
        for (const statement of program.body) {
          if (statement.type === "ExportNamedDeclaration") {
            const namedExport = statement as ExportNamedDeclarationNode;

            if (namedExport.source !== null && namedExport.source !== void 0) {
              continue;
            }

            const resolvedSpecifiers = namedExport.specifiers.flatMap(
              (specifier) => resolveSpecifier(specifier),
            );

            if (resolvedSpecifiers.length === 0) {
              continue;
            }

            const fix = createNamedExportFix(
              context,
              namedExport,
              resolvedSpecifiers,
              resolveSpecifier,
            );

            context.report({
              ...(fix !== void 0 && { fix }),
              messageId: "preferInline",
              node: namedExport as unknown as Rule.Node,
            });
          } else if (statement.type === "ExportDefaultDeclaration") {
            reportDefaultIdentifierExport(
              context,
              statement as ExportDefaultDeclarationNode,
              programScope,
              candidatesByName,
            );
          }
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "Prefer exporting local declarations inline instead of with a separate export statement.",
      recommended: false,
      url: "https://github.com/parloti/eslint-plugin/blob/main/docs/rules/prefer-inline-exports.md",
    },
    fixable: "code",
    messages: {
      preferInline:
        "Export local declarations inline when the module's public names can be preserved.",
    },
    schema: [],
    type: "suggestion",
  },
};

/**
 * Reports a default export that refers to a supported local declaration.
 * @param context Rule execution context.
 * @param statement Default identifier export to report.
 * @param programScope Scope containing the file-level bindings.
 * @param candidatesByName Declarations collected from top-level statements.
 * @example
 * ```typescript
 * reportDefaultIdentifierExport(context, statement, scope, candidates);
 * ```
 */
const reportDefaultIdentifierExport = (
  context: Rule.RuleContext,
  statement: ExportDefaultDeclarationNode,
  programScope: ReturnType<typeof getProgramScope>,
  candidatesByName: ReturnType<typeof collectDeclarationCandidates>,
): void => {
  const localName = getIdentifierName(statement.declaration);

  if (localName === void 0 || programScope === void 0) {
    return;
  }

  const candidates = resolveLocalName(
    localName,
    candidatesByName,
    programScope,
  );
  const hasInlineDefaultForm = candidates.some(
    (candidate) =>
      candidate.node.type === "FunctionDeclaration" ||
      candidate.node.type === "ClassDeclaration",
  );

  if (hasInlineDefaultForm) {
    context.report({
      messageId: "preferInline",
      node: statement as unknown as Rule.Node,
    });
  }
};
