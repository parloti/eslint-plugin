import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import {
  createScopeLinter,
  runMemberFixtureLint,
  withTemporaryProject,
} from "../../../__tests__";

describe("no-unused-public-members implemented contracts", () => {
  it("reuses resolved contract symbols when linting the same declaration twice", () => {
    // Arrange & Act
    const actual = withTemporaryProject(
      "member-contract-cache-",
      {
        "src/feature.ts": [
          "interface Contract { satisfied(): void; }",
          "export class Feature implements Contract {",
          "  satisfied(): void {}",
          "  unused(): void {}",
          "}",
        ].join("\n"),
        "src/index.ts": "export { Feature } from './feature';",
      },
      (root, program, resolvePath) => {
        const source = program.getSourceFile(resolvePath("src/feature.ts"));
        const host = source?.statements.find((statement) =>
          ts.isClassDeclaration(statement),
        );
        const method = host?.members.find(
          (member) =>
            ts.isMethodDeclaration(member) &&
            ts.isIdentifier(member.name) &&
            member.name.text === "satisfied",
        );
        if (method === undefined || source === void 0) {
          throw new Error("Missing contract cache fixture");
        }

        const checker = program.getTypeChecker();
        const memberName = method.name;
        const getSymbolAtLocation = checker.getSymbolAtLocation.bind(checker);
        vi.spyOn(checker, "getSymbolAtLocation").mockImplementation((node) =>
          node === memberName ? undefined : getSymbolAtLocation(node),
        );
        const { config, linter } = createScopeLinter(root, program);
        return [
          linter.verify(source.text, config, resolvePath("src/feature.ts")),
          linter.verify(source.text, config, resolvePath("src/feature.ts")),
        ].map((messages) => messages.map((message) => message.messageId));
      },
    );

    // Assert
    expect(actual).toStrictEqual([
      ["unusedPublicMember"],
      ["unusedPublicMember"],
    ]);
  });

  it("exempts members that satisfy contracts declared outside the analysis scope", async () => {
    // Arrange
    const run = {
      files: {
        "shared/lifecycle.ts": [
          "export interface OnDestroy {",
          "  onDestroy(): void;",
          "}",
        ].join("\n"),
        "src/feature.ts": [
          'import type { OnDestroy } from "../shared/lifecycle";',
          "export class Feature implements OnDestroy {",
          "  onDestroy(): void {}",
          "  unused(): void {}",
          "}",
        ].join("\n"),
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("exempts interface members that satisfy contracts declared outside the analysis scope", async () => {
    // Arrange
    const run = {
      files: {
        "shared/lifecycle.ts": [
          "export interface OnDestroy {",
          "  onDestroy(): void;",
          "}",
        ].join("\n"),
        "src/feature.ts": [
          'import type { OnDestroy } from "../shared/lifecycle";',
          "export interface Feature extends OnDestroy {",
          "  onDestroy(): void;",
          "  unused(): void;",
          "}",
        ].join("\n"),
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("reports members absent from implemented contracts", async () => {
    // Arrange
    const run = {
      files: {
        "shared/contract.ts": [
          "export interface Contract {",
          "  satisfied(): void;",
          "}",
        ].join("\n"),
        "src/feature.ts": [
          'import type { Contract } from "../shared/contract";',
          "export class Feature implements Contract {",
          "  satisfied(): void {}",
          "  unused(): void {}",
          "}",
        ].join("\n"),
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("reports members satisfied only through declaration-less contract symbols", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts": [
          "export class Feature implements Record<'satisfied', () => void> {",
          "  satisfied(): void {}",
          "  unused(): void {}",
          "}",
        ].join("\n"),
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual([
      "unusedPublicMember",
      "unusedPublicMember",
    ]);
  });
});
