import type { User } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { VERIFIED_USER_HEADER, vouchedUser, vouchFor } from "./vouch";

const user = { id: "e2e00000-0000-4000-8000-000000000001", email: "zoë@example.com", user_metadata: { name: "Zoë" } } as unknown as User;
const read = (value?: string) => vouchedUser(new Headers(value === undefined ? {} : { [VERIFIED_USER_HEADER]: value }));

describe("who the proxy says is signed in", () => {
  it("reads back its own note", () => {
    expect(read(vouchFor(user))).toEqual(user);
  });

  it("believes nobody else's", () => {
    const [body, seal] = vouchFor(user).split(".");
    const other = Buffer.from(JSON.stringify({ ...user, id: "someone-else" })).toString("base64url");
    for (const forged of [encodeURIComponent(JSON.stringify(user)), body, `${body}.`, `.${seal}`, `${other}.${seal}`, `${body}.${seal}.x`, `${body}.${"A".repeat(seal.length)}`, ""]) {
      expect(read(forged), forged).toBeNull();
    }
    expect(read()).toBeNull();
  });
});
