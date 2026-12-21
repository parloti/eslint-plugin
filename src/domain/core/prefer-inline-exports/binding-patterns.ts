import type { ExplicitNull } from "../../../explicit-null";
import type { AstNode, IdentifierNode } from "./types";

/**
 * Collects identifiers introduced by an object or array binding pattern.
 * @param pattern Binding pattern to inspect.
 * @returns Bound names or `undefined` for an unsupported pattern node.
 * @example
 * ```typescript
 * const names = collectBindingNames(pattern);
 * ```
 */
export const collectBindingNames = (pattern: AstNode): string[] | undefined => {
  if (pattern.type === "Identifier") {
    return [(pattern as IdentifierNode).name];
  }

  if (pattern.type === "RestElement") {
    return collectBindingNames(
      (pattern as AstNode & { argument: AstNode }).argument,
    );
  }

  if (pattern.type === "AssignmentPattern") {
    return collectBindingNames((pattern as AstNode & { left: AstNode }).left);
  }

  if (pattern.type === "ArrayPattern") {
    const elements = (
      pattern as AstNode & { elements: (AstNode | ExplicitNull)[] }
    ).elements;
    const names: string[] = [];

    for (const element of elements) {
      if (element === null) {
        continue;
      }

      const elementNames = collectBindingNames(element);

      if (elementNames === void 0) {
        return void 0;
      }

      names.push(...elementNames);
    }

    return names;
  }

  if (pattern.type === "ObjectPattern") {
    const properties = (pattern as AstNode & { properties: AstNode[] })
      .properties;
    const names: string[] = [];

    for (const property of properties) {
      const binding =
        property.type === "RestElement"
          ? (property as AstNode & { argument: AstNode }).argument
          : (property as AstNode & { value: AstNode }).value;
      const propertyNames = collectBindingNames(binding);

      if (propertyNames === void 0) {
        return void 0;
      }

      names.push(...propertyNames);
    }

    return names;
  }

  return void 0;
};
