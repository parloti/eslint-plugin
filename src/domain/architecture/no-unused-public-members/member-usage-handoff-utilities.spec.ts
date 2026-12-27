import ts from "typescript";
import { describe, expect, it } from "vitest";

import type { PublicMember } from "./member-declaration-utilities";

import { runMemberFixtureLint, withTemporaryProject } from "../../../__tests__";
import { isObjectContractHandoff } from "./member-usage-handoff-utilities";

describe("no-unused-public-members value handoffs", () => {
  it("recognizes opaque method contracts and ignores uncontextualized objects", () => {
    // Arrange & Act
    const actual = withTemporaryProject(
      "member-opaque-method-contract-",
      {
        "src/consumer.ts":
          'import type { Feature } from "./feature";\ninterface Publisher { publish(event: { payload: unknown }): void }\ndeclare const publisher: Publisher;\ndeclare const feature: Feature;\npublisher.publish({ payload: feature });\nconst untyped = { payload: feature };',
        "src/feature.ts":
          "export interface Feature { value: number; unused: string }",
      },
      (_, program, resolvePath) => {
        const checker = program.getTypeChecker();
        const featureSource = program.getSourceFile(
          resolvePath("src/feature.ts"),
        );
        const consumer = program.getSourceFile(resolvePath("src/consumer.ts"));
        const host = featureSource?.statements.find((statement) =>
          ts.isInterfaceDeclaration(statement),
        );
        if (host === void 0 || consumer === void 0) {
          throw new Error("Missing opaque method fixture");
        }
        const memberSymbol = checker.getPropertyOfType(
          checker.getTypeAtLocation(host),
          "value",
        );
        const memberDeclaration = memberSymbol?.valueDeclaration;
        if (memberSymbol === void 0 || memberDeclaration === void 0) {
          throw new Error("Missing opaque method member");
        }
        const member: PublicMember = {
          declaration: memberDeclaration,
          hostDeclaration: host,
          hostName: "Feature",
          hostSymbol: checker.getSymbolAtLocation(host.name),
          memberName: "value",
          memberSymbol,
          reportNode: {} as never,
        };
        const properties: ts.PropertyAssignment[] = [];
        const visit = (node: ts.Node): void => {
          if (
            ts.isPropertyAssignment(node) &&
            node.name.getText() === "payload"
          ) {
            properties.push(node);
          }
          ts.forEachChild(node, visit);
        };
        visit(consumer);
        const scope = { sourceFiles: new Set(program.getSourceFiles()) };

        return properties.map((property) =>
          isObjectContractHandoff(property, checker, member, scope as never),
        );
      },
    );

    // Assert
    expect(actual).toStrictEqual([true, false]);
  });

  it("terminates recursive forwarding and recognizes a shorthand request body", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts":
          "interface Client { request(options: { body: unknown }): void }\ndeclare const client: Client;\nexport const sent = { field: 1 };\nexport const unsent = { field: 2 };\nfunction transmit(body: unknown): void { client.request({ body }); }\nfunction cycle(value: unknown): void { cycle(value); }\ntransmit(sent);\ncycle(unsent);",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("recognizes nested values sent through opaque contracts and local serializers", async () => {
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
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("recognizes values forwarded through local calls to HTTP request bodies", async () => {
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
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("recognizes values serialized after multiple local forwarding calls", async () => {
    // Arrange
    const run = {
      files: {
        "src/consumer.ts":
          'import { ignored, payload } from "./feature";\nfunction serialize(message: { payload: unknown }): void {\n  const envelope = { ...message };\n  void JSON.stringify(envelope);\n}\nfunction sendPending(input: { payload: unknown }): void {\n  serialize(input);\n}\nfunction sendCommand(input: { payload: unknown }): void {\n  sendPending(input);\n}\nsendCommand({ payload });\nfunction discard(input: { payload: unknown }): void { void input; }\ndiscard({ payload: ignored });',
        "src/feature.ts":
          "export const payload = { InstrumentID: 1, PositionID: 2 };\nexport const ignored = { unused: true };",
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("recognizes local request bodies passed to class method declarations", async () => {
    // Arrange
    const run = {
      files: {
        "src/consumer.ts":
          'import { http } from "http-client";\nimport { ignored, payload } from "./feature";\nfunction run(callback: () => void): void {\n  callback();\n}\nfunction sendRequest(body: unknown): void {\n  http.request("POST", "/", { body });\n}\nfunction createAccount(input: { label: string }): void {\n  run(() => sendRequest(input));\n}\ncreateAccount(payload);\nfunction ignore(input: { dead: boolean }): void { void input; }\nignore(ignored);',
        "src/feature.ts":
          "export const payload = { label: 'demo' };\nexport const ignored = { dead: true };",
        "src/http.d.ts":
          'declare module "http-client" {\n  export abstract class HttpClient {\n    request(method: string, url: string, options: { body?: unknown } | undefined): void;\n  }\n  export const http: HttpClient;\n}',
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual(["unusedPublicMember"]);
  });

  it("recognizes typed view members sent through local response methods", async () => {
    // Arrange
    const run = {
      files: {
        "src/index.ts": [
          'export type { Execution, View } from "./view-types";',
        ].join("\n"),
        "src/registry.ts":
          'import type { View } from "./index";\nexport interface Registry { list(): readonly View[] | undefined }',
        "src/response.ts":
          "import type { Registry } from \"./registry\";\ninterface HttpResponse { status(code: number): HttpResponse; json: (value: unknown) => void }\ndeclare const registry: Registry;\ndeclare const response: HttpResponse;\nconst views = registry.list();\nif (views === undefined) throw new Error('missing');\nresponse.status(200).json(views);",
        "src/view-types.ts":
          "export interface Execution { orderId?: string; outcome?: string }\nexport interface View { createdAt: string; execution?: Execution }",
      },
      targetRelativePath: "src/view-types.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual([]);
  });

  it("terminates recursive searches without consuming method returns or nested function returns", async () => {
    // Arrange
    const run = {
      files: {
        "src/feature.ts":
          "interface Detail { value: string }\ninterface Recursive { next?: Recursive; build(): Detail }\ndeclare const recursive: Recursive;\nvoid JSON.stringify(recursive);\nexport const unused = { hidden: true };\nfunction factory(): object { function nested() { return unused; } return {}; }\nfunction cycle(): object { return cycle(); }\nvoid JSON.stringify(factory());\nvoid JSON.stringify(cycle());",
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
