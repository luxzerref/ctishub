import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/modules/auth/password";

export function isVmCredentialTransportEnabled(request: Request): boolean {
  if (process.env.CTIS_VM_CREDENTIALS_ENABLED !== "true") return false;
  try {
    if (new URL(request.url).protocol === "https:") return true;
  } catch {
    return false;
  }
  return (
    process.env.CTIS_TRUST_PROXY_TLS === "true" &&
    request.headers.get("x-forwarded-proto") === "https"
  );
}

export async function verifyVmCredentialReauthentication(
  userId: string,
  password: unknown,
): Promise<boolean> {
  if (typeof password !== "string" || password.length === 0 || password.length > 1024) return false;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isActive: true, passwordHash: true },
  });
  if (!user?.isActive || !user.passwordHash) return false;
  try {
    return await verifyPassword(user.passwordHash, password);
  } catch (error) {
    console.error("VM credential step-up verification failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return false;
  }
}
