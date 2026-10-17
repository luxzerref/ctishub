import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  prisma: { $transaction: vi.fn() },
  callbackGate: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/modules/integrations/hermes/gateway", async (importOriginal) => {
  const gateway = await importOriginal<typeof import("@/modules/integrations/hermes/gateway")>();
  return { ...gateway, assertHermesCallbackBindingVerified: mocks.callbackGate };
});
vi.mock("@/modules/stakeholders/mutations", () => {
  class StakeholderMutationError extends Error {
    constructor(readonly status: 400 | 404 | 409, readonly code: string) {
      super(code);
    }
  }
  return {
    StakeholderMutationError,
    parseStakeholderMutation: (value: unknown) => value,
    createStakeholder: vi.fn(),
    updateStakeholder: vi.fn(),
    setStakeholderArchived: vi.fn(),
  };
});
vi.mock("@/modules/activities/mutations", () => {
  class ActivityMutationError extends Error {
    constructor(readonly status: 400 | 404 | 409, readonly code: string) {
      super(code);
    }
  }
  return {
    ActivityMutationError,
    parseActivityMutation: (value: unknown) => value,
    createActivity: vi.fn(),
    updateActivity: vi.fn(),
    setActivityArchived: vi.fn(),
  };
});
vi.mock("@/modules/infrastructure/vm-assets/contract", () => {
  class VmAssetInputError extends Error {
    constructor(readonly code: string) {
      super(code);
    }
  }
  return { VmAssetInputError, parseVmAssetMutation: (value: unknown) => value };
});
vi.mock("@/modules/infrastructure/vm-assets/mutations", () => {
  class VmAssetVersionConflictError extends Error {}
  return {
    VmAssetVersionConflictError,
    createVmAsset: vi.fn(),
    updateVmAsset: vi.fn(),
    setVmAssetArchived: vi.fn(),
  };
});

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  sha256,
  type HermesRequestContext,
} from "@/modules/integrations/hermes/gateway";
import {
  confirmMutationDraft,
} from "@/modules/integrations/hermes/drafts";
import {
  StakeholderMutationError,
  createStakeholder,
  setStakeholderArchived,
  updateStakeholder,
} from "@/modules/stakeholders/mutations";
import {
  createActivity,
  setActivityArchived,
  updateActivity,
} from "@/modules/activities/mutations";
import {
  createVmAsset,
  setVmAssetArchived,
  updateVmAsset,
} from "@/modules/infrastructure/vm-assets/mutations";

const nonce = "abcdefghijklmnopqrstuv";
const actorId = "user-id";
const permissionByResource = {
  stakeholder: "stakeholders:update",
  activity: "activities:update",
  vm_asset: "vm-assets:update",
} as const;

type Draft = {
  id: string;
  clientId: string;
  userId: string;
  identityLinkId: string;
  resource: keyof typeof permissionByResource;
  operation: "update";
  targetId: string;
  targetVersion: number;
  normalizedPayload: Record<string, unknown>;
  nonceHash: string;
  telegramUserId: string;
  telegramChatId: string;
  status: string;
  expiresAt: Date;
  confirmedAt?: Date;
  resultEntityId?: string;
};

type Idempotency = {
  id: string;
  requestHash: string;
  state: string;
  response?: Record<string, unknown>;
  expiresAt: Date;
};

type HarnessState = {
  draft: Draft;
  idempotencies: Record<string, Idempotency>;
  audits: Array<Record<string, unknown>>;
  businessMutations: number;
  identityLinkActive: boolean;
  userActive: boolean;
  permissionGranted: boolean;
  failAudit: boolean;
  failDomainAudit: boolean;
  failIdempotencyUpdate: boolean;
};

let state: HarnessState;
let transactionQueue: Promise<void>;
let lastDomainTransaction: Prisma.TransactionClient | undefined;

const allPermissions = Object.values(permissionByResource);
const context: HermesRequestContext = {
  client: {
    id: "client-id",
    clientId: "hermes-test",
    scopes: allPermissions,
  },
  assertion: {
    iss: "test-bridge",
    aud: "ctis-test",
    iat: 1,
    exp: 2,
    jti: "synthetic-test-jti-1234",
    event_type: "callback_query",
    telegram_user_id: "telegram-user",
    chat_id: "telegram-chat",
    chat_type: "private",
    update_id: "1",
    message_id: "1",
    callback_data: "",
  },
  actor: { id: actorId, permissions: new Set(allPermissions) },
  identityLinkId: "identity-link-id",
  requestId: "request-id",
};

