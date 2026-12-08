import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { configured, supabaseKey, supabaseUrl } from "./config";
import type { Database } from "./database";

export async function serverSupabase() {
  if (!configured || !supabaseUrl || !supabaseKey) throw new Error("Supabase configuration is missing");
  const jar = await cookies();
  return createServerClient<Database>(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(values) {
        try { values.forEach(({ name, value, options }) => jar.set(name, value, options)); }
        catch { /* The proxy refreshes cookies for Server Components. */ }
      },
    },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
}
