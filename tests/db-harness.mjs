import { PGlite } from "@electric-sql/pglite";
import { readdir, readFile } from "node:fs/promises";

export async function database() {
  const db = await PGlite.create();
  await db.exec(`
    create role authenticated;
    create role anon;
    create schema auth;
    create schema storage;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    create table storage.buckets (id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage,auth to authenticated,anon;
    grant select,insert on storage.objects to authenticated;
  `);
  const migrations = new URL("../supabase/migrations/", import.meta.url);
  const filenames = (await readdir(migrations)).filter(name => /^\d{14}_.+\.sql$/.test(name)).sort();
  for (const name of filenames) {
    await db.exec(await readFile(new URL(name, migrations), "utf8"));
  }
  return db;
}
