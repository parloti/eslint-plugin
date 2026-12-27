import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import type { PublicMember } from "./member-declaration-utilities";

import { withTemporaryProject } from "../../../__tests__";
import { getOptions } from "../no-unused-exports";
import { hasProductionReference } from "./member-usage-utilities";

describe("no-unused-public-members adapters", () => {
  it("checks adapters after TypeScript references do not find a usage", () => {
    // Arrange & Act
    const actual = withTemporaryProject(
      "member-usage-adapter-",
      { "src/feature.ts": "export interface Feature { unused: string }" },
      (root, program, resolvePath) => {
        const source = program.getSourceFile(resolvePath("src/feature.ts"));
        const host = source?.statements.find((statement) =>
          ts.isInterfaceDeclaration(statement),
        );
        if (source === void 0 || host === void 0) {
          throw new Error("Missing usage-adapter fixture");
        }
        const checker = program.getTypeChecker();
        const memberSymbol = checker.getPropertyOfType(
          checker.getTypeAtLocation(host),
          "unused",
        );
        const memberDeclaration = memberSymbol?.valueDeclaration;
        if (memberSymbol === void 0 || memberDeclaration === void 0) {
          throw new Error("Missing adapter member");
        }
        const member: PublicMember = {
          declaration: memberDeclaration,
          hostDeclaration: host,
          hostName: "Feature",
          hostSymbol: checker.getSymbolAtLocation(host.name),
          memberName: "unused",
          memberSymbol,
          reportNode: {} as never,
        };
        const adapter = vi.fn(() => true);

        const used = hasProductionReference(
          program,
          getOptions([]),
          root,
          member,
          { apiFiles: [], root, sourceFiles: new Set([source]) },
          [adapter],
        );
        return { adapterCalls: adapter.mock.calls.length, used };
      },
    );

    // Assert
    expect(actual).toStrictEqual({ adapterCalls: 1, used: true });
  });
});
