// Real log in on the LOCAL Supabase with a test phone code (supabase/config.jsonc), the same way
// the apps do. Used by `pnpm local:seed` and `pnpm local:token`. No bypass: the API still checks
// a real signed token.
import { checkLocalSupabase, demo } from "./seed-local-plan";

export interface LocalSession {
  userId: string;
  accessToken: string;
}

export async function logIn(
  supabaseUrl: string,
  key: string,
  phone: string,
): Promise<LocalSession> {
  // Checked here too, so no future caller can send the demo phone and code to a hosted project
  const problem = checkLocalSupabase({ supabaseUrl, key });
  if (problem) throw new Error(problem);
  const call = async (path: string, body: object) => {
    const response = await fetch(`${supabaseUrl}/auth/v1/${path}`, {
      method: "POST",
      headers: { apikey: key, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`Log in ${path} for ${phone}: ${response.status}`);
    return (await response.json()) as { user?: { id: string }; access_token?: string };
  };
  await call("otp", { phone });
  const answer = await call("verify", { phone, token: demo.code, type: "sms" });
  if (!answer.user?.id || !answer.access_token)
    throw new Error(`Log in for ${phone} gave no session`);
  return { userId: answer.user.id, accessToken: answer.access_token };
}
