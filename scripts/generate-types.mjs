import { database } from "../tests/db-harness.mjs";
import { writeFile } from "node:fs/promises";

const db = await database();
const { rows: columns } = await db.query(`
  select table_name,column_name,is_nullable,column_default,data_type,udt_name
  from information_schema.columns where table_schema='public' order by table_name,ordinal_position
`);
const { rows: relations } = await db.query(`
  select conname as name, rel_src.relname as source, rel_dest.relname as target,
    array(select attname::text from unnest(conkey) ord(k) join pg_attribute on attrelid=conrelid and attnum=k) as cols,
    array(select attname::text from unnest(confkey) ord(k) join pg_attribute on attrelid=confrelid and attnum=k) as refs
  from pg_constraint join pg_class rel_src on rel_src.oid=conrelid join pg_class rel_dest on rel_dest.oid=confrelid
  join pg_namespace ns on ns.oid=rel_src.relnamespace
  where contype='f' and ns.nspname='public' and rel_dest.relname<>'users' order by conname
`);
const { rows: enums } = await db.query(`
  select typname,array_agg(enumlabel::text order by enumsortorder) as values from pg_enum join pg_type on enumtypid=pg_type.oid group by typname order by typname
`);
const { rows: functions } = await db.query(`
  select proname, proargnames as args, pronargdefaults as defaults, proretset as is_set, format_type(prorettype,null) as result_type,
    array(select format_type(item,null) from unnest(proargtypes) item) as arg_types
  from pg_proc join pg_namespace on pronamespace=pg_namespace.oid where nspname='public' order by proname
`);
const type = (value, udt = value) => {
  if (value.endsWith("[]")) return type(value.slice(0,-2)) + "[]";
  if (value === "jsonb") return "Json";
  if (value === "boolean") return "boolean";
  if (["bigint","integer","numeric"].includes(value)) return "number";
  if (enums.some(row => row.typname === udt)) return 'Database["public"]["Enums"][' + JSON.stringify(udt) + "]";
  return "string";
};
const output = ["// Generated from the migrated PostgreSQL catalog by scripts/generate-types.mjs.",
  "export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];",
  "export type Database = {", "  public: {", "    Tables: {"];
for (const table of new Set(columns.map(col => col.table_name))) {
  const fields = columns.filter(col => col.table_name === table);
  output.push("      " + table + ": {");
  for (const mode of ["Row","Insert","Update"]) {
    output.push("        " + mode + ": {");
    for (const field of fields) {
      const optional = mode === "Update" || (mode === "Insert" && (field.column_default !== null || field.is_nullable === "YES"));
      output.push("          " + field.column_name + (optional ? "?: " : ": ") + type(field.data_type,field.udt_name) + (field.is_nullable === "YES" ? " | null" : "") + ";");
    }
    output.push("        };");
  }
  const links = relations.filter(row => row.source === table).map(row =>
    "{ foreignKeyName: " + JSON.stringify(row.name) + "; columns: " + JSON.stringify(row.cols) +
    "; isOneToOne: false; referencedRelation: " + JSON.stringify(row.target) + "; referencedColumns: " + JSON.stringify(row.refs) + " }");
  output.push("        Relationships: [" + links.join(", ") + "];", "      };");
}
output.push("    };", "    Views: Record<never, never>;", "    Functions: {");
for (const fn of functions) {
  const args = fn.args.map((arg,i) => arg + (i >= fn.args.length - fn.defaults ? "?: " : ": ") + type(fn.arg_types[i])).join("; ");
  output.push("      " + fn.proname + ": { Args: { " + args + " }; Returns: " + type(fn.result_type) + (fn.is_set ? "[]" : "") + " };");
}
output.push("    };", "    Enums: {");
for (const row of enums) output.push("      " + row.typname + ": " + row.values.map(value => JSON.stringify(value)).join(" | ") + ";");
output.push("    };", "    CompositeTypes: Record<never, never>;", "  };", "};", "");
await writeFile(new URL("../src/lib/supabase/database.ts", import.meta.url), output.join("\n"));
await db.close();
