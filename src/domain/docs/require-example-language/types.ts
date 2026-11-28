import type { Rule } from "eslint";

/** Type definition for rule data. */
export type Comment = ReturnType<
  Rule.RuleContext["sourceCode"]["getAllComments"]
>[number];

/** Type definition for rule data. */
export interface Example {
  /** Content field value. */
  content: string;

  /** EndOffset field value. */
  endOffset: number;

  /** LineIndex field value. */
  lineIndex: number;

  /** Prefix field value. */
  prefix: string;

  /** StartOffset field value. */
  startOffset: number;
}

/** Type definition for rule data. */
export type Problem =
  "contentOutsideFence" | "emptyExample" | "missingFence" | "missingLanguage";
