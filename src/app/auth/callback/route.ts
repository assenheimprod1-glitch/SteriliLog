import { NextResponse, type NextRequest } from "next/server";
import { serverSupabase } from "@/lib/supabase/server";
import { configured, noStore } from "@/lib/supabase/config";

export async function GET(request: NextRequest) {
  const url = new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000");
  const code = request.nextUrl.searchParams.get("code");
  if (code && configured) {
    const db = await serverSupabase();
    const { data, error } = await db.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      const { data: profile } = await db.from("profiles").select("preferred_language").eq("id", data.user.id).single();
      const { data: membership } = await db.from("business_members").select("id").eq("user_id", data.user.id).limit(1).maybeSingle();
      const response = NextResponse.redirect(new URL(membership ? "/dashboard" : "/onboarding", url), { headers: noStore });
      if (membership && profile) response.cookies.set("sterililog-language", profile.preferred_language, { path: "/", sameSite: "lax", maxAge: 31536000 });
      return response;
    }
  }
  return NextResponse.redirect(new URL("/login?error=oauth", url), { headers: noStore });
}
