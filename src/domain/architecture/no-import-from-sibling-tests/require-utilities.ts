import type { Rule } from "eslint";
import type * as ESTree from "estree";

import { ASTUtils, TSESLint } from "@typescript-eslint/utils";

import type { ExplicitNull } from "../../../explicit-null";

/**
 * Gets the static name a call callee refers to, when it is a simple identifier
 * or a non-computed member property.
 * @param callee Call callee candidate node.
 * @returns Static callee name when it can be determined.
 * @example
 * ```typescript
 * const name = getCalleeName({ type: "Identifier", name: "createRequire" });
 * ```
 */
const getCalleeName = (callee: unknown): string | undefined => {
  if (callee === null || typeof callee !== "object") {
    return void 0;
  }

  const candidate = callee as {
    computed?: unknown;
    name?: unknown;
    property?: unknown;
    type?: unknown;
  };

  if (candidate.type === "Identifier") {
    return typeof candidate.name === "string" ? candidate.name : void 0;
  }

  if (candidate.type === "MemberExpression" && candidate.computed !== true) {
    const property = candidate.property as ExplicitNull | { name?: unknown };

    return typeof property?.name === "string" ? property.name : void 0;
  }

  return void 0;
};

/**
 * Checks whether an initializer is a `createRequire(...)` call, which produces
 * a genuine module `require` even though it is a local binding.
 * @param initializer Variable initializer candidate node.
 * @returns True when the initializer calls `createRequire`.
 * @example
 * ```typescript
 * const isCreateRequire = isCreateRequireInitializer({
 *   type: "CallExpression",
 *   callee: { type: "Identifier", name: "createRequire" },
 * });
 * ```
 */
const isCreateRequireInitializer = (initializer: unknown): boolean => {
  if (initializer === null || typeof initializer !== "object") {
    return false;
  }

  const call = initializer as { callee?: unknown; type?: unknown };

  return (
    call.type === "CallExpression" &&
    getCalleeName(call.callee) === "createRequire"
  );
};

/**
 * Checks whether `require` at a call site is bound to a user-defined symbol
 * other than one produced by `createRequire`.
 * @param context Rule execution context.
 * @param node Call expression being inspected.
 * @returns True when `require` resolves to a local non-`createRequire` binding.
 * @example
 * ```typescript
 * const shadowed = isUserDefinedRequire(context, callExpression);
 * ```
 */
export const isUserDefinedRequire = (
  context: Rule.RuleContext,
  node: ESTree.CallExpression,
): boolean => {
  const variable = ASTUtils.findVariable(
    context.sourceCode.getScope(node) as never,
    "require",
  );

  return (
    variable !== null &&
    variable.defs.length > 0 &&
    variable.defs.every(
      (definition) =>
        definition.type !== TSESLint.Scope.DefinitionType.Variable ||
        !isCreateRequireInitializer(
          (definition.node as undefined | { init?: unknown })?.init,
        ),
    )
  );
};