function mutationDraft(resource: Draft["resource"] = "stakeholder"): Draft {
  return {
    id: "draft-id",
    clientId: context.client.id,
    userId: actorId,
    identityLinkId: context.identityLinkId,
    resource,
    operation: "update",
    targetId: "target-id",
    targetVersion: 7,
    normalizedPayload: { name: "Updated name" },
    nonceHash: sha256(nonce),
    telegramUserId: context.assertion.telegram_user_id,
    telegramChatId: context.assertion.chat_id,
    status: "PENDING",
    expiresAt: new Date(Date.now() + 60_000),
  };
}

function createState(resource: Draft["resource"] = "stakeholder"): HarnessState {
  return {
    draft: mutationDraft(resource),
    idempotencies: {},
    audits: [],
    businessMutations: 0,
    identityLinkActive: true,
    userActive: true,
    permissionGranted: true,
    failAudit: false,
    failDomainAudit: false,
    failIdempotencyUpdate: false,
  };
}

function matchesDraft(where: Record<string, unknown>): boolean {
  const fields = [
    "id",
    "clientId",
    "userId",
    "identityLinkId",
    "telegramUserId",
    "telegramChatId",
    "status",
    "nonceHash",
  ];
  if (fields.some((field) => where[field] !== undefined && where[field] !== state.draft[field as keyof Draft])) {
    return false;
  }
  const expiry = where.expiresAt as { gt?: Date } | undefined;
  return !expiry?.gt || state.draft.expiresAt > expiry.gt;
}

function createTransaction(): Prisma.TransactionClient {
  const transaction = {
    integrationMutationDraft: {
      findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) =>
        matchesDraft(where) ? { ...state.draft } : null,
      ),
      updateMany: vi.fn(async ({ where, data }: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => {
        if (!matchesDraft(where)) return { count: 0 };
        Object.assign(state.draft, data);
        return { count: 1 };
      }),
    },
    integrationIdempotency: {
      findUnique: vi.fn(async ({ where }: { where: { clientId_idempotencyKey: { idempotencyKey: string } } }) =>
        state.idempotencies[where.clientId_idempotencyKey.idempotencyKey] ?? null,
      ),
      create: vi.fn(async ({ data, select }: {
        data: Omit<Idempotency, "id"> & { idempotencyKey: string };
        select: { id: true };
      }) => {
        const key = data.idempotencyKey;
        if (state.idempotencies[key]) {
          throw new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
            code: "P2002",
            clientVersion: "test",
          });
        }
        const record: Idempotency = {
          id: `idempotency-${key}`,
          requestHash: data.requestHash,
          state: data.state,
          expiresAt: data.expiresAt,
        };
        state.idempotencies[key] = record;
        return select.id ? { id: record.id } : record;
      }),
      update: vi.fn(async ({ where, data }: {
        where: { id: string };
        data: Partial<Idempotency>;
      }) => {
        if (state.failIdempotencyUpdate) throw new Error("Injected idempotency finalization failure.");
        const record = Object.values(state.idempotencies).find((item) => item.id === where.id);
        if (!record) throw new Error("Missing idempotency row.");
        Object.assign(record, data);
        return record;
      }),
      delete: vi.fn(async ({ where }: { where: { id: string } }) => {
        const key = Object.keys(state.idempotencies).find(
          (item) => state.idempotencies[item].id === where.id,
        );
        if (key) delete state.idempotencies[key];
        return { id: where.id };
      }),
    },
    telegramIdentityLink: {
      findFirst: vi.fn(async ({ where }: { where: { id: string; clientId: string; userId: string; client: { scopes: { has: string } } } }) =>
        state.identityLinkActive &&
        where.id === context.identityLinkId &&
        where.clientId === context.client.id &&
        where.userId === actorId &&
        context.client.scopes.includes(where.client.scopes.has)
          ? { id: context.identityLinkId }
          : null,
      ),
    },
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
        where.id === actorId
          ? {
              isActive: state.userActive,
              roles: state.permissionGranted
                ? [{
                    role: {
                      permissions: [{
                        permission: { code: permissionByResource[state.draft.resource] },
                      }],
                    },
                  }]
                : [],
            }
          : null,
      ),
    },
    auditLog: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        if (state.failDomainAudit && data.action === "domain.test.mutation") {
          throw new Error("Injected domain audit failure.");
        }
        if (state.failAudit && data.action === "hermes.mutation.confirmed") {
          throw new Error("Injected finalization audit failure.");
        }
        state.audits.push(data);
        return data;
      }),
    },
  };
  return transaction as unknown as Prisma.TransactionClient;
}

async function executeDomainMutation(
  transaction: Prisma.TransactionClient,
  expectedVersion?: number,
): Promise<void> {
  lastDomainTransaction = transaction;
  expect(expectedVersion).toBe(state.draft.targetVersion);
  state.businessMutations += 1;
  await transaction.auditLog.create({
    data: {
      action: "domain.test.mutation",
      entityType: state.draft.resource,
      entityId: state.draft.targetId,
    },
  });
}

