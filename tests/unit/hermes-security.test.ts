import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/modules/integrations/hermes/audit", () => ({ recordHermesAudit: vi.fn() }));
vi.mock("@/modules/integrations/hermes/gateway", async (importOriginal) => {
  const gateway = await importOriginal<typeof import("@/modules/integrations/hermes/gateway")>();
  return { ...gateway, authorizeHermesRequest: vi.fn() };
});

import {
  authorizeHermesRequest,
  assertHermesCallbackBindingVerified,
  assertHermesGatewayAvailable,
  assertHermesPermission,
  HermesGatewayError,
  type HermesRequestContext,
} from "@/modules/integrations/hermes/gateway";
import { hermesApi } from "@/modules/integrations/hermes/http";
import {
  cancelMutationDraft,
  confirmMutationDraft,
  createMutationDraft,
} from "@/modules/integrations/hermes/drafts";
import { POST as createMutationDraftRoute } from "@/app/api/v1/integrations/hermes/v1/mutation-drafts/route";
import { POST as confirmMutationDraftRoute } from "@/app/api/v1/integrations/hermes/v1/mutation-drafts/[id]/confirm/route";
import { POST as cancelMutationDraftRoute } from "@/app/api/v1/integrations/hermes/v1/mutation-drafts/[id]/cancel/route";

const context: HermesRequestContext = {
  client: { id: "client-id", clientId: "hermes-test", scopes: ["integrations:hermes:mutate"] },
  assertion: {
    iss: "test-bridge",
    aud: "ctis-test",
    iat: 1,
    exp: 2,
    jti: "synthetic-test-jti-1234",
    event_type: "callback_query",
    telegram_user_id: "123456",
    chat_id: "123456",
    chat_type: "private",
    update_id: "1",
    message_id: "1",
    callback_data: "ctis1:confirm:draft-id:abcdefghijklmnopqrstuv",
  },
  actor: { id: "user-id", permissions: new Set(["integrations:hermes:mutate"]) },
  identityLinkId: "link-id",
  requestId: "request-id",
};

