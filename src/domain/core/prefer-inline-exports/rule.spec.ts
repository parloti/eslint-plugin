import { Linter } from "eslint";
import { parser } from "typescript-eslint";
import { describe, expect, it } from "vitest";

import { preferInlineExportsRule } from "./rule";

const linterConfig: Linter.Config[] = [
  {
    files: ["**/*.ts"],
    languageOptions: { parser, sourceType: "module" },
    plugins: {
      codeperfect: {
        rules: { "prefer-inline-exports": preferInlineExportsRule },
      },
    },
    rules: { "codeperfect/prefer-inline-exports": "error" },
  },
];

/**
 * Runs the rule against one TypeScript source snippet.
 * @param code Source code passed to the linter.
 * @returns Collected message identifiers from the lint run.
 * @example
 * ```typescript
 * const result = lint("const value = 1;\nexport { value };");
 * ```
 */
const lint = (code: string): string[] => {
  const linter = new Linter({ configType: "flat" });

  return linter
    .verify(code, linterConfig, "feature.ts")
    .map((message) => message.messageId ?? "");
};

/**
 * Runs the rule's autofix against one TypeScript source snippet.
 * @param code Source code passed to the linter.
 * @returns Source text after all applicable fix passes.
 * @example
 * ```typescript
 * const result = fix("const value = 1;\nexport { value };");
 * ```
 */
const fix = (code: string): string => {
  const linter = new Linter({ configType: "flat" });

  return linter.verifyAndFix(code, linterConfig, "feature.ts").output;
};

