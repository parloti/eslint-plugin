import { describe, expect, it } from "vitest";

import {
  getFlattenedSections,
  getLineStartRange,
  getPhaseBoundaryComments,
  getSectionPhases,
  getSupportedTestCall,
} from "./analyzer.analysis.helpers";

/**
 * Gets indentation at an offset.
 * @param sourceText Input sourceText value.
 * @param offset Input offset value.
 * @returns Return value output.
 * @example
 * ```typescript
 * getIndentationAtOffset(sourceText, 4);
 * ```
 */
function getIndentationAtOffset(sourceText: string, offset: number): string {
  const lineStart = sourceText.lastIndexOf("\n", Math.max(0, offset - 1)) + 1;
  const linePrefix = sourceText.slice(lineStart, offset);
  const trimmedPrefix = linePrefix.trimStart();

  return linePrefix.slice(0, linePrefix.length - trimmedPrefix.length);
}

/** Blank comment text used by the section-phase parsing test. */
const blankCommentText = " ".repeat(3);

describe("aAA analyzer analysis helpers", () => {
  it("parses only valid AAA section comments", () => {
    // Arrange
    const invalidComment = "Arrange & Cleanup";
    const validComment = "Arrange & Assert";

    // Act
    const actual = {
      blank: getSectionPhases(blankCommentText),
      invalid: getSectionPhases(invalidComment),
      valid: getSectionPhases(validComment),
    };

    // Assert
    expect(actual.blank).toStrictEqual([]);
    expect(actual.invalid).toStrictEqual([]);
    expect(actual.valid).toStrictEqual(["Arrange", "Assert"]);
  });

  it("filters phase-boundary comments and resolves trailing line starts", () => {
    // Arrange
    const analysis = {
      sectionComments: [
        { phases: ["Arrange"] },
        { phases: ["Act"] },
        { phases: ["Arrange", "Assert"] },
      ],
    } as never;
    const sourceText = "const first = 1;\nconst second = 2;";

    // Act
    const actual = {
      boundaryComments: getPhaseBoundaryComments(analysis),
      lineStartRange: getLineStartRange(sourceText, 99),
    };

    // Assert
    expect(actual.boundaryComments).toHaveLength(2);
    expect(actual.lineStartRange).toStrictEqual([
      sourceText.length,
      sourceText.length,
    ]);
  });

  it("flattens section comments and resolves indentation", () => {
    // Arrange
    const analysis = {
      sectionComments: [
        { comment: { id: 1 }, phases: ["Arrange", "Act"] },
        { comment: { id: 2 }, phases: ["Assert"] },
      ],
    } as never;
    const sourceText = "function demo() {\n    run();\n}";

    // Act
    const actual = {
      flattened: getFlattenedSections(analysis),
      indentation: getIndentationAtOffset(
        sourceText,
        sourceText.indexOf("run"),
      ),
    };

    // Assert
    expect(actual.flattened).toStrictEqual([
      { comment: { id: 1 }, phase: "Arrange" },
      { comment: { id: 1 }, phase: "Act" },
      { comment: { id: 2 }, phase: "Assert" },
    ]);
    expect(actual.indentation).toBe(" ".repeat(4));
  });

  it("rejects test calls without a supported callback block", () => {
    // Arrange
    const calls = [
      {
        arguments: [],
        callee: { name: "it", type: "Identifier" },
        type: "CallExpression",
      },
      {
        arguments: [
          {
            argument: { name: "callback", type: "Identifier" },
            type: "SpreadElement",
          },
        ],
        callee: { name: "test", type: "Identifier" },
        type: "CallExpression",
      },
      {
        arguments: [
          {
            body: { name: "value", type: "Identifier" },
            type: "ArrowFunctionExpression",
          },
        ],
        callee: { name: "it", type: "Identifier" },
        type: "CallExpression",
      },
      {
        arguments: [
          {
            body: { body: [], type: "BlockStatement" },
            params: [],
            type: "FunctionExpression",
          },
        ],
        callee: { name: "test", type: "Identifier" },
        type: "CallExpression",
      },
    ] as never[];

    // Act
    const actual = calls.map((call) => getSupportedTestCall(call));

    // Assert
    expect(actual[0]).toBeUndefined();
    expect(actual[1]).toBeUndefined();
    expect(actual[2]).toBeUndefined();
    expect(actual[3]?.callback.type).toBe("FunctionExpression");
  });

  it("rejects test calls rooted at super", () => {
    // Arrange
    const call = {
      arguments: [],
      callee: {
        object: { type: "Super" },
        property: { name: "test", type: "Identifier" },
        type: "MemberExpression",
      },
      type: "CallExpression",
    } as never;

    // Act
    const actual = getSupportedTestCall(call);

    // Assert
    expect(actual).toBeUndefined();
  });
});