function configureMutationMocks(): void {
  for (const mutate of [
    createStakeholder,
    updateStakeholder,
    setStakeholderArchived,
    createActivity,
    updateActivity,
    setActivityArchived,
    createVmAsset,
    updateVmAsset,
    setVmAssetArchived,
  ]) {
    vi.mocked(mutate).mockReset();
  }
  vi.mocked(createStakeholder).mockImplementation(async (_input, _actorId, integration, transaction) => {
    await executeDomainMutation(transaction!, integration?.expectedVersion);
    return "entity-id";
  });
  vi.mocked(updateStakeholder).mockImplementation(async (_id, _input, _actorId, integration, transaction) => {
    await executeDomainMutation(transaction!, integration?.expectedVersion);
    return true;
  });
  vi.mocked(setStakeholderArchived).mockImplementation(async (_id, _archived, _actorId, integration, transaction) => {
    await executeDomainMutation(transaction!, integration?.expectedVersion);
    return true;
  });
  vi.mocked(createActivity).mockImplementation(async (_input, _actorId, integration, transaction) => {
    await executeDomainMutation(transaction!, integration?.expectedVersion);
    return "entity-id";
  });
  vi.mocked(updateActivity).mockImplementation(async (_id, _input, _actorId, integration, transaction) => {
    await executeDomainMutation(transaction!, integration?.expectedVersion);
    return true;
  });
  vi.mocked(setActivityArchived).mockImplementation(async (_id, _archived, _actorId, integration, transaction) => {
    await executeDomainMutation(transaction!, integration?.expectedVersion);
    return true;
  });
  vi.mocked(createVmAsset).mockImplementation(async (_input, _actorId, integration, transaction) => {
    await executeDomainMutation(transaction!, integration?.expectedVersion);
    return "entity-id";
  });
  vi.mocked(updateVmAsset).mockImplementation(async (_id, _input, _actorId, integration, transaction) => {
    await executeDomainMutation(transaction!, integration?.expectedVersion);
    return true;
  });
  vi.mocked(setVmAssetArchived).mockImplementation(async (_id, _archived, _actorId, integration, transaction) => {
    await executeDomainMutation(transaction!, integration?.expectedVersion);
    return true;
  });
}

function configureTransactionHarness(): void {
  transactionQueue = Promise.resolve();
  vi.mocked(prisma.$transaction).mockImplementation(async (callback) => {
    let releaseTransaction: () => void = () => {};
    const previousTransaction = transactionQueue;
    transactionQueue = new Promise<void>((resolve) => {
      releaseTransaction = resolve;
    });
    await previousTransaction;
    const snapshot = structuredClone(state);
    try {
      const result = await callback(createTransaction());
      releaseTransaction();
      return result;
    } catch (error) {
      state = snapshot;
      releaseTransaction();
      throw error;
    }
  });
}

function setCallback(resource: Draft["resource"] = state.draft.resource): void {
  context.assertion.callback_data = `ctis1:confirm:${state.draft.id}:${nonce}`;
  state.draft.resource = resource;
}

