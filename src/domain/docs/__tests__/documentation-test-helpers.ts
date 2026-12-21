import type { Rule } from "eslint";

import type { ExplicitNull } from "../../../explicit-null";

/** Type definition for rule data. */
interface FixReportEntry {
  /** Fix helper value. */
  fix?: ExplicitNull | Rule.ReportFixer | undefined;
}

/** Type definition for rule data. */
type FixResult = Exclude<ReturnType<Rule.ReportFixer>, ExplicitNull>;

/**
 * Creates createFixer.
 * @returns Return value output.
 * @example
 * ```typescript
 * createFixer();
 * ```
 */
export const createFixer = (): Rule.RuleFixer => ({
  insertTextAfter: (syntaxElement, text): Rule.Fix => {
    const [, endOffset] = syntaxElement.range ?? [0, 0];

    return { range: [endOffset, endOffset], text };
  },
  insertTextAfterRange: (range, text): Rule.Fix => ({ range, text }),
  insertTextBefore: (syntaxElement, text): Rule.Fix => {
    const [startOffset] = syntaxElement.range ?? [0, 0];

    return { range: [startOffset, startOffset], text };
  },
  insertTextBeforeRange: (range, text): Rule.Fix => ({ range, text }),
  remove: (syntaxElement): Rule.Fix => ({
    range: syntaxElement.range ?? [0, 0],
    text: "",
  }),
  removeRange: (range): Rule.Fix => ({ range, text: "" }),
  replaceText: (syntaxElement, text): Rule.Fix => ({
    range: syntaxElement.range ?? [0, 0],
    text,
  }),
  replaceTextRange: (range, text): Rule.Fix => ({ range, text }),
});

/**
 * Checks isFixIterable.
 * @param fixResult Input fixResult value.
 * @returns Return value output.
 * @example
 * ```typescript
 * isFixIterable();
 * ```
 */
const isFixIterable = (fixResult: FixResult): fixResult is Iterable<Rule.Fix> =>
  Object.hasOwn(fixResult, Symbol.iterator);

/**
 * Gets getFixText.
 * @param fixResult Input fixResult value.
 * @returns Return value output.
 * @example
 * ```typescript
 * getFixText();
 * ```
 */
export const getFixText = (fixResult?: FixResult): string | undefined => {
  if (fixResult === void 0) {
    return void 0;
  }
  return isFixIterable(fixResult) ? [...fixResult][0]?.text : fixResult.text;
};

/**
 * Gets getFixes.
 * @param reports Input reports value.
 * @returns Return value output.
 * @example
 * ```typescript
 * getFixes();
 * ```
 */
export const getFixes = (reports: FixReportEntry[]): Rule.Fix[] => {
  const fixer = createFixer();
  const fixes: Rule.Fix[] = [];

  for (const report of reports) {
    const fixResult = report.fix?.(fixer) ?? void 0;

    if (fixResult !== void 0) {
      if (isFixIterable(fixResult)) {
        fixes.push(...fixResult);
      } else {
        fixes.push(fixResult);
      }
    }
  }

  return fixes;
};

/**
 * Applies applyFixes.
 * @param sourceText Input sourceText value.
 * @param fixes Input fixes value.
 * @returns Return value output.
 * @example
 * ```typescript
 * applyFixes();
 * ```
 */
export const applyFixes = (sourceText: string, fixes: Rule.Fix[]): string => {
  const sorted = fixes.toSorted(
    (left, right) => right.range[0] - left.range[0],
  );

  let output = sourceText;

  for (const fix of sorted) {
    output = [
      output.slice(0, fix.range[0]),
      fix.text,
      output.slice(fix.range[1]),
    ].join("");
  }

  return output;
};
