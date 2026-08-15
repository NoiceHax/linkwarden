import { describe, expect, it } from "vitest";
import { UpdateUserSchema } from "./schemaValidation";

const baseUser = {
  id: 1,
  username: "linkwarden",
  email: "user@example.com",
};

describe("UpdateUserSchema", () => {
  it("accepts a null name", () => {
    const result = UpdateUserSchema().safeParse({ ...baseUser, name: null });

    expect(result.success).toBe(true);
  });

  it("accepts a missing name", () => {
    const result = UpdateUserSchema().safeParse(baseUser);

    expect(result.success).toBe(true);
  });

  it("accepts and trims a name", () => {
    const result = UpdateUserSchema().safeParse({
      ...baseUser,
      name: "  Linkwarden User  ",
    });

    expect(result.success).toBe(true);
    expect(result.success && result.data.name).toBe("Linkwarden User");
  });

  it("rejects a name longer than 50 characters", () => {
    const result = UpdateUserSchema().safeParse({
      ...baseUser,
      name: "a".repeat(51),
    });

    expect(result.success).toBe(false);
  });
});
