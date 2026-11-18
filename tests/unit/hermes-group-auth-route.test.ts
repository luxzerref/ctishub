import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authenticate: vi.fn(),
  handleError: vi.fn(),
}));

vi.mock(
  "../../src/modules/integrations/hermes/gateway",
  () => ({
    authenticateHermesGroupClient: mocks.authenticate,
  }),
);

vi.mock(
  "../../src/modules/integrations/hermes/http",
  () => ({
    handleHermesError: mocks.handleError,
  }),
);

import { POST } from
  "../../src/app/api/v1/integrations/hermes/v1/group/auth-check/route";

function request() {
  return new Request(
    "https://ctis.example.test/api/v1/integrations/hermes/v1/group/auth-check",
    { method: "POST" },
  );
}

describe("B3 group HTTP auth-check route", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    mocks.handleError.mockImplementation(
      async () =>
        Response.json(
          { error: { code: "UNAUTHORIZED" } },
          { status: 401 },
        ),
    );
  });

  it("returns authorized after successful authentication", async () => {
    mocks.authenticate.mockResolvedValue({
      requestId: "req-b3-test",
      actor: {
        telegramUserId: "123456789",
        telegramChatId: "-1001234567890",
      },
    });

    const response = await POST(request());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual({
      authorized: true,
      telegram_user_id: "123456789",
      telegram_chat_id: "-1001234567890",
      request_id: "req-b3-test",
    });
    expect(mocks.authenticate).toHaveBeenCalledOnce();
  });

  it("sets no-store on successful responses", async () => {
    mocks.authenticate.mockResolvedValue({
      requestId: "req-b3-test",
      actor: {
        telegramUserId: "123456789",
        telegramChatId: "-1001234567890",
      },
    });

    const response = await POST(request());

    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("delegates authentication errors to CTIS error handler", async () => {
    const error = new Error("UNAUTHORIZED");
    mocks.authenticate.mockRejectedValue(error);

    const response = await POST(request());
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.error.code).toBe("UNAUTHORIZED");
    expect(mocks.handleError).toHaveBeenCalledWith(
      error,
      { action: "hermes.group.auth_check" },
    );
  });

  it("never returns authorized after authentication fails", async () => {
    mocks.authenticate.mockRejectedValue(
      new Error("MEMBERSHIP_UNVERIFIED"),
    );

    const response = await POST(request());
    const body = await response.json();

    expect(response.status).not.toBe(200);
    expect(body.data?.authorized).not.toBe(true);
  });
});
