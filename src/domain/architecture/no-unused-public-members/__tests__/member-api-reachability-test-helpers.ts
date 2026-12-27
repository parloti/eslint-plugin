import type ts from "typescript";

import { vi } from "vitest";

import { canSourceReachMember } from "../member-api-reachability-utilities";

/**
 * Evaluates source reachability when the cache iterator exposes no keys.
 * @param _temporaryRoot Temporary project directory.
 * @param program Fixture TypeScript program.
 * @param resolvePath Resolves fixture relative paths.
 * @returns Reachability results for each root source.
 * @example
 * ```typescript
 * const result = withTemporaryProject(prefix, files, evaluateEmptyCacheReachability);
 * ```
 */
export const evaluateEmptyCacheReachability = (
  _temporaryRoot: string,
  program: ts.Program,
  resolvePath: (relativePath: string) => string,
): boolean[] => {
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(
    resolvePath("src/feature.ts"),
  ) as unknown as ts.SourceFile;
  const declaration = source.statements[0] as unknown as ts.Statement;
  const member = checker.getPropertyOfType(
    checker.getTypeAtLocation(declaration),
    "value",
  ) as unknown as ts.Symbol;
  const roots = program
    .getSourceFiles()
    .filter((root) => /root\d+\.ts$/u.test(root.fileName));
  const keys = vi
    .spyOn(Map.prototype, "keys")
    .mockImplementation(() => [][Symbol.iterator]() as MapIterator<unknown>);

  try {
    return roots.map((root) => canSourceReachMember(root, member, program));
  } finally {
    keys.mockRestore();
  }
};
