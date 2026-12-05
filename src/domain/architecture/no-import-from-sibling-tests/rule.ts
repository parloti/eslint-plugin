import type { Rule } from "eslint";
import type * as ESTree from "estree";

import { isUserDefinedRequire } from "./require-utilities";
import {
  getCompilerOptions,
  getModuleSpecifier,
  getParserServices,
  getSiblingTestsDirectories,
  isInsideSiblingTestsDirectory,
  resolveModulePath,
} from "./sibling-tests-utilities";

/** Describes the module reference on a TypeScript import-equals declaration. */
interface TypeScriptImportEqualsDeclarationNode {
  /** Module reference clause carried by the import-equals declaration. */
  moduleReference?: { expression?: unknown; type?: unknown };
}

/** Describes the source on a TypeScript import type node. */
interface TypeScriptImportTypeNode {
  /** TypeScript import-type source node. */
  argument?: unknown;

  /** Module source node. */
  source?: unknown;
}

/** ESLint rule forbidding imports from sibling `tests` directories. */
export const noImportFromSiblingTestsRule: Rule.RuleModule = {
  create(context: Rule.RuleContext): Rule.RuleListener {
    const filename = context.physicalFilename;
    const siblingTestsDirectories = getSiblingTestsDirectories(filename);

    if (siblingTestsDirectories.length === 0) {
      return {};
    }

    const parserServices = getParserServices(context);
    const compilerOptions = getCompilerOptions(filename, parserServices);

    /**
     * Reports a module source when it resolves to a sibling tests directory.
     * @param sourceNode Module source AST node.
     * @example
     * ```typescript
     * reportSource(importDeclaration.source);
     * ```
     */
    const reportSource = (sourceNode: unknown): void => {
      const moduleSpecifier = getModuleSpecifier(sourceNode);

      if (moduleSpecifier === void 0) {
        return;
      }

      const targetPath = resolveModulePath(
        moduleSpecifier,
        sourceNode,
        filename,
        parserServices,
        compilerOptions,
      );

      if (
        targetPath === void 0 ||
        !isInsideSiblingTestsDirectory(targetPath, siblingTestsDirectories)
      ) {
        return;
      }

      context.report({
        messageId: "siblingTestsImport",
        node: sourceNode as Rule.Node,
      });
    };

    return {
      CallExpression(node: ESTree.CallExpression): void {
        const callee = node.callee as { name?: unknown; type?: unknown };
        const isDynamicImport = callee.type === "Import";
        const isRequire =
          callee.type === "Identifier" &&
          callee.name === "require" &&
          !isUserDefinedRequire(context, node);

        if ((!isDynamicImport && !isRequire) || node.arguments.length === 0) {
          return;
        }

        reportSource(node.arguments[0]);
      },
      ExportAllDeclaration(node: ESTree.ExportAllDeclaration): void {
        reportSource(node.source);
      },
      ExportNamedDeclaration(node: ESTree.ExportNamedDeclaration): void {
        reportSource(node.source);
      },
      ImportDeclaration(node: ESTree.ImportDeclaration): void {
        reportSource(node.source);
      },
      ImportExpression(node: ESTree.ImportExpression): void {
        reportSource(node.source);
      },
      TSImportEqualsDeclaration(node: Rule.Node): void {
        const moduleReference = (
          node as unknown as TypeScriptImportEqualsDeclarationNode
        ).moduleReference;

        if (moduleReference?.type === "TSExternalModuleReference") {
          reportSource(moduleReference.expression);
        }
      },
      TSImportType(node: Rule.Node): void {
        const candidate = node as unknown as TypeScriptImportTypeNode;

        reportSource(candidate.source ?? candidate.argument);
      },
    };
  },
  meta: {
    docs: {
      description:
        "Disallow imports from `tests` directories that are siblings of an enclosing `src` directory.",
      recommended: false,
      url: "https://github.com/parloti/eslint-plugin/blob/main/docs/rules/no-import-from-sibling-tests.md",
    },
    messages: {
      siblingTestsImport:
        "'tests' is meant exclusively for e2e test files. Never import from 'tests' in 'src'.",
    },
    schema: [],
    type: "problem",
  },
};
