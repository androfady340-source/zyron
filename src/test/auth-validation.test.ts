import { describe, expect, it } from "vitest";
import { friendlyAuthError, validateAuth } from "@/lib/auth-validation";

describe("validateAuth", () => {
  it("requires a name on sign-up", () => {
    expect(validateAuth("signup", { displayName: " ", email: "a@b.co", password: "12345678" }).displayName).toBeDefined();
  });
  it("rejects malformed email", () => {
    expect(validateAuth("signin", { email: "nope", password: "x" }).email).toBeDefined();
  });
  it("requires 8+ character passwords on sign-up only", () => {
    expect(validateAuth("signup", { displayName: "A", email: "a@b.co", password: "short" }).password).toBeDefined();
    expect(validateAuth("signin", { email: "a@b.co", password: "short" }).password).toBeUndefined();
  });
  it("accepts valid sign-up", () => {
    expect(validateAuth("signup", { displayName: "Ada", email: "ada@x.io", password: "longenough" })).toEqual({});
  });
  it("maps wrong credentials to a clear message", () => {
    expect(friendlyAuthError("Invalid login credentials")).toMatch(/don't match/);
  });
});
