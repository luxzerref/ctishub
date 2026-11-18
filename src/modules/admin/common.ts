import { Prisma } from "@prisma/client";

import { requireServerPermission, type AuthorizedActor } from "@/modules/auth/authorization";

export class AdminInputError extends Error {
  constructor(readonly status: 400 | 403 | 404 | 409, readonly code: string) {
    super(code);
  }
}

function apiError(status: number, code: string) {
  return Response.json({ error: { code, message: "Permintaan administrasi tidak dapat diproses." } }, { status });
}

export async function adminRequest(
  permission: string,
  operation: string,
  callback: (actor: AuthorizedActor) => Promise<Response>,
): Promise<Response> {
  const authorization = await requireServerPermission(permission);
  if (!authorization.ok) {
    return apiError(authorization.status, authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN");
  }
  try {
    return await callback(authorization.actor);
  } catch (error) {
    if (error instanceof AdminInputError) return apiError(error.status, error.code);
    if (error instanceof SyntaxError) return apiError(400, "INVALID_JSON");
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") return apiError(409, "ALREADY_EXISTS");
      if (error.code === "P2025") return apiError(404, "NOT_FOUND");
      if (error.code === "P2034") return apiError(409, "CONCURRENT_CHANGE");
    }
    console.error("Administration request failed.", {
      operation,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return apiError(500, "INTERNAL_ERROR");
  }
}

export function reject(code: string, status: 400 | 403 | 404 | 409 = 400): never {
  throw new AdminInputError(status, code);
}

export async function jsonObject(request: Request, allowed: readonly string[]): Promise<Record<string, unknown>> {
  const input: unknown = await request.json();
  if (typeof input !== "object" || input === null || Array.isArray(input)) reject("INVALID_BODY");
  const data = input as Record<string, unknown>;
  if (Object.keys(data).some((field) => !allowed.includes(field))) reject("UNSUPPORTED_FIELD");
  return data;
}

export function requiredText(value: unknown, maximum: number): string {
  if (typeof value !== "string") return reject("INVALID_FIELD");
  const normalized = value.trim();
  if (!normalized || normalized.length > maximum) return reject("INVALID_FIELD");
  return normalized;
}

export function optionalText(value: unknown, maximum: number): string | null {
  if (value === null || value === undefined || value === "") return null;
  return requiredText(value, maximum);
}

export function booleanField(value: unknown): boolean {
  if (typeof value !== "boolean") return reject("INVALID_FIELD");
  return value;
}

export function identifier(value: unknown): string {
  const id = requiredText(value, 64);
  if (!/^[A-Za-z0-9_-]+$/.test(id)) reject("INVALID_ID");
  return id;
}

export function identifierList(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 200) reject("INVALID_FIELD");
  return [...new Set(value.map(identifier))];
}
