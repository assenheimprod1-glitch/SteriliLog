function httpUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

function localHost(hostname: string) {
  if (hostname === "localhost" || hostname === "[::1]") return true;
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(hostname)) return false;
  const [first, second] = hostname.split(".").map(Number);
  return first === 127 || first === 10 || (first === 192 && second === 168) ||
    (first === 172 && second >= 16 && second <= 31);
}

export function googleAuthOrigin(requestOrigin: string | null, env = process.env) {
  const requested = httpUrl(requestOrigin);
  const configured = httpUrl(env.NEXT_PUBLIC_APP_URL);

  // In development the verifier cookie and callback must use the same LAN
  // address when the browser opens the app from another device.
  if (env.NODE_ENV === "development" && requested && localHost(requested.hostname)) return requested.origin;

  if (configured && !localHost(configured.hostname)) return configured.origin;
  if (env.VERCEL_PROJECT_PRODUCTION_URL) {
    return httpUrl(`https://${env.VERCEL_PROJECT_PRODUCTION_URL}`)?.origin ?? null;
  }
  return configured && requested?.origin === configured.origin ? configured.origin : null;
}
