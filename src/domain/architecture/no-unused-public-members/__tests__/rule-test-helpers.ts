import { vi } from "vitest";

/**
 * Runs the listener with member analysis failing and captures the thrown error.
 * @param analysisError Error thrown by member analysis.
 * @param projectRoot Project root used by mocked utilities.
 * @param filename Linted filename used by event context.
 * @returns Captured thrown error or undefined.
 * @example
 * ```typescript
 * const error = await captureMemberAnalysisError(new Error("boom"), "/tmp", "/tmp/src/feature.ts");
 * void error;
 * ```
 */
export const captureMemberAnalysisError = async (
  analysisError: Error,
  projectRoot: string,
  filename: string,
): Promise<unknown> => {
  vi.resetModules();
  vi.doMock("../member-utilities", () => ({
    collectUnusedPublicMembers: () => {
      throw analysisError;
    },
    getProgramSourceFile: () => ({}),
    getProjectRoot: () => projectRoot,
  }));
  try {
    const { createNoUnusedPublicMembersListener } = await import("../rule");
    const listener = createNoUnusedPublicMembersListener()({
      filename,
      options: [],
      parserPath: "@typescript-eslint/parser",
      sourceCode: {
        parserServices: {
          esTreeNodeToTSNodeMap: new Map(),
          program: {},
          tsNodeToESTreeNodeMap: new Map(),
        },
      },
    } as never);
    listener.Program?.({} as never);
    return void 0;
  } catch (error: unknown) {
    return error;
  } finally {
    vi.doUnmock("../member-utilities");
    vi.resetModules();
  }
};
