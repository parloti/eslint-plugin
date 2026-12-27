import ts from "typescript";
import { describe, expect, it } from "vitest";

import { isLocalCallArgumentSerialized } from "./member-usage-serialization-utilities";

describe("no-unused-public-members serialization flow", () => {
  it("ignores non-call nodes before resolving a serialized argument", () => {
    // Act
    const actual = isLocalCallArgumentSerialized(
      ts.factory.createIdentifier("notACall"),
      {} as ts.TypeChecker,
      {} as never,
      {} as ts.Program,
      {} as never,
    );

    // Assert
    expect(actual).toBe(false);
  });
});
