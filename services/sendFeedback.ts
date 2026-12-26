import type {User} from "firebase/auth";

export async function sendFeedback(user: User, message: string) {
  const token = await user.getIdToken();
  const response = await fetch("/api/sendEmail", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({message})
  });
  return response.ok;
}
