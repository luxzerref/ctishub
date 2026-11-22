export const sessionMaxAgeSeconds = 8 * 60 * 60;
export const loginFailureLimit = 8;
export const loginWindowMinutes = 15;

/**
 * QA-only exception for legacy VPN HTTP access during testing.
 *
 * Secure cookies remain mandatory in production unless an operator explicitly
 * opts in AND the configured canonical URL is exactly the known internal QA
 * endpoint. Never relax this for public origins, other ports, or the existing
 * CTIS service.
 *
 * This is a temporary compatibility option; prefer an internal HTTPS reverse
 * proxy and remove the exception after migration.
 */
export function shouldUseSecureAuthCookies(config: {
  nodeEnv?: string;
  nextAuthUrl?: string;
  qaHttpCookieException?: string;
}): boolean {
  if (config.nodeEnv !== "production") return false;
  const isApprovedQaHttpOrigin = config.nextAuthUrl === "http://10.12.10.76:3002";
  const qaOptIn = config.qaHttpCookieException === "true";
  return !(isApprovedQaHttpOrigin && qaOptIn);
}
