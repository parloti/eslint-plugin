import type { ExplicitNull } from "../../../explicit-null";

/** Represents a declaration that can be rewritten by the fixer. */
export interface FixableVariableDeclarationNode extends VariableDeclarationNode {
  /** Confirmed declaration keyword. */
  kind: string;
  /** Confirmed source range for the full declaration. */
  range: Range;
}

/** Represents a `for...in` or `for...of` statement. */
export interface ForInOrOfStatementNode extends BaseNode {
  /** Left-hand initializer of the loop. */
  left?: BaseNode;
}

/** Represents a classic `for` statement. */
export interface ForStatementNode extends BaseNode {
  /** Initializer section of the loop. */
  init?: BaseNode | ExplicitNull;
}

/** Represents a declarator whose range has been confirmed. */
export interface RangedVariableDeclaratorNode extends VariableDeclaratorNode {
  /** Confirmed source range for the declarator. */
  range: Range;
}

/** Exposes the source access methods used by the rule. */
export interface SourceCodeAccess {
  /** Returns the source text for a node or the full file when omitted. */
  getText: (node?: BaseNode) => string;
  /** Raw source text when available from ESLint. */
  text?: string;
}

/** Represents a variable declaration statement. */
export interface VariableDeclarationNode extends BaseNode {
  /** Individual declarators contained in the declaration. */
  declarations?: VariableDeclaratorNode[];
  /** TypeScript ambient declaration modifier. */
  declare?: boolean;
  /** Declaration kind such as `const`, `let`, or `var`. */
  kind?: string;
}

/** Represents a single variable declarator. */
export type VariableDeclaratorNode = BaseNode;

/** Provides the minimal node shape used by the rule. */
interface BaseNode {
  /** Parent node used to inspect surrounding syntax. */
  parent?: BaseNode;
  /** Source range used by autofix logic. */
  range?: Range;
  /** ESTree node type. */
  type: string;
}

/** Represents a source range within the original file. */
type Range = [number, number];

/** Represents a node whose range has been confirmed. */
interface RangedNode extends BaseNode {
  /** Confirmed source range for the node. */
  range: Range;
}

/**
 * Determines whether a declaration contains the data needed for autofix.
 * @param node Declaration to validate.
 * @returns Whether the declaration exposes both `kind` and `range`.
 * @example
 * ```typescript
 * const fixable = hasFixData({ kind: "const", range: [0, 5], type: "VariableDeclaration" });
 * ```
 */
export function hasFixData(
  node: VariableDeclarationNode,
): node is FixableVariableDeclarationNode {
  return hasRange(node) && "kind" in node && typeof node.kind === "string";
}

/**
 * Determines whether a node has a complete range.
 * @param node Node to validate.
 * @returns Whether the node exposes a valid two-item range.
 * @example
 * ```typescript
 * const ranged = hasRange({ range: [0, 1], type: "Identifier" });
 * ```
 */
export function hasRange(node: BaseNode | undefined): node is RangedNode {
  return isRange(node?.range);
}

/**
 * Checks whether a value is a complete source range.
 * @param value Candidate range value.
 * @returns Whether the value is a valid source range tuple.
 * @example
 * ```typescript
 * const validRange = isRange([0, 1]);
 * ```
 */
function isRange(value: unknown): value is Range {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((part) => Number.isSafeInteger(part) && part >= 0) &&
    value[0] <= value[1]
  );
}
