import { describe, expect, it } from "vitest";
import { authProblem, confirmError, emailError, passwordError } from "./auth-errors";

describe("sign-in errors", () => {
  it("puts everyday mistakes in plain words, with nothing to look up", () => {
    const say = (text: string) => authProblem("Signing in", new Error(text));
    expect(say("Invalid login credentials")).toEqual({ kind: "credentials", text: "That email and password don't match." });
    expect(say("User already registered").kind).toBe("taken");
    expect(say("A user with this email address has already been registered").kind).toBe("taken");
    expect(say("Email not confirmed").kind).toBe("unconfirmed");
    expect(say("Auth session missing!").kind).toBe("expired");
    expect(say("For security purposes, you can only request this after 41 seconds.").text).toContain("Wait a minute");
    for (const text of ["Invalid login credentials", "User already registered"]) expect(say(text).text).not.toContain("Reference");
  });

  it("checks what was typed before it's sent", () => {
    expect(emailError("ada@example.com")).toBeUndefined();
    expect(emailError("ada")).toBeDefined();
    expect(passwordError("1234567")).toBeDefined();
    expect(passwordError("12345678")).toBeUndefined();
    expect(confirmError("a", "b")).toBeDefined();
  });
});
