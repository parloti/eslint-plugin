import ts from "typescript";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type * as AnalyzerModule from "../aaa";

import {
  activeCaptureStateHolder,
  createAnalysisModule,
  createCallStatement,
  createClassificationModule,
  createIdentifier,
  loadRule,
  runRule,
} from "./__tests__";

describe("require-act-result-capture rule", () => {
  beforeEach(() => {
    activeCaptureStateHolder.current = {
      analysis: void 0,
      capturableNodes: new Set(),
    };
    vi.doMock(
      import("../aaa"),
      (): typeof AnalyzerModule =>
        ({
          ...createAnalysisModule(),
          ...createClassificationModule(),
        }) as unknown as typeof AnalyzerModule,
    );
  });

  it("defines metadata and messages", async () => {
    // Arrange
    const expectedDescriptionFragment = "Act expressions";

    // Act
    const actual = await loadRule(void 0, new Set());

    // Assert
    expect(actual.requireActResultCaptureRule.meta?.messages).toHaveProperty(
      "captureActResult",
    );
    expect(
      actual.requireActResultCaptureRule.meta?.docs?.description?.includes(
        expectedDescriptionFragment,
      ) ?? false,
    ).toBe(true);
  });

  it("skips unsupported test blocks", async () => {
    // Arrange
    const expected: [] = [];

    // Act
    const actual = await runRule(void 0, new Set());

    // Assert
    expect(actual).toStrictEqual(expected);
  });

  it("reports only capturable Act statements that are not helper-driven", async () => {
    // Arrange
    const capturableStatement = createCallStatement({
      arguments: [],
      callee: createIdentifier("runFeature"),
      type: "CallExpression",
    });
    const contextReportStatement = createCallStatement({
      arguments: [],
      callee: {
        object: createIdentifier("context"),
        property: createIdentifier("report"),
        type: "MemberExpression",
      },
      type: "CallExpression",
    });
    const helperDrivenStatement = createCallStatement({
      arguments: [],
      callee: createIdentifier("runListener"),
      type: "CallExpression",
    });
    const ruleCreateStatement = createCallStatement({
      arguments: [],
      callee: {
        object: createIdentifier("customRule"),
        property: createIdentifier("create"),
        type: "MemberExpression",
      },
      type: "CallExpression",
    });
    const assertStatement = createCallStatement({
      arguments: [],
      callee: createIdentifier("assertLater"),
      type: "CallExpression",
    });
    const analysis = {
      statements: [
        { node: capturableStatement, phases: ["Act"] },
        { node: contextReportStatement, phases: ["Act"] },
        { node: helperDrivenStatement, phases: ["Act"] },
        { node: ruleCreateStatement, phases: ["Act"] },
        { node: assertStatement, phases: ["Act", "Assert"] },
      ],
    };
    const capturableNodes = new Set([
      assertStatement,
      capturableStatement,
      contextReportStatement,
      helperDrivenStatement,
      ruleCreateStatement,
    ]);

    // Act
    const actual = await runRule(analysis, capturableNodes);

    // Assert
    expect(actual).toStrictEqual([
      { messageId: "captureActResult", node: capturableStatement },
    ]);
  });

  it("does not report when statements are not capturable", async () => {
    // Arrange
    const nonExpressionStatement = { type: "VariableDeclaration" };
    const nonCallStatement = {
      expression: { type: "Identifier" },
      type: "ExpressionStatement",
    };
    const analysis = {
      statements: [
        { node: nonExpressionStatement, phases: ["Act"] },
        { node: nonCallStatement, phases: ["Act"] },
      ],
    };
    const capturableNodes = new Set();

    // Act
    const actual = await runRule(analysis, capturableNodes);

    // Assert
    expect(actual).toStrictEqual([]);
  });

  it("reports report-prefixed calls that are not in the helper allowlist", async () => {
    // Arrange
    const reportMetricsStatement = createCallStatement({
      arguments: [],
      callee: createIdentifier("reportMetrics"),
      type: "CallExpression",
    });
    const analysis = {
      statements: [{ node: reportMetricsStatement, phases: ["Act"] }],
    };
    const capturableNodes = new Set([reportMetricsStatement]);

    // Act
    const actual = await runRule(analysis, capturableNodes);

    // Assert
    expect(actual).toStrictEqual([
      { messageId: "captureActResult", node: reportMetricsStatement },
    ]);
  });

  it("does not report typed void calls or awaited expressions", async () => {
    // Arrange
    const directCall = createCallStatement({
      arguments: [],
      callee: createIdentifier("notify"),
      type: "CallExpression",
    });
    const awaitedCall = createCallStatement({
      argument: {
        arguments: [],
        callee: createIdentifier("notifyLater"),
        type: "CallExpression",
      },
      type: "AwaitExpression",
    });
    const analysis = {
      statements: [
        { node: directCall, phases: ["Act"] },
        { node: awaitedCall, phases: ["Act"] },
      ],
    };
    const reports: unknown[] = [];
    const voidType = { flags: ts.TypeFlags.Void };
    const resultType = { flags: ts.TypeFlags.Object };
    const directTypeNode = {};
    const awaitedTypeNode = {};
    const parserServices = {
      esTreeNodeToTSNodeMap: new Map([
        [awaitedCall.expression["argument"], awaitedTypeNode],
        [directCall.expression, directTypeNode],
      ]),
      program: {
        getTypeChecker: () => ({
          getAwaitedType: (type: unknown) =>
            type === resultType ? voidType : void 0,
          getTypeAtLocation: (node: unknown) =>
            node === directTypeNode ? voidType : resultType,
        }),
      },
      tsNodeToESTreeNodeMap: new Map(),
    };
    const context = {
      parserPath: "@typescript-eslint/parser",
      report: (descriptor: unknown): void => {
        reports.push(descriptor);
      },
      sourceCode: { parserServices },
    } as never;

    // Act
    const actual = await (async () => {
      const { requireActResultCaptureRule } = await loadRule(
        analysis,
        new Set([awaitedCall, directCall]),
      );
      return requireActResultCaptureRule
        .create(context)
        .CallExpression?.({ type: "CallExpression" } as never);
    })();

    // Assert
    expect(actual).toBeUndefined();
    expect(reports).toStrictEqual([]);
  });

  it("skips namespaced rule create calls", async () => {
    // Arrange
    const namespacedRuleCreateStatement = createCallStatement({
      arguments: [],
      callee: {
        object: {
          object: createIdentifier("testing"),
          property: createIdentifier("customRule"),
          type: "MemberExpression",
        },
        property: createIdentifier("create"),
        type: "MemberExpression",
      },
      type: "CallExpression",
    });
    const analysis = {
      statements: [{ node: namespacedRuleCreateStatement, phases: ["Act"] }],
    };
    const capturableNodes = new Set([namespacedRuleCreateStatement]);

    // Act
    const actual = await runRule(analysis, capturableNodes);

    // Assert
    expect(actual).toStrictEqual([]);
  });
});
