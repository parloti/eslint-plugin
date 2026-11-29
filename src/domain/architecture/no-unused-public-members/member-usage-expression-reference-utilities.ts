import ts from "typescript";

import type { MemberAnalysisScope } from "./member-scope-utilities";

import {
  isSameSymbol,
  resolveCanonicalSymbol,
} from "../no-unused-exports/no-unused-exports-symbol-utilities";

/** Optional tracing state for expression reference analysis. */
interface ExpressionReferenceOptions {
  /** Eligible local expression files when called by member analysis. */
  scope?: MemberAnalysisScope | undefined;

  /** Expressions already inspected. */
  visitedExpressions?: Set<ts.Node> | undefined;
}

/**
 * Checks whether an expression can be traced back to a symbol.
 * @param expression Expression to inspect.
 * @param targetSymbol Symbol whose value flow is followed.
 * @param checker TypeScript type checker.
 * @param options Optional tracing state shared across recursive calls.
 * @returns True when the expression derives from the target symbol.
 * @example
 * ```typescript
 * const forwarded = expressionReferencesSymbol(value, symbol, checker);
 * ```
 */
export const expressionReferencesSymbol = (
  expression: ts.Expression,
  targetSymbol: ts.Symbol,
  checker: ts.TypeChecker,
  options: ExpressionReferenceOptions = {},
): boolean => {
  const visitedExpressions = options.visitedExpressions ?? new Set<ts.Node>();
  const scope = options.scope;

  if (
    visitedExpressions.has(expression) ||
    (scope !== void 0 && !scope.sourceFiles.has(expression.getSourceFile()))
  ) {
    return false;
  }
  visitedExpressions.add(expression);

  if (ts.isIdentifier(expression)) {
    const symbol = ts.isShorthandPropertyAssignment(expression.parent)
      ? checker.getShorthandAssignmentValueSymbol(expression.parent)
      : checker.getSymbolAtLocation(expression);

    if (
      symbol !== void 0 &&
      isSameSymbol(
        resolveCanonicalSymbol(symbol, checker),
        resolveCanonicalSymbol(targetSymbol, checker),
      )
    ) {
      return true;
    }

    const declaration = symbol?.valueDeclaration;
    if (declaration !== void 0 && ts.isVariableDeclaration(declaration)) {
      return (
        declaration.initializer !== void 0 &&
        expressionReferencesSymbol(
          declaration.initializer,
          targetSymbol,
          checker,
          { scope, visitedExpressions },
        )
      );
    }
    if (
      declaration !== void 0 &&
      ts.isBindingElement(declaration) &&
      ts.isObjectBindingPattern(declaration.parent)
    ) {
      const owner = declaration.parent.parent;

      return (
        ts.isVariableDeclaration(owner) &&
        owner.initializer !== void 0 &&
        expressionReferencesSymbol(owner.initializer, targetSymbol, checker, {
          scope,
          visitedExpressions,
        })
      );
    }

    return false;
  }

  if (
    ts.isAsExpression(expression) ||
    ts.isNonNullExpression(expression) ||
    ts.isParenthesizedExpression(expression) ||
    ts.isSatisfiesExpression(expression) ||
    ts.isTypeAssertionExpression(expression)
  ) {
    return expressionReferencesSymbol(
      expression.expression,
      targetSymbol,
      checker,
      { scope, visitedExpressions },
    );
  }

  if (ts.isPropertyAccessExpression(expression)) {
    return expressionReferencesSymbol(
      expression.expression,
      targetSymbol,
      checker,
      { scope, visitedExpressions },
    );
  }

  if (ts.isElementAccessExpression(expression)) {
    return expressionReferencesSymbol(
      expression.expression,
      targetSymbol,
      checker,
      { scope, visitedExpressions },
    );
  }

  if (ts.isCallExpression(expression)) {
    return expression.arguments.some((argument) =>
      expressionReferencesSymbol(argument, targetSymbol, checker, {
        scope,
        visitedExpressions,
      }),
    );
  }

  if (ts.isConditionalExpression(expression)) {
    return (
      expressionReferencesSymbol(expression.whenTrue, targetSymbol, checker, {
        scope,
        visitedExpressions,
      }) ||
      expressionReferencesSymbol(expression.whenFalse, targetSymbol, checker, {
        scope,
        visitedExpressions,
      })
    );
  }

  if (ts.isObjectLiteralExpression(expression)) {
    return expression.properties.some((property) => {
      if (ts.isSpreadAssignment(property)) {
        return expressionReferencesSymbol(
          property.expression,
          targetSymbol,
          checker,
          { scope, visitedExpressions },
        );
      }
      if (ts.isPropertyAssignment(property)) {
        return expressionReferencesSymbol(
          property.initializer,
          targetSymbol,
          checker,
          { scope, visitedExpressions },
        );
      }
      return (
        ts.isShorthandPropertyAssignment(property) &&
        expressionReferencesSymbol(property.name, targetSymbol, checker, {
          scope,
          visitedExpressions,
        })
      );
    });
  }

  return (
    ts.isArrayLiteralExpression(expression) &&
    expression.elements.some((element) =>
      expressionReferencesSymbol(element, targetSymbol, checker, {
        scope,
        visitedExpressions,
      }),
    )
  );
};
