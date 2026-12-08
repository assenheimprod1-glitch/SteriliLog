import { createServer } from "node:http";
import { createHash, createHmac, randomUUID } from "node:crypto";

const id = randomUUID();
const secret = randomUUID();
const user = {
  id, aud: "authenticated", role: "authenticated", email: "google-user@example.test", created_at: new Date().toISOString(),
  app_metadata: { provider: "google", providers: ["google"] }, user_metadata: { name: "Google Operator" },
};
const profile = { id, full_name: "Google Operator", email: user.email, preferred_language: "he", avatar_url: null };
let business = null;
let sterilizer = null;
let instruments = [];
let accessToken;
let challenge;
let code;
const base64 = data => Buffer.from(JSON.stringify(data)).toString("base64url");
const body = async request => {
  const parts = [];
  for await (const chunk of request) parts.push(chunk);
  return JSON.parse(Buffer.concat(parts).toString("utf8"));
};
function json(res, value, status = 200) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(value));
}
function session() {
  const iat = Math.floor(Date.now() / 1000);
  const payload = base64({ sub: id, aud: "authenticated", role: "authenticated", iat, exp: iat + 3600, iss: "http://127.0.0.1:3043/auth/v1" });
  const jwt = base64({ alg: "HS256", typ: "JWT" }) + "." + payload;
  accessToken = jwt + "." + createHmac("sha256", secret).update(jwt).digest("base64url");
  return { user, access_token: accessToken, token_type: "bearer", expires_in: 3600, refresh_token: randomUUID() };
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1:3043");
    const path = url.pathname;
    if (path === "/health") return json(res, { ok: true });
    if (path === "/auth/v1/authorize") {
      const redirect = url.searchParams.get("redirect_to");
      challenge = url.searchParams.get("code_challenge");
      const scopes = new Set(url.searchParams.get("scopes")?.split(" "));
      if (url.searchParams.get("provider") !== "google" ||
        (redirect !== "http://127.0.0.1:3042/auth/callback" && redirect !== "http://localhost:3042/auth/callback") ||
        !challenge || scopes.size !== 3 || ["openid", "email", "profile"].some(scope => !scopes.has(scope))) return json(res, { error: "Invalid OAuth parameters" }, 400);
      code = randomUUID();
      // Playwright exercises the real app callback and Supabase SDK's PKCE exchange.
      res.writeHead(302, { Location: redirect + "?code=" + code });
      return res.end();
    }
    if (path === "/auth/v1/token" && url.searchParams.get("grant_type") === "pkce") {
      const payload = await body(req);
      if (payload.auth_code !== code || typeof payload.code_verifier !== "string" ||
        createHash("sha256").update(payload.code_verifier).digest("base64url") !== challenge) return json(res, { error: "Invalid code or verifier" }, 400);
      code = null;
      return json(res, session());
    }
    if (path === "/auth/v1/.well-known/jwks.json") return json(res, { keys: [] });
    if (!accessToken || req.headers.authorization !== "Bearer " + accessToken) return json(res, { message: "Authentication required" }, 401);
    if (path === "/auth/v1/user") return json(res, user);
    if (path === "/auth/v1/logout") { accessToken = null; res.writeHead(204); return res.end(); }
    if (path === "/rest/v1/profiles") return json(res, profile);
    if (path === "/rest/v1/business_members") {
      const embed = url.searchParams.get("select")?.includes("businesses(");
      return json(res, business ? [{ id, business_id: business.id, role: "owner",
        ...(embed && { businesses: business, profiles: profile }) }] : []);
    }
    if (path === "/rest/v1/businesses") return json(res, business);
    if (path === "/rest/v1/sterilizers") return json(res, sterilizer ? [sterilizer] : []);
    if (path === "/rest/v1/instrument_types") return json(res, instruments);
    if (path === "/rest/v1/sterilization_programs" || path === "/rest/v1/sterilization_cycles") return json(res, []);
    if (path === "/rest/v1/rpc/cycle_history") return json(res, { total: 0, cycles: [] });
    if (path === "/rest/v1/rpc/dashboard_counts") return json(res, { total: 0, completed: 0, pass: 0, fail: 0, pending: 0 });
    if (path === "/rest/v1/rpc/setup_workspace") {
      const { p } = await body(req);
      sterilizer = { ...p.sterilizer, id: randomUUID(), business_id: randomUUID() };
      business = { id: sterilizer.business_id, name: p.business, timezone: p.timezone, default_sterilizer_id: sterilizer.id };
      Object.assign(profile, p.profile);
      instruments = p.instruments.map((name, index) => ({
        id: randomUUID(), name, sort_order: index, default_quantity: 1, is_active: true, business_id: business.id,
      }));
      return json(res, business.id);
    }
    return json(res, { message: "Unexpected URL " + path }, 404);
  } catch (error) {
    console.error(error);
    return json(res, { message: "Test provider error" }, 500);
  }
}).listen(3043, "127.0.0.1");