describe("Hermes confirmation transaction", () => {
  beforeEach(() => {
    state = createState();
    lastDomainTransaction = undefined;
    vi.stubEnv("HERMES_STAKEHOLDER_MUTATIONS_APPROVED", "true");
    vi.stubEnv("HERMES_ACTIVITY_MUTATIONS_APPROVED", "true");
    vi.stubEnv("HERMES_VM_METADATA_MUTATIONS_APPROVED", "true");
    mocks.callbackGate.mockImplementation(() => undefined);
    configureMutationMocks();
    configureTransactionHarness();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["stakeholder", updateStakeholder],
    ["activity", updateActivity],
    ["vm_asset", updateVmAsset],
  ] as const)("finalizes %s mutation through the shared transaction", async (resource, mutate) => {
    state = createState(resource);
    setCallback(resource);

    const response = await confirmMutationDraft(context, state.draft.id, "confirm-key-123");

    expect(response).toMatchObject({ entity_id: "target-id", status: "CONFIRMED" });
    expect(state.draft.status).toBe("CONFIRMED");
    expect(Object.values(state.idempotencies)).toHaveLength(1);
    expect(Object.values(state.idempotencies)[0].state).toBe("COMPLETED");
    expect(state.audits).toHaveLength(2);
    expect(state.businessMutations).toBe(1);
    expect(mutate).toHaveBeenCalledTimes(1);
    const mutationArgs = vi.mocked(mutate).mock.calls[0];
    expect(mutationArgs[mutationArgs.length - 1]).toBe(lastDomainTransaction);
  });

  it("rolls back the domain mutation, draft, idempotency, and success audit if audit finalization fails", async () => {
    state.failAudit = true;
    setCallback();

    await expect(
      confirmMutationDraft(context, state.draft.id, "confirm-key-123"),
    ).rejects.toThrow("Injected finalization audit failure.");

    expect(state.businessMutations).toBe(0);
    expect(state.draft.status).toBe("PENDING");
    expect(state.idempotencies).toEqual({});
    expect(state.audits).toEqual([]);
  });

  it("rolls back the business mutation when its domain audit fails", async () => {
    state.failDomainAudit = true;
    setCallback();

    await expect(
      confirmMutationDraft(context, state.draft.id, "confirm-key-123"),
    ).rejects.toThrow("Injected domain audit failure.");

    expect(state.businessMutations).toBe(0);
    expect(state.draft.status).toBe("PENDING");
    expect(state.idempotencies).toEqual({});
    expect(state.audits).toEqual([]);
  });

  it("rolls back the domain mutation and draft if idempotency finalization fails", async () => {
    state.failIdempotencyUpdate = true;
    setCallback();

    await expect(
      confirmMutationDraft(context, state.draft.id, "confirm-key-123"),
    ).rejects.toThrow("Injected idempotency finalization failure.");

    expect(state.businessMutations).toBe(0);
    expect(state.draft.status).toBe("PENDING");
    expect(state.idempotencies).toEqual({});
    expect(state.audits).toEqual([]);
  });

  it("returns the completed idempotent response without repeating a confirmation", async () => {
    setCallback();
    const first = await confirmMutationDraft(context, state.draft.id, "confirm-key-123");
    const second = await confirmMutationDraft(context, state.draft.id, "confirm-key-123");

    expect(second).toEqual(first);
    expect(state.businessMutations).toBe(1);
    expect(state.audits).toHaveLength(2);
  });

  it("allows concurrent duplicate confirmations to execute the domain mutation only once", async () => {
    setCallback();
    const outcomes = await Promise.all([
      confirmMutationDraft(context, state.draft.id, "confirm-key-123"),
      confirmMutationDraft(context, state.draft.id, "confirm-key-123"),
    ]);

    expect(outcomes[0]).toEqual(outcomes[1]);
    expect(state.businessMutations).toBe(1);
    expect(state.draft.status).toBe("CONFIRMED");
    expect(state.audits).toHaveLength(2);
  });

  it("rolls back finalization when the domain mutation reports an optimistic version conflict", async () => {
    setCallback();
    vi.mocked(updateStakeholder).mockRejectedValueOnce(
      new StakeholderMutationError(409, "VERSION_CONFLICT"),
    );

    await expect(
      confirmMutationDraft(context, state.draft.id, "confirm-key-123"),
    ).rejects.toMatchObject({ status: 409, code: "VERSION_CONFLICT" });

    expect(state.businessMutations).toBe(0);
    expect(state.draft.status).toBe("PENDING");
    expect(state.idempotencies).toEqual({});
    expect(state.audits).toEqual([]);
  });

  it("rejects a stale draft before invoking a domain mutation", async () => {
    state.draft.expiresAt = new Date(Date.now() - 1_000);
    setCallback();

    await expect(
      confirmMutationDraft(context, state.draft.id, "confirm-key-123"),
    ).rejects.toMatchObject({ status: 409, code: "DRAFT_EXPIRED" });

    expect(state.businessMutations).toBe(0);
    expect(state.idempotencies).toEqual({});
  });

  it("rechecks and rejects revoked identity links before mutating", async () => {
    state.identityLinkActive = false;
    setCallback();

    await expect(
      confirmMutationDraft(context, state.draft.id, "confirm-key-123"),
    ).rejects.toThrow();

    expect(state.businessMutations).toBe(0);
    expect(state.draft.status).toBe("PENDING");
    expect(state.idempotencies).toEqual({});
  });

  it("rechecks and rejects revoked user permissions before mutating", async () => {
    state.permissionGranted = false;
    setCallback();

    await expect(
      confirmMutationDraft(context, state.draft.id, "confirm-key-123"),
    ).rejects.toThrow();

    expect(state.businessMutations).toBe(0);
    expect(state.draft.status).toBe("PENDING");
    expect(state.idempotencies).toEqual({});
  });

  it("rejects reuse of an idempotency key for a different confirmation", async () => {
    setCallback();
    const completed = await confirmMutationDraft(context, state.draft.id, "confirm-key-123");
    state.draft.status = "PENDING";
    context.assertion.callback_data = `ctis1:confirm:${state.draft.id}:zyxwvutsrqponmlkjihgfedc`;

    await expect(
      confirmMutationDraft(context, state.draft.id, "confirm-key-123"),
    ).rejects.toMatchObject({ status: 409, code: "IDEMPOTENCY_CONFLICT" });
    expect(completed.status).toBe("CONFIRMED");
    expect(state.businessMutations).toBe(1);
  });

});
