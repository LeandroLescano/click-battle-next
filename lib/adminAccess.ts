export type VerifiedSession = {
  clickBattleAdmin?: unknown;
  email?: string;
  email_verified?: boolean;
};

export function configuredAdminEmails(value?: string): string[] {
  return (value ?? "")
    .split(",")
    .map((address) => address.trim().toLowerCase())
    .filter(Boolean);
}

export async function checkAdminAccess(
  request: Request,
  verify: (token: string) => Promise<VerifiedSession>,
  addresses: readonly string[]
) {
  const reply = (status: number) =>
    new Response(null, {
      status,
      headers: {"Cache-Control": "private, no-store"}
    });
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply(401);
  try {
    const session = await verify(token);
    const allowed =
      session.clickBattleAdmin === true ||
      (session.email_verified === true &&
        session.email &&
        addresses.includes(session.email.toLowerCase()));
    return reply(allowed ? 204 : 403);
  } catch {
    return reply(401);
  }
}
