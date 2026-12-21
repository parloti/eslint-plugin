import { describe, expect, it } from "vitest";

import { EXPLICIT_NULL } from "./explicit-null";

describe("explicit-null", () => {
  it("should export EXPLICIT_NULL as null", () => {
    // Act & Assert
    expect(EXPLICIT_NULL).toBeNull();
  });
});
