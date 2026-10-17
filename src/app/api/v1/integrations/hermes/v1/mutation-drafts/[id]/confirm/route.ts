import { hermesApiError } from "@/modules/integrations/hermes/http";

export async function POST() {
  return hermesApiError(503, "POLICY_BLOCKED");
}
