import { afterAll, describe, expect, it } from "vitest";

// eslint-disable-next-line import-x/no-internal-modules -- E2E tests use the public Angular plugin export.
import { codeperfectAngularPlugin } from "../../src/adapters";
import {
  createFixtureLintRunner,
  createTemporaryFixtureManager,
} from "../support";

const angularNoUnusedPublicMembersRule =
  codeperfectAngularPlugin.rules["no-unused-public-members"];

const angularCoreDeclaration = [
  'declare module "@angular/core" {',
  "  export function Component(metadata?: { template?: string; templateUrl?: string }): ClassDecorator;",
  "}",
].join("\n");

describe("Angular no-unused-public-members e2e", () => {
  const fixtureManager = createTemporaryFixtureManager();
  const runFixtureLint = createFixtureLintRunner(fixtureManager);

  afterAll(() => {
    fixtureManager.cleanupTemporaryDirectories();
  });

  it("counts component template reads and handler calls as production use", async () => {
    // Arrange
    const run = {
      files: {
        "src/angular-core.d.ts": angularCoreDeclaration,
        "src/feature.ts": [
          'import { Component } from "@angular/core";',
          '@Component({ template: `<h1>{{ title }}</h1><button (click)="save(value)"></button>@if (visible) { {{ detail.name }} }` })',
          "export class Feature {",
          "  title = 'feature';",
          "  value = 1;",
          "  visible = true;",
          "  detail = { name: 'detail' };",
          "  save(_value: number): void {}",
          "  unused = 2;",
          "}",
        ].join("\n"),
      },
      ruleModule: angularNoUnusedPublicMembersRule,
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual(["unusedPublicMember"]);
  });

  it("loads external templates and skips invalid Angular metadata", async () => {
    // Arrange
    const run = {
      files: {
        "src/angular-core.d.ts": angularCoreDeclaration,
        "src/feature.html": "{{ externalValue }}",
        "src/feature.ts": [
          'import { Component } from "@angular/core";',
          '@Component({ templateUrl: "./feature.html" })',
          "export class Feature { externalValue = 1; unused = 2; }",
          "@Component({ templateUrl: './missing.html' })",
          "export class MissingTemplate { ignored = 1; }",
        ].join("\n"),
      },
      ruleModule: angularNoUnusedPublicMembersRule,
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actual = await runFixtureLint(run);

    // Assert
    expect(actual).toStrictEqual(["unusedPublicMember", "unusedPublicMember"]);
  });

  it("reads members inside Angular loop, switch, defer, and empty blocks", async () => {
    // Arrange
    const run = {
      files: {
        "src/angular-core.d.ts": angularCoreDeclaration,
        "src/feature.ts": [
          'import { Component } from "@angular/core";',
          "@Component({ template: `@if (ifCondition; as ifAlias) { {{ ifChild }} {{ ifAlias }} } @else if (elseIfCondition) { {{ elseIfChild }} } @else { {{ elseChild }} } @for (item of items; track item.id; let index = $index) { {{ forChild }} {{ item.id }} {{ index }} } @empty { {{ emptyChild }} } @switch (switchValue) { @case (caseValue) { {{ caseChild }} } @default { {{ defaultChild }} } } @defer (when deferCondition; prefetch when prefetchCondition) { {{ deferChild }} } @placeholder { {{ placeholderChild }} } @loading { {{ loadingChild }} } @error { {{ errorChild }} }` })",
          "export class Feature {",
          "  ifCondition = true; ifAlias = true; ifChild = 1;",
          "  elseIfCondition = true; elseIfChild = 1; elseChild = 1;",
          "  items: Array<{ id: string }> = []; index = 0; forChild = 1; emptyChild = 1;",
          "  switchValue = 0; caseValue = 1; caseChild = 1; defaultChild = 1;",
          "  deferCondition = true; prefetchCondition = true; deferChild = 1;",
          "  placeholderChild = 1; loadingChild = 1; errorChild = 1;",
          "  unused = 2;",
          "}",
        ].join("\n"),
      },
      ruleModule: angularNoUnusedPublicMembersRule,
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
});
