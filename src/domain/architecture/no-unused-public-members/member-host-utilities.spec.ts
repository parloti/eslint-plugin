import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import { withTemporaryProject } from "../../../__tests__";
import {
  collectMemberHosts,
  getMemberSymbol,
  getStaticMemberName,
  isPublicClassMember,
  isSupportedMember,
} from "./member-host-utilities";

describe("member host utilities", () => {
  it("collects supported class, interface, alias, and const object hosts", () => {
    // Arrange & Act
    const actual = withTemporaryProject(
      "member-hosts-",
      {
        "src/feature.ts": [
          "export class ClassHost { public method(): void {} private hidden(): void {} }",
          "export class HiddenHost { private hidden(): void {} }",
          "export interface InterfaceHost { prop: number; }",
          "export type AliasHost = { alias: string };",
          "export type CallOnlyAlias = { (): void };",
          "export const objectHost = ({ value: 1, method() {} } satisfies { value: number; method(): void });",
          "export let ignored = { value: 1 };",
          "export const primitive = 1;",
        ].join("\n"),
      },
      (_, program, resolvePath) => {
        const source = program.getSourceFile(resolvePath("src/feature.ts"));
        if (source === void 0) {
          throw new Error("Missing member host fixture");
        }

        return collectMemberHosts(source, program.getTypeChecker()).map(
          (host) => ({ members: host.members.length, name: host.name }),
        );
      },
    );

    // Assert
    expect(actual).toStrictEqual([
      { members: 2, name: "ClassHost" },
      { members: 1, name: "InterfaceHost" },
      { members: 1, name: "AliasHost" },
      { members: 2, name: "objectHost" },
    ]);
  });

  it("resolves static names, visibility, and contextual member symbols", () => {
    // Arrange & Act
    const actual = withTemporaryProject(
      "member-host-symbols-",
      {
        "src/feature.ts": [
          "class Host { value = 1; public visible(): void {} protected guarded(): void {} private hidden(): void {} constructor() {} }",
          "const object = { item: 1 };",
        ].join("\n"),
      },
      (_, program, resolvePath) => {
        const checker = program.getTypeChecker();
        const source = program.getSourceFile(resolvePath("src/feature.ts"));
        const host = source?.statements.find((statement) =>
          ts.isClassDeclaration(statement),
        );
        const constructor = host?.members.find((member) =>
          ts.isConstructorDeclaration(member),
        );
        const methodNodes =
          host?.members.filter((member) => ts.isMethodDeclaration(member)) ??
          [];
        const object = source?.statements.find((statement) =>
          ts.isVariableStatement(statement),
        )?.declarationList.declarations[0]?.initializer;
        const objectMember =
          object && ts.isObjectLiteralExpression(object)
            ? object.properties.find((property) =>
                ts.isPropertyAssignment(property),
              )
            : undefined;
        if (
          objectMember === undefined ||
          source === void 0 ||
          host === void 0 ||
          constructor === void 0 ||
          object === void 0
        ) {
          throw new Error("Missing member symbol fixture");
        }

        const hostType = checker.getTypeAtLocation(host);
        const objectType = checker.getTypeAtLocation(object);
        return {
          fallbackSymbol: getMemberSymbol(
            checker,
            constructor,
            "value",
            hostType,
          )?.getName(),
          functionFallbackSymbol: getMemberSymbol(
            checker,
            constructor,
            "value",
            () => hostType,
          )?.getName(),
          objectSymbol: getMemberSymbol(
            checker,
            objectMember,
            "item",
            objectType,
          )?.getName(),
          publicMembers: [
            ...methodNodes.map((method) => isPublicClassMember(method)),
            isPublicClassMember(constructor),
          ],
          staticNames: [
            getStaticMemberName(ts.factory.createIdentifier("run")),
            getStaticMemberName(ts.factory.createStringLiteral("named")),
            getStaticMemberName(ts.factory.createNumericLiteral("1")),
            getStaticMemberName(ts.factory.createBigIntLiteral("1n")),
            getStaticMemberName(
              ts.factory.createComputedPropertyName(
                ts.factory.createIdentifier("dynamic"),
              ),
            ),
            getStaticMemberName(undefined),
          ],
          supportedConstructor: isSupportedMember(constructor),
        };
      },
    );

    // Assert
    expect(actual).toStrictEqual({
      fallbackSymbol: "value",
      functionFallbackSymbol: "value",
      objectSymbol: "item",
      publicMembers: [true, false, false, false],
      staticNames: ["run", "named", "1", undefined, undefined, undefined],
      supportedConstructor: false,
    });
  });

  it("resolves object member symbols through the containing object type", () => {
    // Arrange & Act
    const actual = withTemporaryProject(
      "member-host-object-symbol-fallback-",
      { "src/feature.ts": "const object = { item: 1 };" },
      (_, program, resolvePath) => {
        const source = program.getSourceFile(resolvePath("src/feature.ts"));
        const declaration = source?.statements[0];
        const object =
          declaration !== void 0 && ts.isVariableStatement(declaration)
            ? declaration.declarationList.declarations[0]?.initializer
            : undefined;
        const objectMember =
          object !== void 0 && ts.isObjectLiteralExpression(object)
            ? object.properties[0]
            : undefined;
        if (
          source === void 0 ||
          object === void 0 ||
          !ts.isObjectLiteralExpression(object) ||
          objectMember === void 0
        ) {
          throw new Error("Missing object symbol fallback fixture");
        }
        const checker = program.getTypeChecker();
        const originalLookup = checker.getSymbolAtLocation.bind(checker);
        const symbolLookup = vi
          .spyOn(checker, "getSymbolAtLocation")
          .mockImplementation((node) =>
            node === objectMember.name ? void 0 : originalLookup(node),
          );
        const actualSymbol = getMemberSymbol(
          checker,
          objectMember,
          "item",
          checker.getTypeAtLocation(object),
        );
        return { name: actualSymbol?.getName(), symbolLookup };
      },
    );

    // Assert
    expect(actual.name).toBe("item");
    expect(actual.symbolLookup).not.toHaveBeenCalled();
  });
});
