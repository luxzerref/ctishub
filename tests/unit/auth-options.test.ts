import { describe, expect, it } from "vitest";

import {
  loginFailureLimit,
  loginWindowMinutes,
  sessionMaxAgeSeconds,
  shouldUseSecureAuthCookies,
} from "@/modules/auth/policy";

describe("Auth.js session policy", () => {
  it("sets an eight-hour session and the approved shared rate-limit threshold", () => {
    expect(sessionMaxAgeSeconds).toBe(8 * 60 * 60);
    expect(loginFailureLimit).toBe(8);
    expect(loginWindowMinutes).toBe(15);
  });

  it("keeps secure cookies in production by default", () => {
    expect(shouldUseSecureAuthCookies({
      nodeEnv: "production",
      nextAuthUrl: "http://10.12.10.76:3002",
    })).toBe(true);
    expect(shouldUseSecureAuthCookies({
      nodeEnv: "production",
      nextAuthUrl: "https://ctis.example.internal",
      qaHttpCookieException: "true",
    })).toBe(true);
  });

  it("allows only explicit QA HTTP opt-in at the exact internal origin", () => {
    expect(shouldUseSecureAuthCookies({
      nodeEnv: "production",
      nextAuthUrl: "http://10.12.10.76:3002",
      qaHttpCookieException: "true",
    })).toBe(false);
    expect(shouldUseSecureAuthCookies({
      nodeEnv: "production",
      nextAuthUrl: "http://10.12.10.76:3001",
      qaHttpCookieException: "true",
    })).toBe(true);
    expect(shouldUseSecureAuthCookies({
      nodeEnv: "production",
      nextAuthUrl: "http://localhost:3002",
      qaHttpCookieException: "true",
    })).toBe(true);
    expect(shouldUseSecureAuthCookies({
      nodeEnv: "production",
      nextAuthUrl: "http://10.12.10.76:3002",
      qaHttpCookieException: "false",
    })).toBe(true);
  });

  it("preserves the existing development behavior", () => {
    expect(shouldUseSecureAuthCookies({
      nodeEnv: "development",
      nextAuthUrl: "http://localhost:3000",
    })).toBe(false);
  });
});
