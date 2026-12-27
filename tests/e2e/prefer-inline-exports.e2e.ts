import { describe, expect, it } from "vitest";

import { codeperfectPlugin } from "#root";

import { runRuleCase } from "../support";

const preferInlineExportsRule =
  codeperfectPlugin.rules["prefer-inline-exports"];

describe("prefer-inline-exports e2e", () => {
  it.each([
    {
      code: "const value = 1;\nexport { value };",
      output: "export const value = 1;\n",
    },
    {
      code: "let value = 1;\nexport { value };",
      output: "export let value = 1;\n",
    },
    {
      code: "var value = 1;\nexport { value };",
      output: "export var value = 1;\n",
    },
    {
      code: "function createValue() {}\nexport { createValue };",
      output: "export function createValue() {}\n",
    },
    {
      code: "class Value {}\nexport { Value };",
      output: "export class Value {}\n",
    },
    {
      code: "interface User { id: string }\nexport type { User };",
      output: "export interface User { id: string }\n",
    },
    {
      code: "type User = { id: string };\nexport type { User };",
      output: "export type User = { id: string };\n",
    },
    {
      code: "enum Status { Ready }\nexport { Status };",
      output: "export enum Status { Ready }\n",
    },
    {
      code: [
        "const value = 1; // about value",
        "export { value };",
        "const other = 2;",
      ].join("\n"),
      output: "export const value = 1; // about value\nconst other = 2;",
    },
    {
      code: [
        "const value = 1;",
        "",
        "// detached note",
        "",
        "export { value };",
        "const other = 2;",
      ].join("\n"),
      output: [
        "export const value = 1;",
        "",
        "// detached note",
        "",
        "const other = 2;",
      ].join("\n"),
    },
  ])("inlines safe local declarations %#", ({ code, output }) => {
    // Arrange
    const testCase = { code, errors: [{ messageId: "preferInline" }], output };

    // Act
    const result = runRuleCase(
      "prefer-inline-exports",
      preferInlineExportsRule,
      testCase,
    );

    // Assert
    expect(result.messageIds).toStrictEqual(["preferInline"]);
    expect(result.output).toBe(output);
  });

  it.each([
    {
      code: [
        "const first = 1;",
        "const second = 2;",
        "export { first, second };",
      ].join("\n"),
      output: "export const first = 1;\nexport const second = 2;\n",
    },
    {
      code: "const first = 1, second = 2;\nexport { first, second };",
      output: "export const first = 1, second = 2;\n",
    },
    {
      code: "const { first, second } = record;\nexport { first, second };",
      output: "export const { first, second } = record;\n",
    },
    {
      code: "const value = 1;\nexport { value, value as publicValue };",
      output: "export const value = 1;\nexport { value as publicValue };",
    },
  ])("fixes all safe bindings in an export list %#", ({ code, output }) => {
    // Arrange
    const testCase = { code, errors: [{ messageId: "preferInline" }], output };

    // Act
    const result = runRuleCase(
      "prefer-inline-exports",
      preferInlineExportsRule,
      testCase,
    );

    // Assert
    expect(result.messageIds).toStrictEqual(["preferInline"]);
    expect(result.output).toBe(output);
  });

  it("fixes adjacent export statements followed by another statement", () => {
    // Arrange
    const code = [
      "const first = 1;",
      "const second = 2;",
      "export { first };",
      "export { second };",
      "const other = 3;",
    ].join("\n");
    const output = [
      "export const first = 1;",
      "export const second = 2;",
      "const other = 3;",
    ].join("\n");
    const testCase = {
      code,
      errors: [{ messageId: "preferInline" }, { messageId: "preferInline" }],
      output,
    };

    // Act
    const result = runRuleCase(
      "prefer-inline-exports",
      preferInlineExportsRule,
      testCase,
    );

    // Assert
    expect(result.messageIds).toStrictEqual(["preferInline", "preferInline"]);
    expect(result.output).toBe(output);
  });

  it("inlines array bindings with holes and rest elements", () => {
    // Arrange
    const testCase = {
      code: "const [first, , ...remaining] = values;\nexport { first, remaining };",
      errors: [{ messageId: "preferInline" }],
      output: "export const [first, , ...remaining] = values;\n",
    };

    // Act
    const result = runRuleCase(
      "prefer-inline-exports",
      preferInlineExportsRule,
      testCase,
    );

    // Assert
    expect(result.messageIds).toStrictEqual(["preferInline"]);
    expect(result.output).toBe(testCase.output);
  });

  it.each([
    "const value = 1;\nexport { value as publicValue };",
    "const value = 1;\nexport { value as default };",
    "function createValue() {}\nexport default createValue;",
    "const first = 1, second = 2;\nexport { first };",
    "const { first, second } = record;\nexport { first };",
    "const value = 1;\nexport { /* keep */ value };",
    "const value = 1;\nexport type { value };",
    "enum Status { Ready }\nexport type { Status };",
    [
      "const value = 1;",
      "// @ts-ignore",
      "export { value };",
      "const other = 2;",
    ].join("\n"),
    [
      "const value = 1;",
      "/* note */ export { value };",
      "const other = 2;",
    ].join("\n"),
    ["const value = 1;", "export { value }; // keep", "const other = 2;"].join(
      "\n",
    ),
  ])("reports without changing semantics for %s", (code) => {
    // Arrange
    const testCase = {
      code,
      errors: [{ messageId: "preferInline" }],
      output: code,
    };

    // Act
    const result = runRuleCase(
      "prefer-inline-exports",
      preferInlineExportsRule,
      testCase,
    );

    // Assert
    expect(result.messageIds).toStrictEqual(["preferInline"]);
    expect(result.output).toBe(code);
  });

  it.each([
    'export { value } from "./dependency";',
    ['import { value } from "./dependency";', "export { value };"].join("\n"),
    "export const value = 1;",
    "const value = 1;",
  ])(
    "accepts re-exports, imported bindings, and inline exports: %s",
    (code) => {
      // Arrange
      const testCase = { code };

      // Act
      const result = runRuleCase(
        "prefer-inline-exports",
        preferInlineExportsRule,
        testCase,
      );

      // Assert
      expect(result.messageIds).toStrictEqual([]);
    },
  );
});
