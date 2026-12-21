import type { AST, Rule } from "eslint";

import type { ExplicitNull } from "../../../explicit-null";
import type {
  AstNode,
  ExportNamedDeclarationNode,
  ProgramNode,
  SourceRange,
} from "./types";

/**
 * Checks that a parser node has an ordered source range.
 * @param node Candidate parser node.
 * @returns Whether the node exposes a usable source range.
 * @example
 * ```typescript
 * const ranged = hasRange(node);
 * ```
 */
export const hasRange = (
  node: AstNode,
): node is AstNode & { range: SourceRange } =>
  node.range !== void 0 && node.range[0] <= node.range[1];

/**
 * Checks for comments inside the source range that a fix would rebuild.
 * @param context Rule execution context.
 * @param node Export statement being edited.
 * @returns Whether comments are present inside the statement.
 * @example
 * ```typescript
 * const hasComments = hasCommentsInside(context, statement);
 * ```
 */
export const hasCommentsInside = (
  context: Rule.RuleContext,
  node: AstNode,
): boolean => {
  if (!hasRange(node)) {
    return true;
  }

  const comments = context.sourceCode.getAllComments() as unknown as AstNode[];

  return comments.some(
    (comment) =>
      hasRange(comment) &&
      comment.range[0] >= node.range[0] &&
      comment.range[1] <= node.range[1],
  );
};

/**
 * Checks whether deleting an export would remove a statement boundary.
 * @param context Rule execution context.
 * @param statement Export statement being removed.
 * @returns Whether the removal could join neighboring statements.
 * @example
 * ```typescript
 * const unsafe = removingStatementCouldJoinStatements(context, statement);
 * ```
 */
const removingStatementCouldJoinStatements = (
  context: Rule.RuleContext,
  statement: ExportNamedDeclarationNode,
): boolean => {
  const program = context.sourceCode.ast as unknown as ProgramNode;
  const statementIndex = program.body.indexOf(statement);

  if (statementIndex === -1) {
    return true;
  }

  const previousStatement = program.body[statementIndex - 1];
  const nextStatement = program.body[statementIndex + 1];

  if (
    previousStatement === void 0 ||
    nextStatement === void 0 ||
    nextStatement.type !== "ExpressionStatement"
  ) {
    return false;
  }

  const previousToken = context.sourceCode.getTokenBefore(
    statement as unknown as Rule.Node,
  );

  if (previousToken?.value === ";") {
    return false;
  }

  const firstNextToken = context.sourceCode.getFirstToken(
    nextStatement as unknown as Rule.Node,
  );

  return (
    firstNextToken !== null &&
    (["(", "+", "-", "<", "["].includes(firstNextToken.value) ||
      firstNextToken.type === "RegularExpression" ||
      firstNextToken.type === "Template")
  );
};

/**
 * Finds the node or token before which `export` can be inserted.
 * Decorators belong to the declaration, so the keyword goes after them to
 * keep the conventional `@Decorator() export class` form.
 * @param context Rule execution context.
 * @param node Declaration receiving the `export` keyword.
 * @returns Insertion target for the `export` keyword.
 * @example
 * ```typescript
 * const target = getExportInsertionPoint(context, declaration);
 * ```
 */
export const getExportInsertionPoint = (
  context: Rule.RuleContext,
  node: AstNode,
): AST.Token | Rule.Node => {
  const decorators = (node as AstNode & { decorators?: readonly AstNode[] })
    .decorators;
  const lastDecorator = (decorators ?? []).findLast(hasRange);
  const token =
    lastDecorator === void 0
      ? void 0
      : context.sourceCode.getTokenAfter(lastDecorator as unknown as Rule.Node);

  return (token ?? node) as unknown as AST.Token | Rule.Node;
};

/**
 * Checks whether deleting an export would retarget its adjacent comments.
 * Comments attached to the statement would end up leading the next statement,
 * which can redirect directives such as `@ts-ignore` onto unrelated code.
 * @param context Rule execution context.
 * @param statement Export statement being removed.
 * @returns Whether removal could retarget comments onto another statement.
 * @example
 * ```typescript
 * const unsafe = removingStatementCouldRetargetComments(context, statement);
 * ```
 */
const removingStatementCouldRetargetComments = (
  context: Rule.RuleContext,
  statement: ExportNamedDeclarationNode,
): boolean => {
  if (!hasRange(statement)) {
    return true;
  }

  const sourceCode = context.sourceCode;
  const nextToken = sourceCode.getTokenAfter(statement as unknown as Rule.Node);

  if (nextToken === null) {
    return false;
  }

  const text = sourceCode.text;
  const [statementStart, statementEnd] = statement.range;
  const previousToken = sourceCode.getTokenBefore(
    statement as unknown as Rule.Node,
  ) as unknown as AstNode | ExplicitNull;
  const comments = sourceCode.getAllComments() as unknown as AstNode[];

  return comments.some((comment) => {
    if (!hasRange(comment)) {
      return false;
    }

    if (comment.range[1] <= statementStart) {
      const gapAfterComment = text.slice(comment.range[1], statementStart);
      const attachedToStatement =
        /^[\t \r\n]*$/u.test(gapAfterComment) &&
        !/(?:\r?\n)[\t ]*(?:\r?\n)/u.test(gapAfterComment);
      const trailsPreviousToken =
        previousToken !== null &&
        hasRange(previousToken) &&
        !/[\r\n]/u.test(text.slice(previousToken.range[1], comment.range[0]));

      return attachedToStatement && !trailsPreviousToken;
    }

    return (
      comment.range[0] >= statementEnd &&
      !/[\r\n]/u.test(text.slice(statementEnd, comment.range[0]))
    );
  });
};

/**
 * Checks whether an export statement can be deleted without joining
 * neighboring statements or retargeting adjacent comments.
 * @param context Rule execution context.
 * @param statement Export statement being removed.
 * @returns Whether removing the whole statement is safe.
 * @example
 * ```typescript
 * const safe = canRemoveWholeStatement(context, statement);
 * ```
 */
export const canRemoveWholeStatement = (
  context: Rule.RuleContext,
  statement: ExportNamedDeclarationNode,
): boolean =>
  !removingStatementCouldJoinStatements(context, statement) &&
  !removingStatementCouldRetargetComments(context, statement);
