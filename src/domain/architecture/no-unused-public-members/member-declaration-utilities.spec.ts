import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import { withTemporaryProject } from "../../../__tests__";
import { collectPublicMembers } from "./member-declaration-utilities";

describe("public member declaration collection", () => {
  it("returns early for source text without member host declarations", () => {
    // Arrange & Act
    const actual = withTemporaryProject(
      "member-declaration-no-host-",
      { "src/feature.ts": "export const feature = { value: 1 };" },
      (_, program, resolvePath) => {
        const source = program.getSourceFile(resolvePath("src/feature.ts"));
        if (source === void 0) {
          throw new Error("Missing no-host declaration fixture");
        }
        return collectPublicMembers(source, program.getTypeChecker(), {
          tsNodeToESTreeNodeMap: new Map(),
        } as never);
      },
    );

    // Assert
    expect(actual).toStrictEqual([]);
  });

  it("falls back to the host type when direct symbol lookup is unavailable", () => {
    // Arrange & Act
    const actual = withTemporaryProject(
      "member-declaration-type-fallback-",
      { "src/feature.ts": "export class Feature { value = 1; }" },
      (_, program, resolvePath) => {
        const source = program.getSourceFile(resolvePath("src/feature.ts"));
        const host = source?.statements[0];
        const member =
          host !== void 0 && ts.isClassDeclaration(host)
            ? host.members[0]
            : undefined;
        const name =
          member !== void 0 && ts.isPropertyDeclaration(member)
            ? member.name
            : undefined;
        if (source === void 0 || name === void 0) {
          throw new Error("Missing declaration fallback fixture");
        }

        const checker = program.getTypeChecker();
        vi.spyOn(checker, "getSymbolAtLocation").mockReturnValue(void 0);
        const members = collectPublicMembers(source, checker, {
          tsNodeToESTreeNodeMap: new Map([[name, { type: "Identifier" }]]),
        } as never);
        return members.map((candidate) => candidate.memberName);
      },
    );

    // Assert
    expect(actual).toStrictEqual(["value"]);
  });
});
