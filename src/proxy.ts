import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { demoMode, noStore, supabaseKey, supabaseUrl } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  if (demoMode) {
    const existing = request.cookies.get("sterililog-demo")?.value;
    if (existing && /^[0-9a-f-]{36}$/.test(existing)) return NextResponse.next();
    const id = crypto.randomUUID();
    request.cookies.set("sterililog-demo", id);
    const response = NextResponse.next({ request: { headers: request.headers } });
    response.cookies.set("sterililog-demo", id, { httpOnly: true, sameSite: "lax", path: "/" });
    return response;
  }
  let response = NextResponse.next({ request: { headers: request.headers } });
  if (!supabaseKey || !supabaseUrl) return response;
  const client = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values, headers) {
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: { headers: request.headers } });
        values.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });
  if (request.nextUrl.pathname !== "/auth/callback") await client.auth.getClaims();
  Object.entries(noStore).forEach(([name, value]) => response.headers.set(name, value));
  return response;
}

export const config = { matcher: ["/", "/login", "/auth/:path*", "/onboarding", "/dashboard", "/cycles/:path*", "/history", "/settings", "/reports", "/api/:path*"] };
