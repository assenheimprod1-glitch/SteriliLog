import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { database } from "./db-harness.mjs";

const db = await database();
const identities = { alice: randomUUID(), bob: randomUUID(), operator: randomUUID(), viewer: randomUUID() };
async function as(user) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [identities[user] ?? ""]);
  await db.exec("set role " + (user ? "authenticated" : "anon"));
}
const query = (text, params = []) => db.query(text, params);
const row = async (text, params = []) => (await query(text, params)).rows[0];
const rpc = async (name, payload) => (await row("select public." + name + "($1::jsonb) as id", [JSON.stringify(payload)])).id;
const assertRejected = async (promise, message) => assert.rejects(promise, error => message.test(error.message));
try {
  for (const [name, id] of Object.entries(identities)) await query(
    "insert into auth.users values ($1,$2,$3)", [id, name + "@example.test", JSON.stringify({ full_name: name })],
  );
  const setup = name => ({
    business: name, profile: { full_name: name, preferred_language: "he" }, timezone: "Asia/Jerusalem",
    sterilizer: { name: "Autoclave", manufacturer: "MELAG", model: "Demo Model", serial_number: "S-100", default_method: "steam", is_active: true },
    instruments: ["tweezers", "manicure"], program: "Preset",
  });
  await as("alice");
  assert.equal((await row("select full_name from profiles")).full_name, "alice", "OAuth profile name is populated from identity metadata");
  const business = await rpc("setup_workspace", setup("Alice salon"));
  assert.equal(await rpc("setup_workspace", setup("Ignored retry")), business);
  const device = await row("select id from sterilizers");
  const instrument = await row("select id,name from instrument_types where name='tweezers'");
  const program = await row("select id from sterilization_programs");

  await as("bob");
  assert.equal((await query("select * from businesses")).rows.length, 0);
  const bobBusiness = await rpc("setup_workspace", setup("Bob salon"));
  assert.notEqual(business, bobBusiness);
  const bobDevice = await row("select id from sterilizers");
  const bobInstrument = await row("select id from instrument_types");
  const start = { request_id: randomUUID(), method: "steam", notes: "First load", sterilizer_id: device.id,
    program_id: program.id, instruments: [{ id: instrument.id, quantity: 3 }] };
  await assertRejected(rpc("start_cycle", start), /unauthorized/);
  await assertRejected(query("insert into business_members(business_id,user_id,role) values($1,$2,'owner')", [business,identities.bob]), /permission denied/);
  assert.equal((await query("select id from sterilizers where id=$1",[device.id])).rows.length, 0);
  await rpc("start_cycle", { ...start, request_id: randomUUID(), sterilizer_id: bobDevice.id, program_id: null,
    instruments: [{ id: bobInstrument.id, quantity: 2 }] });

  await db.exec("reset role");
  await query("insert into business_members(business_id,user_id,role) values($1,$2,'operator'),($1,$3,'viewer')", [business,identities.operator,identities.viewer]);
  await as("viewer");
  assert.equal((await query("select * from businesses")).rows.length, 1);
  await assertRejected(rpc("start_cycle", start), /unauthorized/);
  assert.equal((await query("update businesses set name='Changed' where id=$1 returning id",[business])).rows.length, 0);

  await as("operator");
  await assertRejected(rpc("start_cycle", { ...start, instruments: [{ id: bobInstrument.id, quantity: 1 }] }), /invalid_instruments/);
  await assertRejected(rpc("start_cycle", { ...start, instruments: [{ id: instrument.id, quantity: 0 }] }), /quantity/);
  const id = await rpc("start_cycle", start);
  assert.equal(await rpc("start_cycle", start), id);
  await assertRejected(rpc("start_cycle",{ ...start, request_id: randomUUID() }), /active_exists/);
  const first = await row("select * from sterilization_cycles where id=$1", [id]);
  assert.equal(Number(first.cycle_number), 1);
  assert.equal(first.control_result, null);
  assert.equal(first.actual_temperature, null);
  assert.equal(first.status, "in_progress");
  assert.equal(first.operator_id, identities.operator);
  assert.equal((await query("select * from sterilization_cycles")).rows.length, 1);
  await assertRejected(query("update sterilization_cycles set status='completed' where id=$1",[id]), /permission denied/);

  await as("bob");
  assert.equal((await query("select id from cycle_instruments where cycle_id=$1", [id])).rows.length, 0);
  await assertRejected(query("select stop_cycle($1)",[id]), /not_found/);
  await as("operator");
  assert.equal((await row("select stop_cycle($1) as id",[id])).id, id);
  const stopped = await row("select ended_at,status from sterilization_cycles where id=$1",[id]);
  assert.equal(stopped.status,"awaiting_results");
  await row("select stop_cycle($1)",[id]);
  assert.deepEqual((await row("select ended_at from sterilization_cycles where id=$1",[id])).ended_at, stopped.ended_at);

  const complete = { request_id: randomUUID(), actual_temperature: 134, actual_pressure: 2.1,
    actual_duration_seconds: 1200, pressure_unit: "bar", faults: "no_faults", issue_description: "",
    result_notes: "", device_cycle_number: "" };
  const save = fields => row("select record_results($1,$2::jsonb) as id",[id,JSON.stringify(fields)]);
  await assertRejected(save({ ...complete, control_result: "pass" }), /signature_required/);
  const path = [business,id,identities.operator,complete.request_id + ".png"].join("/");
  await query("insert into storage.objects(bucket_id,name) values('signatures',$1)",[path]);
  await assertRejected(save(complete), /check constraint/);
  await assertRejected(save({ ...complete, control_result: "fail" }), /check constraint/);
  assert.equal((await save({ ...complete, control_result: "not_checked" })).id,id);
  assert.equal((await save({ ...complete, control_result: "not_checked" })).id,id);
  const counts = (await row("select dashboard_counts($1,now()-interval '1 day',now()+interval '1 hour') as info",[business])).info;
  assert.deepEqual(counts,{total:1,completed:1,pass:0,fail:0,pending:1});

  await as("bob");
  assert.equal((await query("select name from storage.objects")).rows.length,0);
  await as("viewer");
  assert.equal((await query("select name from storage.objects")).rows.length,1);
  await assertRejected(query("select record_results($1,$2,true)",[id,JSON.stringify(complete)]), /not_found/);

  await as("alice");
  const correction = { ...complete, request_id: randomUUID(), control_result:"fail", faults:"indicator_failure",
    issue_description:"Indicator did not change", reason:"Indicator result entered after review" };
  const correct = p => row("select record_results($1,$2::jsonb,true) as id",[id,JSON.stringify(p)]);
  assert.equal((await correct(correction)).id,id);
  assert.equal((await correct(correction)).id,id);
  const audit = await row("select * from cycle_audit_logs where cycle_id=$1",[id]);
  assert.equal(audit.previous_values.control_result,"not_checked");
  assert.equal(audit.new_values.control_result,"fail");
  assert.equal(audit.user_id,identities.alice);
  assert.equal(audit.reason,correction.reason);
  await assertRejected(query("delete from cycle_audit_logs"), /permission denied/);
  await query("update sterilizers set model='Changed' where id=$1",[device.id]);
  await query("update instrument_types set name='Changed' where id=$1",[instrument.id]);
  const history = (await row("select cycle_history($1,result=>'fail',search=>'tweezers') as data",[business])).data;
  assert.equal(history.total,1);
  assert.equal(history.cycles[0].sterilizer_model_snapshot,"Demo Model");
  assert.equal(history.cycles[0].cycle_instruments[0].instrument_name_snapshot,"tweezers");
  assert.equal((await row("select cycle_history($1,page_size=>1,page_offset=>1) as data",[business])).data.cycles.length,0);

  const second = await rpc("start_cycle",{ ...start, request_id:randomUUID() });
  assert.equal(Number((await row("select cycle_number from sterilization_cycles where id=$1",[second])).cycle_number),2);
  await assertRejected(query("select stop_cycle($1,cancellation=>'  ')",[second]), /check constraint/);
  await query("select stop_cycle($1,cancellation=>'Manual cancellation')",[second]);
  assert.equal((await row("select status from sterilization_cycles where id=$1",[second])).status,"cancelled");

  await db.exec("reset role");
  await assertRejected(query("update sterilization_cycles set status='in_progress',ended_at=null where id=$1",[second]), /invalid_transition/);
  await as(null);
  await assertRejected(query("select * from sterilization_cycles"), /permission denied/);
  await assertRejected(query("select cycle_history($1)",[business]), /permission denied/);
  console.log("Database checks passed for two independent businesses, an operator and a viewer.");
} finally { await db.close(); }
