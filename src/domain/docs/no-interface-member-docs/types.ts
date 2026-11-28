import type { Rule } from "eslint";

/** Type definition for rule data. */
export type Comment = ReturnType<
  Rule.RuleContext["sourceCode"]["getAllComments"]
>[number];

/** Type definition for rule data. */
export interface CommentLine {
  /** End field value. */
  end: number;

  /** LineBreakLength field value. */
  lineBreakLength: number;

  /** Start field value. */
  start: number;

  /** Text field value. */
  text: string;
}

/** Type definition for rule data. */
export interface ParameterMemberTag {
  /** Basename field value. */
  basename: string;

  /** FullName field value. */
  fullName: string;

  /** Line field value. */
  line: CommentLine;
}

/** Type definition for rule data. */
export interface TypeAnnotationNode {
  /** Type field value. */
  type: string;
}
