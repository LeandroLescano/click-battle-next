export const MAX_MESSAGE_LENGTH = 2000;

export function escapeEmailText(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

type Feedback = {author: string; message: string};
type ContactServices = {
  verify: (token: string) => Promise<{email?: string}>;
  deliver: (feedback: Feedback) => Promise<void>;
};

export async function handleFeedback(
  request: Request,
  {verify, deliver}: ContactServices
) {
  const failure = (status: number) =>
    Response.json({status: "failure"}, {status});
  const body: unknown = await request.json().catch(() => null);
  const message =
    body &&
    typeof body === "object" &&
    "message" in body &&
    typeof body.message === "string"
      ? body.message.trim()
      : "";
  if (!message || message.length > MAX_MESSAGE_LENGTH) return failure(400);

  // The sender is the authenticated account, never a caller-supplied label.
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return failure(401);
  const identity = await verify(token).catch(() => null);
  if (!identity) return failure(401);
  const author = identity.email?.trim();
  if (!author || /[\r\n]/.test(author)) return failure(403);

  try {
    await deliver({author, message});
    return Response.json({status: "success"});
  } catch {
    return failure(500);
  }
}