describe("Hermes security gates", () => {
  beforeEach(() => {
    vi.mocked(authorizeHermesRequest).mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("keeps the gateway disabled unless its explicit activation requirements are present", () => {
    vi.stubEnv("HERMES_INTEGRATION_ENABLED", "");
    vi.stubEnv("HERMES_SEC_POLICY_APPROVED", "");
    vi.stubEnv("HERMES_INT_APPROVAL_RECEIVED", "");
    vi.stubEnv("HERMES_BRIDGE_PROVENANCE_VERIFIED", "");
    vi.stubEnv("HERMES_TRANSPORT_MODE", "");

    expect(() => assertHermesGatewayAvailable(new Request("https://ctis.example.invalid"))).toThrow(
      expect.objectContaining({ code: "INTEGRATION_DISABLED" }),
    );
  });

  it("requires a trusted-proxy attestation and ignores X-Forwarded-Proto", () => {
    vi.stubEnv("HERMES_INTEGRATION_ENABLED", "true");
    vi.stubEnv("HERMES_SEC_POLICY_APPROVED", "true");
    vi.stubEnv("HERMES_INT_APPROVAL_RECEIVED", "true");
    vi.stubEnv("HERMES_BRIDGE_PROVENANCE_VERIFIED", "true");
    vi.stubEnv("HERMES_TRANSPORT_MODE", "https");
    vi.stubEnv("HERMES_TRUSTED_PROXY_TLS_TERMINATION", "true");
    vi.stubEnv("HERMES_TRUSTED_PROXY_ATTESTATION_SECRET", "synthetic-proxy-attestation");
    vi.stubEnv("HERMES_GATEWAY_AUDIENCE", "synthetic-audience");
    vi.stubEnv("HERMES_TELEGRAM_ASSERTION_PUBLIC_KEY", "synthetic-public-key");
    vi.stubEnv("CTIS_PUBLIC_ORIGIN", "https://ctis.example.invalid");

    expect(() =>
      assertHermesGatewayAvailable(
        new Request("http://127.0.0.1:3001/api/v1/integrations/hermes/v1/dashboard/summary", {
          headers: { "x-forwarded-proto": "https" },
        }),
      ),
    ).toThrow(expect.objectContaining({ status: 503, code: "INTEGRATION_DISABLED" }));

    expect(() =>
      assertHermesGatewayAvailable(
        new Request("http://127.0.0.1:3001/api/v1/integrations/hermes/v1/dashboard/summary", {
          headers: { "x-forwarded-proto": "https", "x-ctis-proxy-attestation": "synthetic-proxy-attestation" },
        }),
      ),
    ).not.toThrow();
  });

  it("rejects unsupported mTLS and direct HTTP transport configurations", () => {
    vi.stubEnv("HERMES_INTEGRATION_ENABLED", "true");
    vi.stubEnv("HERMES_SEC_POLICY_APPROVED", "true");
    vi.stubEnv("HERMES_INT_APPROVAL_RECEIVED", "true");
    vi.stubEnv("HERMES_BRIDGE_PROVENANCE_VERIFIED", "true");
    vi.stubEnv("HERMES_GATEWAY_AUDIENCE", "synthetic-audience");
    vi.stubEnv("HERMES_TELEGRAM_ASSERTION_PUBLIC_KEY", "synthetic-public-key");
    vi.stubEnv("CTIS_PUBLIC_ORIGIN", "https://ctis.example.invalid");
    vi.stubEnv("HERMES_TRUSTED_PROXY_TLS_TERMINATION", "false");
    vi.stubEnv("HERMES_TRANSPORT_MODE", "mtls");
    expect(() => assertHermesGatewayAvailable(new Request("https://ctis.example.invalid"))).toThrow(
      expect.objectContaining({ status: 503, code: "INTEGRATION_DISABLED" }),
    );
    vi.stubEnv("HERMES_TRANSPORT_MODE", "https");
    expect(() => assertHermesGatewayAvailable(new Request("http://ctis.example.invalid"))).toThrow(
      expect.objectContaining({ status: 503, code: "INTEGRATION_DISABLED" }),
    );
  });

  it("denies permissions unless both client scope and user permission are present", () => {
    expect(() =>
      assertHermesPermission(context, "stakeholders:update"),
    ).toThrow(expect.objectContaining({ status: 403, code: "FORBIDDEN" }));
  });

  it("never runs a mutating handler when gateway authentication fails", async () => {
    vi.mocked(authorizeHermesRequest).mockRejectedValue(new HermesGatewayError(401, "UNAUTHORIZED"));
    const handler = vi.fn(async () => ({ changed: true }));
    const response = await hermesApi(
      new Request("https://ctis.example.invalid/api/v1/integrations/hermes/v1/mutation-drafts", {
        method: "POST",
      }),
      "integrations:hermes:mutate",
      "hermes.mutation.draft_create",
      handler,
    );

    expect(response.status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it("fails closed on draft creation, confirmation, and cancellation until callback binding is verified", async () => {
    expect(() => assertHermesCallbackBindingVerified()).toThrow(
      new HermesGatewayError(503, "CALLBACK_BINDING_UNVERIFIED"),
    );
    await expect(
      createMutationDraft(context, {}, "draft-key-123"),
    ).rejects.toMatchObject({ status: 503, code: "CALLBACK_BINDING_UNVERIFIED" });
    await expect(
      confirmMutationDraft(context, "draft-id", "confirm-key-123"),
    ).rejects.toMatchObject({ status: 503, code: "CALLBACK_BINDING_UNVERIFIED" });
    await expect(
      cancelMutationDraft(context, "draft-id", "cancel-key-123"),
    ).rejects.toMatchObject({ status: 503, code: "CALLBACK_BINDING_UNVERIFIED" });
  });

  it("keeps every HTTP mutation endpoint disabled with 503", async () => {
    const responses = await Promise.all([
      createMutationDraftRoute(),
      confirmMutationDraftRoute(),
      cancelMutationDraftRoute(),
    ]);
    expect(responses.map((response) => response.status)).toEqual([503, 503, 503]);
    const bodies = await Promise.all(responses.map((response) => response.json()));
    expect(bodies.map((body) => body.error.code)).toEqual([
      "POLICY_BLOCKED",
      "POLICY_BLOCKED",
      "POLICY_BLOCKED",
    ]);
  });
});
