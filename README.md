# SteriliLog

SteriliLog is a mobile-first sterilization log for autoclave operators. It records when an operator starts and stops a cycle, then requires the operator to enter the device readings, choose a control result, and sign the record. A program preset supplies reference targets. Readings and control results come from the device and the operator.

The interface defaults to Hebrew and supports English and Russian. PDF reports support all three languages and right-to-left text. The workspace uses `Asia/Jerusalem` by default. Dates in reports and history follow the business time zone.

## Run locally

Use Node.js 24 LTS and npm. On PowerShell, use `npm.cmd` if script execution is disabled.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). When both Supabase variables are absent, the development server automatically opens a local demo with fictional business data and a separate workspace per browser session. The demo data lives in the ignored `.sterililog-demo/` folder. Use a new browser profile for a fresh demo. Production builds require Supabase credentials to sign in.

## Configure Supabase

1. Create or select a Supabase project and open its Connect panel. Copy the project URL and its publishable API key.
2. Copy `.env.example` to `.env.local` and enter both values. Keep `NEXT_PUBLIC_APP_URL=http://localhost:3000` for local development.
3. Link the Supabase CLI to the intended project and apply the migration.

   ```sh
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push --linked
   ```

4. Verify the `signatures` Storage bucket is private. The migration creates it with PNG-only uploads, a size limit, and membership-based policies.
5. Check the project's Data API exposes `public` and keeps `private` outside its exposed schemas. The migration grants individual permissions to `authenticated` and enables RLS on all application tables.

To use the local Supabase stack, start Docker and run `npx supabase start`. Use the displayed API URL and publishable key in `.env.local`. Run `npx supabase db reset` to recreate a disposable local database from the migration. The reset removes existing local data. The SQL integration suite runs without Docker and creates its own temporary PostgreSQL schema.

## Configure Google OAuth

1. In Google Cloud Console, select your project, configure the OAuth consent screen, and create a **Web application** OAuth client. Add your Google test users if the consent screen is in Testing.
2. Under **Authorized redirect URIs**, enter the callback URL displayed for the Google provider in Supabase, usually `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`. For the CLI stack, enable local Google in `supabase/config.toml`, export the two variables named there, and use `http://127.0.0.1:54321/auth/v1/callback` as the Google callback.
3. In Supabase **Authentication → Sign In / Providers → Google**, enable Google and enter the client ID and secret. Keep the OAuth secret in Supabase. SteriliLog requests `openid email profile`.
4. In Supabase **Authentication → URL Configuration**, set **Site URL** to your canonical deployed domain. Add `http://localhost:3000/auth/callback` and `https://YOUR_APP_DOMAIN/auth/callback` to **Redirect URLs** as applicable.
5. Sign in with a Google test account. Verify the name is populated on the first onboarding step, complete all three steps, refresh the dashboard, and sign out. Repeat with a second unrelated account to verify workspace isolation on the deployed stack.

The Google callback terminates at Supabase. Supabase returns the authorization code to the application's `/auth/callback` route, which exchanges it for an SSR session. [Supabase Google OAuth guide](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Supabase redirect URL guide](https://supabase.com/docs/guides/auth/redirect-urls)

For phone testing on the same Wi-Fi, run `npm run dev -- --hostname 0.0.0.0` and open the computer's LAN address on the phone. Add the exact LAN callback, for example `http://192.168.1.20:3000/auth/callback`, to Supabase **Redirect URLs**. For the installed app, use the deployed HTTPS address and its exact callback.

## Deploy on Vercel

1. Push the repository to your Git provider and import it as a Next.js project in Vercel. Select Node.js 24.x and use the default build command.
2. Add all three variables from `.env.example` in the Production environment. Set `NEXT_PUBLIC_APP_URL` to the canonical HTTPS origin. For a preview environment, use its stable HTTPS origin and corresponding Supabase redirect URL.
3. Apply the migration to the target Supabase project and configure Google before deploying. Redeploy when public build-time variables change.
4. Verify sign-in, onboarding, a complete cycle, signature display, and PDF download on the deployment. [Next.js on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs)

## Daily use and offline behavior

- Select the instruments and quantities, then start the cycle. The server assigns the number and start time. Every device calculates elapsed time from that timestamp.
- Finish the cycle, enter the actual temperature, pressure, and duration, choose the indicator result, and sign. A failed result requires a description. An unchecked result remains visible as awaiting verification.
- Use **History** to reopen a record or submit a correction with a reason. The audit trail keeps the previous and new values, the author, and the timestamp. The original signature stays linked to the original record.
- Use **Reports** for date-range PDF or CSV exports. PDF export includes signatures. CSV includes the record data in spreadsheet-friendly UTF-8. PDF exports support up to 500 records per request. CSV exports support up to 10,000.
- A connection is required to start an official cycle. A device can keep timing an active cycle, keep unfinished form data, and queue a stop or completion during a temporary outage. After reconnecting, open the app with the same account to sync. An offline stop records both the observed device time and the time it reached the server for review.
- Offline drafts and submissions are stored in the current browser profile, including any unsent signature. Signing out hides the offline timer. Drafts and pending submissions become available again when the same operator signs in on that browser.
- On Android in Chrome, open the browser menu and choose **Install app** or **Add to Home screen**. On iOS in Safari, tap **Share**, then **Add to Home Screen**. The service worker needs HTTPS or localhost. It caches public static assets and an offline timer page. Authenticated responses and generated reports are served with private, no-store headers.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run test:db
npx playwright install chromium
npm run test:e2e
npm run test:oauth
npm run build
```

Set `PLAYWRIGHT_CHANNEL=msedge` to use an installed Microsoft Edge instead. The browser suite needs a demo server with both Supabase variables unset. The OAuth suite uses a local protocol fixture to check Google identity scopes, PKCE, callback, persistent login, onboarding, and logout. The database suite applies the real migration using PGlite and tests two independent businesses, operator and viewer permissions, row isolation, status transitions, idempotency, corrections, and private signature policies. For hosted acceptance, run the Google sign-in and two-account smoke check above and test installation on physical Android and iOS devices.

Regenerate database types after changing the migration with `node scripts/generate-types.mjs`. The script reads the migrated PostgreSQL catalog. Regenerate application icons with `node scripts/generate-icons.mjs`. The embedded PDF fonts use the SIL Open Font License in `src/lib/pdf/fonts/OFL.txt`.
