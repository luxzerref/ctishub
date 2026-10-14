import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization", () => ({ requireServerPermission: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/modules/stakeholders/mutations", () => ({
  createStakeholder: vi.fn(),
  parseStakeholderMutation: vi.fn((value: unknown) => value),
  setStakeholderArchived: vi.fn(),
  StakeholderMutationError: class StakeholderMutationError extends Error {
    constructor(
      readonly status: number,
      readonly code: string,
      readonly field?: string,
    ) {
      super(code);
    }
  },
  updateStakeholder: vi.fn(),
}));

import { POST as createStakeholderRoute } from "@/app/api/v1/stakeholders/route";
import { PATCH as updateStakeholderRoute } from "@/app/api/v1/stakeholders/[id]/route";
import {
  DELETE as restoreStakeholderRoute,
  POST as archiveStakeholderRoute,
} from "@/app/api/v1/stakeholders/[id]/archive/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import {
  createStakeholder,
  parseStakeholderMutation,
  setStakeholderArchived,
  updateStakeholder,
} from "@/modules/stakeholders/mutations";

const actor = {
  id: "operator-id",
  email: "operator@example.invalid",
  fullName: "Synthetic Operator",
  permissions: new Set<string>(),
};

describe("Stakeholder mutation API", () => {
  beforeEach(() => {
    vi.mocked(requireServerPermission).mockReset();
    vi.mocked(createStakeholder).mockReset();
    vi.mocked(updateStakeholder).mockReset();
    vi.mocked(setStakeholderArchived).mockReset();
    vi.mocked(parseStakeholderMutation).mockImplementation((value) => value as never);
  });

  it("does not parse or mutate an unauthenticated create", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 401 });
    const response = await createStakeholderRoute(
      new Request("http://localhost/api/v1/stakeholders", { method: "POST", body: "{}" }),
    );

    expect(response.status).toBe(401);
    expect(parseStakeholderMutation).not.toHaveBeenCalled();
    expect(createStakeholder).not.toHaveBeenCalled();
  });

  it("creates only after the create permission is granted", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    vi.mocked(createStakeholder).mockResolvedValue("new-stakeholder-id");
    const response = await createStakeholderRoute(
      new Request("http://localhost/api/v1/stakeholders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: "ORG-ALPHA", name: "Synthetic Org", status: "active" }),
      }),
    );

    expect(response.status).toBe(201);
    expect(requireServerPermission).toHaveBeenCalledWith("stakeholders:create");
    expect(createStakeholder).toHaveBeenCalledWith(
      { code: "ORG-ALPHA", name: "Synthetic Org", status: "active" },
      actor.id,
    );
    expect(await response.json()).toEqual({ data: { id: "new-stakeholder-id" } });
  });

  it("requires update permission and validates the direct resource identifier", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    const response = await updateStakeholderRoute(new Request("http://localhost", {
      method: "PATCH",
      body: "{}",
    }), { params: Promise.resolve({ id: "../invalid" }) });

    expect(response.status).toBe(400);
    expect(requireServerPermission).toHaveBeenCalledWith("stakeholders:update");
    expect(parseStakeholderMutation).not.toHaveBeenCalled();
    expect(updateStakeholder).not.toHaveBeenCalled();
  });

  it("archives and restores through distinct permissions", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    vi.mocked(setStakeholderArchived).mockResolvedValue(true);

    const archived = await archiveStakeholderRoute(new Request("http://localhost"), {
      params: Promise.resolve({ id: "stakeholder-1" }),
    });
    expect(archived.status).toBe(200);
    expect(requireServerPermission).toHaveBeenNthCalledWith(1, "stakeholders:archive");
    expect(setStakeholderArchived).toHaveBeenNthCalledWith(1, "stakeholder-1", true, actor.id);

    const restored = await restoreStakeholderRoute(new Request("http://localhost"), {
      params: Promise.resolve({ id: "stakeholder-1" }),
    });
    expect(restored.status).toBe(200);
    expect(requireServerPermission).toHaveBeenNthCalledWith(2, "stakeholders:restore");
    expect(setStakeholderArchived).toHaveBeenNthCalledWith(2, "stakeholder-1", false, actor.id);
  });
});
