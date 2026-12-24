import { createClient } from "@supabase/supabase-js";

/** Server-side Supabase client – uses service role key for auth verification */
export function createServerClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
}

/** Verify a Supabase access token and return the user, or null */
export async function verifyToken(token: string) {
  const sb = createServerClient();
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}
