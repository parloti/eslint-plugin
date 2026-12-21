import { describe, expect, it } from "vitest";

import { runMemberFixtureLint } from "../../../__tests__";

describe("no-unused-public-members whole-object reads", () => {
  it("counts JSON serialization with spacing or empty replacer arguments", async () => {
    // Arrange
    const run = {
      files: {
        "src/consumer.ts": [
          'import type { Payload } from "./feature";',
          'import { payload } from "./feature";',
          "function serialize(value: Payload): string {",
          "  return JSON.stringify(value, undefined, 2);",
          "}",
          "void serialize(payload);",
        ].join("\n"),
        "src/feature.ts": [
          "export interface Payload { token: string }",
          "export const payload: Payload = { token: 'hidden' };",
          "export const message = { kind: 'command' };",
          "void JSON.stringify(message, null, '\\t');",
        ].join("\n"),
      },
      targetRelativePath: "src/feature.ts",
    };

    // Act
    const actualMessages = await runMemberFixtureLint(run);

    // Assert
    expect(actualMessages).toStrictEqual([]);
  });
});