describe("prefer-inline-exports rule", () => {
  it("exposes fixable suggestion metadata", () => {
    // Arrange
    const metadata = preferInlineExportsRule.meta;

    // Act
    const actual = {
      createType: typeof preferInlineExportsRule.create,
      fixable: metadata?.fixable,
      type: metadata?.type,
    };

    // Assert
    expect(actual).toStrictEqual({
      createType: "function",
      fixable: "code",
      type: "suggestion",
    });
  });

  it.each([
    "const value = 1;\nexport { value };",
    "function createValue() {}\nexport { createValue };",
    "class Value {}\nexport { Value };",
    "interface User { id: string }\nexport type { User };",
    "type User = { id: string };\nexport type { User };",
    "enum Status { Ready }\nexport { Status };",
    "const value = 1;\nexport { value as publicValue };",
    "const value = 1;\nexport { value as default };",
    "function createValue() {}\nexport default createValue;",
    "class Value {}\nexport default Value;",
    "const first = 1, second = 2;\nexport { first };",
    "const value = 1;\nexport type { value };",
    "declare function createValue(): void;\nexport { createValue };",
    "function createValue(a: string): void;\nfunction createValue(a: unknown) {}\nexport { createValue };",
    "function createValue() {}\nnamespace createValue { export const y = 1; }\nexport { createValue };",
    "interface Foo {}\nconst Foo = 1;\nexport { Foo };",
    'const value = 1;\nexport { value as "value-name" };',
    "enum Status { Ready }\nexport type { Status };",
    "@Injectable()\nclass EtoroHttpClient {}\nexport { EtoroHttpClient };",
  ])("reports separated local exports: %s", (code) => {
    // Act
    const actual = lint(code);

    // Assert
    expect(actual).toStrictEqual(["preferInline"]);
  });

  it.each([
    'export { value } from "./dependency";',
    'import { value } from "./dependency";\nexport { value };',
    "export const value = 1;",
    "export function createValue() {}",
    "export interface User { id: string }",
    "const value = 1;",
    "const value = 1;\nexport default value;",
    "export {};",
    "namespace Ns { const value = 1; export { value }; }",
    "using value = createValue();\nexport { value };",
    "export { missing };",
    "export default function createValue() {}",
    "export default class Value {}",
    "export default 42;",
  ])("does not report safe forms: %s", (code) => {
    // Act
    const actual = lint(code);

    // Assert
    expect(actual).toStrictEqual([]);
  });

  it.each([
    {
      code: "const value = 1;\nexport { value };",
      output: "export const value = 1;\n",
    },
    {
      code: "const first = 1;\nconst second = 2;\nexport { first, second };",
      output: "export const first = 1;\nexport const second = 2;\n",
    },
    {
      code: "const value = 1;\nexport { value, value as publicValue };",
      output: "export const value = 1;\nexport { value as publicValue };",
    },
    {
      code: "const first = 1;\nconst second = 2;\nexport { first };\nexport { second };",
      output: "export const first = 1;\nexport const second = 2;\n",
    },
    {
      code: "export { value };\nconst value = 1;",
      output: "export const value = 1;",
    },
    {
      code: "const value = 1;\r\nexport { value };\r\nconst other = 2;",
      output: "export const value = 1;\r\nconst other = 2;",
    },
    {
      code: "const value = 1;\nexport { value };   \nconst other = 2;",
      output: "export const value = 1;\nconst other = 2;",
    },
    {
      code: "const value = 1\nexport { value }",
      output: "export const value = 1\n",
    },
    {
      code: "const value = 1;\nexport { value }\n(function(){})()",
      output: "export const value = 1;\n(function(){})()",
    },
    {
      code: "const value = 1; // note\nexport { value };\nconst other = 2;",
      output: "export const value = 1; // note\nconst other = 2;",
    },
    {
      code: "const [first, second] = record;\nexport { first, second };",
      output: "export const [first, second] = record;\n",
    },
    {
      code: "const { first = 1, ...rest } = record;\nexport { first, rest };",
      output: "export const { first = 1, ...rest } = record;\n",
    },
    {
      code: "declare function createValue(): void;\nexport { createValue };",
      output: "export declare function createValue(): void;\n",
    },
    {
      code: "interface User { id: string }\nexport { type User };",
      output: "export interface User { id: string }\n",
    },
    {
      code: "enum Status { Ready }\nexport { Status };",
      output: "export enum Status { Ready }\n",
    },
    {
      code: "@Injectable()\nclass EtoroHttpClient {}\nexport { EtoroHttpClient };",
      output: "@Injectable()\nexport class EtoroHttpClient {}\n",
    },
    {
      code: "@First() @Second({ opt: 1 })\nabstract class Service {}\nexport { Service };",
      output:
        "@First() @Second({ opt: 1 })\nexport abstract class Service {}\n",
    },
  ])("inlines safe declarations: %#", ({ code, output }) => {
    // Act
    const actual = fix(code);

    // Assert
    expect(actual).toBe(output);
  });

  it.each([
    "const value = 1;\nexport { value as publicValue };",
    "const value = 1;\nexport { value as default };",
    "function createValue() {}\nexport default createValue;",
    "const first = 1, second = 2;\nexport { first };",
    "const value = 1;\nexport type { value };",
    "const value = 1;\nexport { /* keep */ value };",
    "function createValue(a: string): void;\nfunction createValue(a: unknown) {}\nexport { createValue };",
    "function createValue() {}\nnamespace createValue { export const y = 1; }\nexport { createValue };",
    "interface Foo {}\nconst Foo = 1;\nexport { Foo };",
    'const value = 1;\nexport { value as "value-name" };',
    "enum Status { Ready }\nexport type { Status };",
    "const value = 1\nexport { value }\n(function(){})()",
    "const value = 1\nexport { value }\n[1].forEach(createValue)",
    "const value = 1\nexport { value }\n/re/.test(source)",
    "const value = 1\nexport { value }\n`template`",
    "const value = 1;\n// note\nexport { value };\nconst other = 2;",
    "const value = 1;\nexport { value }; // keep\nconst other = 2;",
  ])("reports without fixing unsafe forms: %s", (code) => {
    // Act
    const actual = fix(code);

    // Assert
    expect(actual).toBe(code);
  });
});
