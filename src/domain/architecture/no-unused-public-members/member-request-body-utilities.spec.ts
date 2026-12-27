import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import { withTemporaryProject } from "../../../__tests__";
import { isOpaqueRequestBodyHandoff } from "./member-request-body-utilities";

describe("opaque request body handoffs", () => {
  it("requires an unknown body property that references the traced parameter", () => {
    // Arrange & Act
    const actual = withTemporaryProject(
      "member-request-body-handoff-",
      {
        "src/consumer.ts": [
          "type RequestOptions = { body?: unknown; headers?: unknown };",
          "type HeaderOptions = { headers?: unknown };",
          "type TextRequestOptions = { body?: string };",
          "declare const client: { request(options: RequestOptions): void };",
          "declare const headerClient: { request(options: HeaderOptions): void };",
          "declare const textClient: { request(options: TextRequestOptions): void };",
          "declare const genericClient: { request<T>(options: T): void };",
          "function send(value: unknown): void {",
          "  client.request({ headers: value });",
          "  client.request({ body: 'unrelated' });",
          "  client.request({ body: value });",
          "  headerClient.request({ body: value });",
          "  textClient.request({ body: value as string });",
          "  genericClient.request({ body: value });",
          "}",
        ].join("\n"),
      },
      (_, program, resolvePath) => {
        const source = program.getSourceFile(resolvePath("src/consumer.ts"));
        const declaration = source?.statements.find((statement) =>
          ts.isFunctionDeclaration(statement),
        );
        const parameter = declaration?.parameters[0];
        const parameterSymbol =
          parameter?.name === undefined
            ? undefined
            : program.getTypeChecker().getSymbolAtLocation(parameter.name);
        if (source === void 0 || parameterSymbol === void 0) {
          throw new Error("Missing request body fixture");
        }

        const calls: ts.CallExpression[] = [];
        const visit = (node: ts.Node): void => {
          if (
            ts.isCallExpression(node) &&
            ts.isPropertyAccessExpression(node.expression) &&
            node.expression.name.text === "request"
          ) {
            calls.push(node);
          }
          ts.forEachChild(node, visit);
        };
        visit(source);

        const checker = program.getTypeChecker();
        const uncontextualizedArgument = calls[3]?.arguments[0];
        if (uncontextualizedArgument === undefined) {
          throw new Error("Missing uncontextualized request fixture");
        }
        const getContextualType = checker.getContextualType.bind(checker);
        vi.spyOn(checker, "getContextualType").mockImplementation((node) =>
          node === uncontextualizedArgument
            ? undefined
            : getContextualType(node),
        );

        return calls.map((call) =>
          isOpaqueRequestBodyHandoff(call, parameterSymbol, checker, {
            sourceFiles: new Set([source]),
          } as never),
        );
      },
    );

    // Assert
    expect(actual).toStrictEqual([false, false, true, false, false, true]);
  });
});
