import { describe, expect, it } from "vitest";

import { loginFailureLimit, loginWindowMinutes, sessionMaxAgeSeconds } from "@/modules/auth/policy";

describe("Auth.js session policy", () => {
  it("sets an eight-hour session and the approved shared rate-limit threshold", () => {
    expect(sessionMaxAgeSeconds).toBe(8 * 60 * 60);
    expect(loginFailureLimit).toBe(8);
    expect(loginWindowMinutes).toBe(15);
  });
});
