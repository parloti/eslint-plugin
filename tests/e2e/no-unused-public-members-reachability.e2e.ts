import { afterAll, describe, expect, it } from "vitest";

import {
  createFixtureLintRunner,
  createTemporaryFixtureManager,
} from "../support";

describe("no-unused-public-members reachability e2e", () => {
  const fixtureManager = createTemporaryFixtureManager();
  const runFixtureLint = createFixtureLintRunner(fixtureManager);

  afterAll(() => {
    fixtureManager.cleanupTemporaryDirectories();
  });

  it("traces nested values through opaque contracts and local serializers", async () => {
    // Arrange
    const run = {
      files: {
        "src/consumer.ts":
          'import { metrics, payload, ignored } from "./feature";\ninterface Publisher {\n  publish(event: { payload: unknown }): void;\n  json(body: unknown): void;\n  ignore(value: unknown): void;\n  request(method: string, url: string, options: { body?: any }): void;\n}\ndeclare const publisher: Publisher;\npublisher.publish({ payload: metrics });\npublisher.json([metrics]);\npublisher.request("POST", "/", { body: payload });\npublisher.ignore(ignored);\nfunction sendResult(message: { payload: unknown }): void {\n  const { payload: nested, ...rest } = message;\n  const envelope = { ...rest, payload: nested };\n  void JSON.stringify(envelope);\n}\nsendResult({ payload });\nfunction ignore(message: { payload: unknown }): void {\n  void message;\n  void JSON.stringify({ unrelated: true });\n}\nignore({ payload: ignored });',
        "src/feature.ts":
          'export const metrics = { winCount: 1, winRate: 0.5 };\nexport const payload = { accountId: "demo", status: "accepted" };\nexport const ignored = { dead: true };',
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual(["unusedPublicMember"]);
  });

  it("exposes only members reachable through a nested public API type", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts":
          "export class Feature {\n  listed(): void {}\n  unlisted(): void {}\n}",
        "src/index.ts":
          'import type { Feature } from "./feature";\nexport declare const api: { nested: Pick<Feature, "listed"> };',
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual(["unusedPublicMember"]);
  });

  it("counts parameter and destructured references to typed members", async () => {
    // Arrange
    const run = {
      files: {
        "src/consumer.ts":
          'import type { Feature } from "./feature";\ndeclare const feature: Feature;\nconst { selected } = feature;\nfunction read({ indexed }: Feature): string { return indexed; }\nvoid selected;\nvoid read(feature);',
        "src/feature.ts":
          "export interface Feature {\n  selected: string;\n  indexed: string;\n  unused: string;\n}",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual(["unusedPublicMember"]);
  });

  it("recognizes literal and keyof computed member reads", async () => {
    // Arrange
    const run = {
      files: {
        "src/consumer.ts":
          'import { service } from "./feature";\nconst selectedKey: "selected" = "selected";\nservice[selectedKey]();\ntype ServiceKey = keyof typeof service;\nconst indexedKey: ServiceKey = "indexed";\nvoid service[indexedKey];',
        "src/feature.ts":
          "export const service = {\n  selected(): void {},\n  indexed: 1,\n  unused(): void {},\n};",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual(["unusedPublicMember"]);
  });

  it("traces imported values through local calls into an HTTP request body", async () => {
    // Arrange
    const run = {
      files: {
        "src/consumer.ts":
          'import { http } from "http-client";\nimport { ignored, payload } from "./feature";\nfunction sendRequest(body: unknown): void {\n  http.request("POST", "/", { body });\n}\nfunction createAccount(input: { label: string }): void {\n  sendRequest(input);\n}\nfunction storeCreateAccount(input: { label: string }): void {\n  createAccount(input);\n}\nstoreCreateAccount(payload);\nfunction ignore(input: { dead: boolean }): void { void input; }\nignore(ignored);',
        "src/feature.ts":
          "export const payload = { label: 'demo' };\nexport const ignored = { dead: true };",
        "src/http.d.ts":
          'declare module "http-client" {\n  export interface HttpClient {\n    request(method: string, url: string, options: { body?: any }): void;\n  }\n  export const http: HttpClient;\n}',
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual(["unusedPublicMember"]);
  });

  it("counts structurally compatible and string-key property reads", async () => {
    // Arrange
    const run = {
      files: {
        "src/consumer.ts":
          'import { Feature } from "./feature";\nfunction read(value: { selected: number }): number {\n  return value.selected;\n}\nconst feature = new Feature();\nvoid read(feature);\nvoid feature["selected"];',
        "src/feature.ts":
          "export class Feature {\n  selected = 1;\n  unused = 2;\n}",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual(["unusedPublicMember"]);
  });

  it("reports files outside the configured public API scope", async () => {
    // Arrange
    const run = {
      files: { "src/feature.ts": "export class Feature { unused(): void {} }" },
      ruleOptions: [{ publicApiFiles: ["missing-api.ts"] }],
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual(["invalidPublicApiFiles"]);
  });

  it("recognizes dynamic string lookups on the same exported registry", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts":
          "export const registry: Readonly<Record<string, number>> = { first: 1, second: 2 };\ndeclare const key: string;\nvoid registry[key];\nexport const unrelated = { unused: 1 };",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual(["unusedPublicMember"]);
  });

  it("recognizes optional destructured members inside for-of loops", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts":
          "interface Result { signal: string; intent?: number; unused: boolean }\ndeclare const results: readonly Result[];\nfor (const { signal: renamed, intent = 0 } of results) {\n  void renamed;\n  void intent;\n}\nexport const unrelated = { signal: 'unused', intent: 1 };",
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
    ]);
  });

  it("matches members referenced through a smaller lifecycle contract", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts":
          "export class Service {\n  private state = true;\n  onDestroy(): void {}\n  unused(): void {}\n}\ninterface OnDestroy { onDestroy(): void }\ndeclare const instance: OnDestroy;\ninstance.onDestroy();\nexport class Incompatible { onDestroy(required: number): void {} }",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual(["unusedPublicMember", "unusedPublicMember"]);
  });
});
