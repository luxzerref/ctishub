import { describe, expect, it } from "vitest";
import {
  logoMutationIsSameOrigin,
  MAX_STAKEHOLDER_LOGO_BYTES,
  StakeholderLogoValidationError,
  validateStakeholderLogoPng,
} from "@/modules/stakeholders/logo-validation";

const tinyPng = new Uint8Array(Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==",
  "base64",
));

describe("Private stakeholder logo validation", () => {
  it("accepts a tiny valid PNG only", () => {
    expect(() => validateStakeholderLogoPng(tinyPng)).not.toThrow();
  });

  it("rejects invalid or potentially unsafe payloads", () => {
    const cases = [
      new Uint8Array(0),
      new TextEncoder().encode("<svg onload=alert(1) />"),
      new Uint8Array(MAX_STAKEHOLDER_LOGO_BYTES + 1),
      tinyPng.slice(0, 24),
    ];
    for (const bytes of cases) {
      expect(() => validateStakeholderLogoPng(bytes)).toThrow(StakeholderLogoValidationError);
    }
  });

  it("rejects a PNG with oversized claimed image dimensions", () => {
    const forged = tinyPng.slice();
    forged[16] = 0; forged[17] = 0; forged[18] = 16; forged[19] = 0;
    expect(() => validateStakeholderLogoPng(forged)).toThrowError("INVALID_LOGO");
  });

  it("requires a browser upload to originate from the same origin", () => {
    const url = "http://localhost:3002/api/v1/stakeholders/stakeholder/Logo";
    expect(logoMutationIsSameOrigin(new Request(url, {
      headers: { Origin: "http://localhost:3002", "Sec-Fetch-Site": "same-origin" },
    }))).toBe(true);
    expect(logoMutationIsSameOrigin(new Request(url, {
      headers: { Origin: "https://attacker.example", "Sec-Fetch-Site": "cross-site" },
    }))).toBe(false);
  });
});
