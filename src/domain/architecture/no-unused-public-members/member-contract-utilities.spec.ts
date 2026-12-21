import { describe, expect, it } from "vitest";

import { runMemberFixtureLint } from "../../../__tests__";

describe("no-unused-public-members implemented contracts", () => {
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
