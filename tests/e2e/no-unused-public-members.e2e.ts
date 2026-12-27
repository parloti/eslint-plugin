import { afterAll, describe, expect, it } from "vitest";

import {
  createFixtureLintRunner,
  createTemporaryFixtureManager,
} from "../support";

describe("no-unused-public-members e2e", () => {
  const fixtureManager = createTemporaryFixtureManager();
  const runFixtureLint = createFixtureLintRunner(fixtureManager);

  afterAll(() => {
    fixtureManager.cleanupTemporaryDirectories();
  });

  it("reports unused public class methods and fields but ignores private members", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts":
          "export class Feature {\n  unusedMethod(): void {}\n  unusedField = 1;\n  private hiddenMethod(): void {}\n  protected hiddenField = 2;\n}",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual(["unusedPublicMember", "unusedPublicMember"]);
  });

  it("checks direct interface and object-type members", async () => {
    // Arrange
    const run = {
      files: {
        "src/consumer.ts":
          'import type { FeatureContract, FeatureShape } from "./feature";\ndeclare const contract: FeatureContract;\ndeclare const shape: FeatureShape;\nvoid contract.used;\ncontract.run();\nvoid shape.enabled;\nshape.reset();',
        "src/feature.ts":
          "export interface FeatureContract {\n  used: string;\n  unused: number;\n  run(): void;\n  unusedRun(): void;\n}\nexport type FeatureShape = {\n  enabled: boolean;\n  legacy: boolean;\n  reset(): void;\n  unusedReset(): void;\n};",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual([
      "unusedPublicMember",
      "unusedPublicMember",
      "unusedPublicMember",
      "unusedPublicMember",
    ]);
  });

  it("counts same-file and cross-file production references", async () => {
    // Arrange
    const run = {
      files: {
        "src/consumer.ts":
          'import { Feature } from "./feature";\nnew Feature().usedElsewhere();',
        "src/feature.ts":
          "export class Feature {\n  usedLocally(): void {}\n  usedElsewhere(): void {}\n}\nnew Feature().usedLocally();",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual([]);
  });

  it("counts property references through destructuring and indexed access", async () => {
    // Arrange
    const run = {
      files: {
        "src/consumer.ts":
          'import { Feature } from "./feature";\nconst { selected } = new Feature();\ntype Indexed = Feature["indexed"];\nvoid selected;\ndeclare const indexed: Indexed;\nvoid indexed;',
        "src/feature.ts":
          "export class Feature {\n  selected = 1;\n  indexed = 2;\n}",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual([]);
  });

  it("does not treat test-only calls as production use", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.spec.ts":
          'import { Feature } from "./feature";\nnew Feature().tested();',
        "src/feature.ts": "export class Feature { tested(): void {} }",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual(["unusedPublicMember"]);
  });

  it("exempts hosts re-exported through a configured public API barrel", async () => {
    // Arrange
    const run = {
      files: {
        "src/barrel.ts": 'export { Feature } from "./feature";',
        "src/feature.ts": "export class Feature { downstreamOnly(): void {} }",
        "src/index.ts": 'export { Feature } from "./barrel";',
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual([]);
  });

  it("exempts hosts declared directly in public API files", async () => {
    // Arrange
    const run = {
      files: {
        "src/index.ts":
          "export class PublicService { downstreamOnly(): void {} }",
      },
      targetRelativePath: "src/index.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual([]);
  });

  it("does not treat test helper exports as production public API", async () => {
    // Arrange
    const run = {
      files: {
        "src/__tests__/index.ts": 'export { Fixture } from "../feature";',
        "src/feature.ts": "export class Fixture { testUtility(): void {} }",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual(["unusedPublicMember"]);
  });

  it("counts own fields consumed by object spreads and standard JSON serialization", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts":
          "export class Feature {\n  serialized = 1;\n  copied = 2;\n  unused = 3;\n  method(): void {}\n}\nconst feature = new Feature();\nvoid JSON.stringify(feature);\nvoid { ...feature };",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual(["unusedPublicMember"]);
  });

  it("traces a factory result through local serialization", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts":
          "export const feature = { selected: 1, other: 2 };\nfunction createFeature() { return feature; }\nfunction serialize(value: typeof feature): string {\n  return JSON.stringify(value);\n}\nvoid serialize(createFeature());",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual([]);
  });

  it("counts all members forwarded into an opaque request body", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts":
          "export interface Payload {\n  id: string;\n  detail: string;\n}\ndeclare const client: { request(options: { body: unknown }): void };\nexport function send(payload: Payload): void {\n  client.request({ body: payload });\n}",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual([]);
  });
});
