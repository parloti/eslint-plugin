import type { Linter, Rule } from "eslint";

import {
  assertActualExpectedNamesRule,
  barrelFilesExportsOnlyRule,
  consistentBarrelFilesRule,
  enforceAaaStructureRule,
  noDirectoryOnlyImportsRule,
  noImportExportAliasesRule,
  noImportExportExtensionsRule,
  noImportFromSiblingTestsRule,
  noInterfaceMemberDocumentationRule,
  noMixedPlatformPathMockRule,
  noMultipleDeclaratorsRule,
  noReexportsOutsideBarrelsRule,
  noUnusedExportsRule,
  noUnusedPublicMembersRule,
  noUselessDelegationRule,
  preferInlineExportsRule,
  preferInterfaceTypesRule,
  preferPackageSubpathImportsRule,
  preferViMockedImportRule,
  requireActResultCaptureRule,
  requireExampleLanguageRule,
  requireTestCompanionRule,
  singleActStatementRule,
  singleLineJsdocRule,
} from "../domain";

/** Rule registry exposed by the package plugin. */
export const codeperfectRules = {
  "assert-actual-expected-names": assertActualExpectedNamesRule,
  "barrel-files-exports-only": barrelFilesExportsOnlyRule,
  "consistent-barrel-files": consistentBarrelFilesRule,
  "enforce-aaa-structure": enforceAaaStructureRule,
  "no-directory-only-imports": noDirectoryOnlyImportsRule,
  "no-import-export-aliases": noImportExportAliasesRule,
  "no-import-export-extensions": noImportExportExtensionsRule,
  "no-import-from-sibling-tests": noImportFromSiblingTestsRule,
  "no-interface-member-docs": noInterfaceMemberDocumentationRule,
  "no-mixed-platform-path-mock": noMixedPlatformPathMockRule,
  "no-multiple-declarators": noMultipleDeclaratorsRule,
  "no-reexports-outside-barrels": noReexportsOutsideBarrelsRule,
  "no-unused-exports": noUnusedExportsRule,
  "no-unused-public-members": noUnusedPublicMembersRule,
  "no-useless-delegation": noUselessDelegationRule,
  "prefer-inline-exports": preferInlineExportsRule,
  "prefer-interface-types": preferInterfaceTypesRule,
  "prefer-package-subpath-imports": preferPackageSubpathImportsRule,
  "prefer-vi-mocked-import": preferViMockedImportRule,
  "require-act-result-capture": requireActResultCaptureRule,
  "require-example-language": requireExampleLanguageRule,
  "require-test-companion": requireTestCompanionRule,
  "single-act-statement": singleActStatementRule,
  "single-line-jsdoc": singleLineJsdocRule,
} as const satisfies Record<string, Rule.RuleModule>;

/** ESLint plugin object exported by the package. */
export const codeperfectPlugin = {
  meta: { name: "@codeperfect/eslint-plugin" },
  rules: codeperfectRules,
} satisfies NonNullable<Linter.Config["plugins"]>[string];
