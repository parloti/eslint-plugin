import { describe, expect, it } from "vitest";

import { runRuleCase } from "./__tests__/test-helpers";

const testFiles = {
  "arbitrary-workspace-group/api/tests/helper.ts":
    "export const helper = 1; export interface Helper {}",
};
const testPaths = {
  "@workspace-tests/*": ["arbitrary-workspace-group/api/tests/*"],
};

describe("no-import-from-sibling-tests require detection", () => {
  it("reports untyped require calls without parser services", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'require("../tests/helper");',
      filename: "src/feature.ts",
      files: { "tests/helper.ts": "export const helper = 1;" },
      tsconfig: false,
      typed: false,
    });

    // Assert
    expect(actualMessageIds).toContain("siblingTestsImport");
  });

  it("ignores require bindings initialized to non-call values", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'const require = createRequire;\nrequire("@workspace-tests/helper");',
      filename: "arbitrary-workspace-group/api/src/feature.ts",
      files: testFiles,
      paths: testPaths,
    });

    // Assert
    expect(actualMessageIds).not.toContain("siblingTestsImport");
  });

  it("ignores require bindings initialized to unrelated member calls", () => {
    // Act
    const actualMessageIds = runRuleCase({
      code: 'const require = loaders.create("@workspace-tests/helper");\nrequire("@workspace-tests/helper");',
      filename: "arbitrary-workspace-group/api/src/feature.ts",
      files: testFiles,
      paths: testPaths,
    });

    // Assert
    expect(actualMessageIds).not.toContain("siblingTestsImport");
  });
});
