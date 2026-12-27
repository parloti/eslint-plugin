import ts from "typescript";
import { vi } from "vitest";

import type { PublicMember } from "../member-declaration-utilities";

import {
  getReferencedMemberSymbol,
  isComputedMemberRead,
  isIndexedAccessTypeMemberRead,
  isStructuralPropertyRead,
} from "../member-usage-reference-utilities";

/**
 * Analyzes structural member-reference shapes in a fixture program.
 * @param _temporaryRoot Temporary project directory.
 * @param program Fixture TypeScript program.
 * @param resolvePath Resolves fixture relative paths.
 * @returns Member-reference detection results.
 * @example
 * ```typescript
 * const result = withTemporaryProject(prefix, files, analyzeMemberReferenceShapes);
 * ```
 */
export const analyzeMemberReferenceShapes = (
  _temporaryRoot: string,
  program: ts.Program,
  resolvePath: (relativePath: string) => string,
): Record<string, unknown> => {
  const checker = program.getTypeChecker();
  const feature = program.getSourceFile(
    resolvePath("src/feature.ts"),
  ) as unknown as ts.SourceFile;
  const consumer = program.getSourceFile(
    resolvePath("src/consumer.ts"),
  ) as unknown as ts.SourceFile;
  const host = feature.statements.find((statement) =>
    ts.isInterfaceDeclaration(statement),
  ) as unknown as ts.InterfaceDeclaration;
  const memberSymbol = checker.getPropertyOfType(
    checker.getTypeAtLocation(host),
    "value",
  ) as unknown as ts.Symbol;
  const memberDeclaration =
    memberSymbol.valueDeclaration as unknown as ts.Declaration;
  const member: PublicMember = {
    declaration: memberDeclaration,
    hostDeclaration: host,
    hostName: "Feature",
    hostSymbol: checker.getSymbolAtLocation(host.name),
    memberName: "value",
    memberSymbol,
    reportNode: {} as never,
  };
  const bindingNames: ts.Identifier[] = [];
  const indexedTypes: ts.IndexedAccessTypeNode[] = [];
  let keyIdentifier: ts.Identifier | undefined;
  let literalBindingName: ts.StringLiteral | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node)) {
      if (
        ts.isBindingElement(node.parent) &&
        node.parent.name === node &&
        node.text === "value"
      ) {
        bindingNames.push(node);
      }
      if (node.text === "key" && ts.isVariableDeclaration(node.parent)) {
        keyIdentifier = node;
      }
    }
    if (ts.isIndexedAccessTypeNode(node)) {
      indexedTypes.push(node);
    }
    if (
      ts.isStringLiteral(node) &&
      ts.isBindingElement(node.parent) &&
      node.parent.propertyName === node
    ) {
      literalBindingName = node;
    }
    ts.forEachChild(node, visit);
  };
  visit(consumer);
  const [variableBinding, parameterBinding] = bindingNames as [
    ts.Identifier,
    ts.Identifier,
  ];
  const indexedType = indexedTypes.find(
    (node) => node.indexType.getText() === "keyof Feature",
  ) as unknown as ts.IndexedAccessTypeNode;
  const genericIndexedType = indexedTypes.find(
    (node) =>
      node.indexType.getText() === "K" &&
      node.parent.getText().startsWith("type GenericIndexed"),
  ) as unknown as ts.IndexedAccessTypeNode;
  const cycleIndexedType = indexedTypes.find(
    (node) =>
      node.indexType.getText() === "K" &&
      node.parent.getText().startsWith("type CycleIndexed"),
  ) as unknown as ts.IndexedAccessTypeNode;
  const numericIndexedType = indexedTypes.find(
    (node) => node.indexType.getText() === "number",
  ) as unknown as ts.IndexedAccessTypeNode;
  const resolvedKeyIdentifier = keyIdentifier as unknown as ts.Identifier;
  const resolvedLiteralBindingName =
    literalBindingName as unknown as ts.StringLiteral;

  const originalGetTypeAtLocation = checker.getTypeAtLocation.bind(checker);
  const cyclicType = {
    flags: ts.TypeFlags.Never,
    isUnionOrIntersection: () => true,
    types: [] as ts.Type[],
  };
  const indexType = {
    flags: ts.TypeFlags.Index,
    isIndexType: () => true,
    isUnionOrIntersection: () => false,
    type: checker.getTypeAtLocation(host),
  };
  cyclicType.types.push(cyclicType as never);
  vi.spyOn(checker, "getTypeAtLocation").mockImplementation((node) =>
    node === cycleIndexedType.indexType
      ? (cyclicType as never)
      : node === indexedType.indexType
        ? (indexType as never)
        : originalGetTypeAtLocation(node),
  );

  return {
    computedOtherNode: isComputedMemberRead(
      resolvedKeyIdentifier,
      checker,
      member,
      [memberSymbol],
    ),
    cyclicIndexed: isIndexedAccessTypeMemberRead(
      cycleIndexedType,
      checker,
      member,
      [memberSymbol],
    ),
    genericIndexed: isIndexedAccessTypeMemberRead(
      genericIndexedType,
      checker,
      member,
      [memberSymbol],
    ),
    genericIndexedShape: isIndexedAccessTypeMemberRead(
      genericIndexedType,
      checker,
      member,
      [],
    ),
    indexed: isIndexedAccessTypeMemberRead(indexedType, checker, member, [
      memberSymbol,
    ]),
    literalStructuralRead: isStructuralPropertyRead(
      resolvedLiteralBindingName,
      checker,
      member,
    ),
    numericIndexed: isIndexedAccessTypeMemberRead(
      numericIndexedType,
      checker,
      member,
      [memberSymbol],
    ),
    parameterStructuralRead: isStructuralPropertyRead(
      parameterBinding,
      checker,
      member,
    ),
    sameSymbol:
      getReferencedMemberSymbol(parameterBinding, checker, program) !==
        void 0 &&
      getReferencedMemberSymbol(parameterBinding, checker, program) ===
        getReferencedMemberSymbol(variableBinding, checker, program),
    unrelatedStructuralRead: isStructuralPropertyRead(
      resolvedKeyIdentifier,
      checker,
      member,
    ),
    variableStructuralRead: isStructuralPropertyRead(
      variableBinding,
      checker,
      member,
    ),
  };
};
