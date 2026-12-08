export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const configured = Boolean(supabaseUrl && supabaseKey);
export const demoMode = process.env.NODE_ENV === "development" && !supabaseUrl && !supabaseKey;
export const noStore = { "Cache-Control": "private, no-store" };
