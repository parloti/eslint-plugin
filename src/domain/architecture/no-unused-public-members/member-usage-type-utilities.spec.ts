import ts from "typescript";
import { describe, expect, it } from "vitest";

import { withTemporaryProject } from "../../../__tests__";
import {
  getCallArgumentType,
  getContextualPropertyType,
  isMemberHandoff,
} from "./member-usage-type-utilities";

describe("member usage type queries", () => {
  it("returns no parameter type when an expression is not a call argument", () => {
    // Arrange & Act
    const actual = withTemporaryProject(
      "member-call-argument-type-",
      {
        "src/feature.ts":
          "const independent = 2; function invoke() { unknownCall(1); }",
      },
      (_, program, resolvePath) => {
        const source = program.getSourceFile(resolvePath("src/feature.ts"));
        if (source === void 0) {
          throw new Error("Missing call argument type fixture");
        }
        let call: ts.CallExpression | undefined;
        const visit = (node: ts.Node): void => {
          if (
            ts.isCallExpression(node) &&
            ts.isIdentifier(node.expression) &&
            node.expression.text === "unknownCall"
          ) {
            call = node;
          }
          ts.forEachChild(node, visit);
        };
        visit(source);
        const argument = call?.arguments[0];
        if (call === void 0 || argument === void 0) {
          throw new Error("Missing unresolved call expression");
        }
        const independentStatement = source.statements[0];
        if (
          independentStatement === void 0 ||
          !ts.isVariableStatement(independentStatement)
        ) {
          throw new Error("Missing independent expression");
        }
        const independent =
          independentStatement.declarationList.declarations[0]?.initializer;
        if (independent === void 0) {
          throw new Error("Missing independent initializer");
        }
        return getCallArgumentType(call, independent, program.getTypeChecker());
      },
    );

    // Assert
    expect(actual).toBeUndefined();
  });

  it("falls back to resolved parameters and handles calls without signatures", () => {
    // Arrange & Act
    const actual = withTemporaryProject(
      "member-call-argument-resolved-type-",
      {
        "src/feature.ts": [
          "interface Shape { selected: string }",
          "declare const shape: Shape;",
          "declare function receive(value: Shape): void;",
          "receive(shape);",
          "unknownCall(shape);",
        ].join("\n"),
      },
      (_, program, resolvePath) => {
        const source = program.getSourceFile(resolvePath("src/feature.ts"));
        if (source === void 0) {
          throw new Error("Missing resolved call type fixture");
        }
        const calls: ts.CallExpression[] = [];
        const visit = (node: ts.Node): void => {
          if (ts.isCallExpression(node)) {
            calls.push(node);
          }
          ts.forEachChild(node, visit);
        };
        visit(source);
        const [resolvedCall, unresolvedCall] = calls;
        const resolvedArgument = resolvedCall?.arguments[0];
        const unresolvedArgument = unresolvedCall?.arguments[0];
        if (
          resolvedCall === void 0 ||
          unresolvedCall === void 0 ||
          resolvedArgument === void 0 ||
          unresolvedArgument === void 0
        ) {
          throw new Error("Missing resolved and unresolved calls");
        }
        const checker = program.getTypeChecker();
        const checkerWithoutSignature = new Proxy(checker, {
          get: (target, property) => {
            if (
              property === "getResolvedSignature" ||
              property === "getContextualType"
            ) {
              return () => void 0;
            }
            const value = Reflect.get(target, property, target) as unknown;
            return typeof value === "function"
              ? (value.bind(target) as unknown)
              : value;
          },
        });
        return [
          getCallArgumentType(resolvedCall, resolvedArgument, checker),
          getCallArgumentType(
            unresolvedCall,
            unresolvedArgument,
            checkerWithoutSignature,
          ),
        ].map((type) => type === void 0);
      },
    );

    // Assert
    expect(actual).toStrictEqual([false, true]);
  });

  it("returns false when a handoff has no receiving type", () => {
    // Arrange & Act
    const actual = withTemporaryProject(
      "member-handoff-no-target-",
      { "src/feature.ts": "const value = 1;" },
      (_, program, resolvePath) => {
        const source = program.getSourceFile(resolvePath("src/feature.ts"));
        const declaration = source?.statements[0];
        if (declaration === void 0 || !ts.isVariableStatement(declaration)) {
          throw new Error("Missing member handoff fixture");
        }
        const value = declaration.declarationList.declarations[0];
        if (value === void 0 || !ts.isIdentifier(value.name)) {
          throw new Error("Missing member handoff value");
        }
        const checker = program.getTypeChecker();
        return {
          contextual: getContextualPropertyType(
            void 0,
            "value",
            value.name,
            checker,
          ),
          handoff: isMemberHandoff(
            value.name,
            void 0,
            {} as never,
            checker,
            {} as never,
          ),
        };
      },
    );

    // Assert
    expect(actual).toStrictEqual({ contextual: void 0, handoff: false });
  });

  it("handles incompatible and narrower receiving member shapes", () => {
    // Arrange & Act
    const actual = withTemporaryProject(
      "member-handoff-shape-",
      {
        "src/feature.ts": [
          "interface Host { value: number; hostOnly: boolean }",
          "interface Forwarded { value: number; forwardOnly: boolean }",
          "type Narrow = { value: 1; hostOnly: boolean };",
          "type Incompatible = { value: number; otherOnly: boolean };",
          "declare const hostValue: Host;",
          "declare const forwarded: Forwarded;",
        ].join("\n"),
      },
      (_, program, resolvePath) => {
        const source = program.getSourceFile(resolvePath("src/feature.ts"));
        const host = source?.statements.find((statement) =>
          ts.isInterfaceDeclaration(statement),
        );
        const property = host?.members.find((member) =>
          ts.isPropertySignature(member),
        );
        const getVariableName = (name: string): ts.Identifier | undefined => {
          const declaration = source?.statements
            .filter((statement) => ts.isVariableStatement(statement))
            .flatMap((statement) => statement.declarationList.declarations)
            .find(
              (candidate) =>
                ts.isIdentifier(candidate.name) && candidate.name.text === name,
            );
          return declaration !== void 0 && ts.isIdentifier(declaration.name)
            ? declaration.name
            : undefined;
        };
        const hostValue = getVariableName("hostValue");
        const forwarded = getVariableName("forwarded");
        if (
          source === void 0 ||
          host === void 0 ||
          property === void 0 ||
          hostValue === void 0 ||
          forwarded === void 0
        ) {
          throw new Error("Missing member handoff shape fixture");
        }

        const checker = program.getTypeChecker();
        const hostType = checker.getTypeAtLocation(host);
        const memberSymbol = checker.getPropertyOfType(hostType, "value");
        const hostSymbol = checker.getSymbolAtLocation(host.name);
        const narrow = source.statements.find(
          (statement): statement is ts.TypeAliasDeclaration =>
            ts.isTypeAliasDeclaration(statement) &&
            statement.name.text === "Narrow",
        );
        const incompatible = source.statements.find(
          (statement): statement is ts.TypeAliasDeclaration =>
            ts.isTypeAliasDeclaration(statement) &&
            statement.name.text === "Incompatible",
        );
        if (
          memberSymbol === void 0 ||
          hostSymbol === void 0 ||
          narrow === void 0 ||
          incompatible === void 0
        ) {
          throw new Error("Missing handoff type symbols");
        }
        const member = {
          declaration: property,
          hostDeclaration: host,
          hostName: "Host",
          hostSymbol,
          memberName: "value",
          memberSymbol,
          reportNode: {} as never,
        };
        const scope = { sourceFiles: new Set([source]) } as never;
        const createChecker = (answers: boolean[]): ts.TypeChecker =>
          new Proxy(checker, {
            get: (target, property) => {
              if (property === "isTypeAssignableTo") {
                return () => answers.shift() ?? false;
              }
              const value = Reflect.get(target, property, target) as unknown;
              return typeof value === "function"
                ? (value.bind(target) as unknown)
                : value;
            },
          });
        return [
          isMemberHandoff(
            hostValue,
            checker.getTypeFromTypeNode(narrow.type),
            member,
            createChecker([true, true, false, true]),
            scope,
          ),
          isMemberHandoff(
            forwarded,
            checker.getTypeFromTypeNode(incompatible.type),
            member,
            createChecker([false, false]),
            scope,
          ),
        ];
      },
    );

    // Assert
    expect(actual).toStrictEqual([true, false]);
  });
});
