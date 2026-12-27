import { describe, expect, it } from "vitest";

import { runMemberFixtureLint, withTemporaryProject } from "../../../__tests__";
import { analyzeMemberReferenceShapes } from "./__tests__";

describe("no-unused-public-members structural references", () => {
  it("resolves member references from variable and parameter destructuring and keyof access", () => {
    // Arrange & Act
    const actual = withTemporaryProject(
      "member-reference-shapes-",
      {
        "src/consumer.ts":
          'import type { Feature } from "./feature";\ndeclare const feature: Feature;\nconst { value } = feature;\nconst { "value": renamed } = feature;\nfunction consume({ value }: Feature): void { void value; }\ntype Indexed = Feature[keyof Feature];\ntype GenericIndexed<K extends keyof Feature> = Feature[K];\ntype CycleIndexed<K extends keyof Feature> = Feature[K];\ntype NumericIndexed = Feature[number];\nconst key = \'value\';',
        "src/feature.ts":
          "export interface Feature { value: number; unused: string }",
      },
      analyzeMemberReferenceShapes,
    );

    // Assert
    expect(actual).toStrictEqual({
      computedOtherNode: false,
      cyclicIndexed: false,
      genericIndexed: true,
      genericIndexedShape: true,
      indexed: true,
      literalStructuralRead: true,
      numericIndexed: false,
      parameterStructuralRead: true,
      sameSymbol: true,
      unrelatedStructuralRead: false,
      variableStructuralRead: true,
    });
  });

  it("recognizes dynamic string lookups of the same typed registry", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts":
          "export const registry: Readonly<Record<string, number>> = { first: 1, second: 2 };\ndeclare const key: string;\nvoid registry[key];\nexport const unrelated = { unused: 1 };",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("keeps unrelated registry entries and excluded literal keys reportable", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts":
          "export const unusedRegistry: Record<string, number> = { unused: 1 };\ndeclare const otherRegistry: Record<string, number>;\ndeclare const key: string;\nvoid otherRegistry[key];\nexport const selected = { read: 1, unused: 2 };\nvoid selected['read'];\nexport const stringKeys = { unused: 1 };\ndeclare const index: number;\nvoid stringKeys[index];",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual([
      "unusedPublicMember",
      "unusedPublicMember",
      "unusedPublicMember",
    ]);
  });

  it("resolves imported registry aliases without confusing a different registry", async () => {
    // Arrange
    const run = {
      files: {
        "src/consumer.ts":
          "import { registry as entries } from './feature';\ndeclare const key: string;\nvoid entries[key];",
        "src/feature.ts":
          "export const registry: Record<string, number> = { used: 1 };\nexport const unused: Record<string, number> = { dead: 2 };",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("recognizes lifecycle calls through smaller structural contracts", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts":
          "export class Service {\n  private state = true;\n  onDestroy(): void {}\n  unused(): void {}\n}\ninterface OnDestroy { onDestroy(): void }\ndeclare const instance: OnDestroy;\ninstance.onDestroy();\nexport class Incompatible { onDestroy(required: number): void {} }",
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

  it("recognizes renamed and optional fields destructured by a for-of loop", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts":
          "interface Result { signal: string; intent?: number; unused: boolean }\ndeclare const results: readonly Result[];\nfor (const { signal: renamed, intent = 0 } of results) { void renamed; void intent; }\nexport const unrelated = { signal: 'unused', intent: 1 };",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual([
      "unusedPublicMember",
      "unusedPublicMember",
      "unusedPublicMember",
    ]);
  });

  it("recognizes for-await destructuring from an async iterable", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts":
          "interface Result { value: string; unused: boolean }\ndeclare const results: AsyncIterable<Result>;\nexport async function consume() {\n  for await (const { value } of results) { void value; }\n}",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("does not mistake nested destructuring bindings for unrelated direct member references", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts":
          "export const unrelated = { selected: 1 };\nconst source = { nested: { selected: 2 } };\nconst { nested: { selected } } = source;\nvoid selected;",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("recognizes generic indexed access types over protocol maps", async () => {
    // Arrange
    const run = {
      files: {
        "src/consumer.ts":
          'import type { ResponseMap } from "./feature";\ninterface RequestMap {\n  registerEvent: void;\n  release: void;\n  unregisterEvent: void;\n}\nexport type Read<K extends keyof RequestMap> = ResponseMap[K];',
        "src/feature.ts":
          "export interface ResponseMap {\n  registerEvent: void;\n  release: void;\n  unregisterEvent: void;\n}\nexport interface Other { unused: number }",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });
});
