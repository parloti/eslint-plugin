import type { Rule } from "eslint";
import type * as ESTree from "estree";

import { collectPlatformUsage, getStaticPropertyName } from "./platform-usage";

/** Module specifiers that resolve to the Node.js path module. */
const pathModuleSpecifiers = new Set(["node:path", "path"]);

/** Mocking APIs whose second argument is a module factory. */
const mockMethodNames = new Set(["doMock", "mock", "unstable_mockModule"]);

/** Objects exposing the mocking APIs. */
const mockObjectNames = new Set(["jest", "vi"]);

/**
 * Reads the module specifier passed to a mocking call.
 * @param argument First argument of the mocking call.
 * @returns Static module specifier, if any.
 * @example
 * ```typescript
 * const specifier = getMockedModuleSpecifier(argument);
 * ```
 */
function getMockedModuleSpecifier(
  argument: ESTree.CallExpression["arguments"][number] | undefined,
): string | undefined {
  const source =
    argument?.type === "ImportExpression" ? argument.source : argument;

  return source?.type === "Literal" && typeof source.value === "string"
    ? source.value
    : void 0;
}

/**
 * Checks whether a node sits inside the factory of a path module mock.
 * @param ancestors Ancestors of the inspected node, outermost first.
 * @returns Whether one ancestor is a path mock factory.
 * @example
 * ```typescript
 * const inside = isInsidePathMockFactory(sourceCode.getAncestors(node));
 * ```
 */
function isInsidePathMockFactory(ancestors: readonly ESTree.Node[]): boolean {
  return ancestors.some(
    (ancestor, index) =>
      ancestor.type === "CallExpression" &&
      isPathModuleMock(ancestor) &&
      ancestors[index + 1] === ancestor.arguments[1],
  );
}

/**
 * Checks whether a call mocks the Node.js path module through `vi`/`jest`.
 * @param node Call expression to inspect.
 * @returns Whether the call is a path module mock with a factory.
 * @example
 * ```typescript
 * const matches = isPathModuleMock(callExpression);
 * ```
 */
function isPathModuleMock(node: ESTree.CallExpression): boolean {
  const { callee } = node;
  if (
    callee.type !== "MemberExpression" ||
    callee.object.type !== "Identifier" ||
    !mockObjectNames.has(callee.object.name) ||
    !mockMethodNames.has(getStaticPropertyName(callee) ?? "")
  ) {
    return false;
  }

  const specifier = getMockedModuleSpecifier(node.arguments[0]);

  return (
    specifier !== void 0 &&
    pathModuleSpecifiers.has(specifier) &&
    node.arguments[1] !== void 0
  );
}

/** Disallows `node:path` mocks that mix one platform's members with host or other-platform members. */
export const noMixedPlatformPathMockRule: Rule.RuleModule = {
  create: (context: Rule.RuleContext): Rule.RuleListener => ({
    ObjectExpression(node): void {
      const usage = collectPlatformUsage(node);
      const platformSource = usage.platformMember ?? usage.platformSpread;
      if (
        platformSource === void 0 ||
        (!usage.hasHostSpread &&
          !usage.hasHostMember &&
          usage.platforms.size === 1) ||
        !isInsidePathMockFactory(context.sourceCode.getAncestors(node))
      ) {
        return;
      }

      context.report({
        data: {
          platform: platformSource.platform,
          source: platformSource.source,
        },
        messageId: "mixedPlatformPathMock",
        node: platformSource.node,
      });
    },
  }),
  meta: {
    docs: {
      description:
        "Disallow `node:path` mocks that mix one platform's implementation with host-platform members.",
      recommended: false,
      url: "https://github.com/parloti/eslint-plugin/blob/main/docs/rules/no-mixed-platform-path-mock.md",
    },
    messages: {
      mixedPlatformPathMock:
        "`{{source}}` is mixed with members from another `node:path` implementation; host members such as `sep` differ between Windows and Linux CI. Mock the complete `path.{{platform}}` implementation instead.",
    },
    schema: [],
    type: "problem",
  },
};
