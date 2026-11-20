/** Only a validated ID from the successful create response may enter a profile URL. */
export function readCreatedStakeholderId(response: unknown): string | null {
  if (!response || typeof response !== "object" || !("data" in response)) return null;
  const data = response.data;
  if (!data || typeof data !== "object" || !("id" in data)) return null;
  return typeof data.id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(data.id)
    ? data.id
    : null;
}

export type CreatedStakeholderNotice = {
  id: string | null;
  name: string;
};
