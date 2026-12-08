import assert from "node:assert/strict";
import test from "node:test";
import { clock, dateBoundary, dates, displayStatus, elapsedSeconds } from "../src/lib/domain";
import { finishSchema, startSchema } from "../src/lib/validation";
import { getFilters } from "../src/lib/data/shared";
import { translate } from "../src/lib/i18n";

const start = "2026-12-07T09:00:11.300Z";
test("timer derives the duration from a persisted timestamp", () => {
  assert.equal(clock(elapsedSeconds(start, Date.parse("2026-12-07T11:02:14.400Z"))), "02:02:03");
  assert.equal(elapsedSeconds(start, Date.parse(start) - 500), 0);
});
test("date filters use calendar days in the business time zone, including DST", () => {
  const zone = "America/New_York";
  const range = getFilters({ period: "custom", from: "2026-03-08", to: "2026-03-08" }, zone);
  assert.equal(range.from, "2026-03-08T05:00:00.000Z");
  assert.equal(range.to, "2026-03-09T04:00:00.000Z");
  assert.deepEqual(dates("Asia/Jerusalem", "week", new Date("2026-12-06T23:00:00Z")), { from: "2026-12-01", to: "2026-12-07" });
  assert.equal(dateBoundary("2026-12-07", "Asia/Jerusalem"), "2026-12-06T22:00:00.000Z");
});
test("start validates distinct instruments and positive quantities", () => {
  const id = crypto.randomUUID();
  const input = { request_id: crypto.randomUUID(), sterilizer_id: crypto.randomUUID(), program_id: null, method: "steam", notes: "" };
  assert.equal(startSchema.safeParse({ ...input, instruments: [{ id, quantity: 2 }] }).success, true);
  assert.equal(startSchema.safeParse({ ...input, instruments: [{ id, quantity: 0 }] }).success, false);
  assert.equal(startSchema.safeParse({ ...input, instruments: [{ id, quantity: 2 }, { id, quantity: 3 }] }).success, false);
});
test("completion requires measured values, an explicit result and a signature", () => {
  const readings = { request_id: crypto.randomUUID(), actual_temperature: 132, actual_pressure: 2.1, pressure_unit: "bar",
    actual_duration_seconds: 1320, faults: "no_faults", issue_description: "", result_notes: "", device_cycle_number: "" };
  assert.equal(finishSchema.safeParse({ ...readings, control_result: "pass" }).success, false);
  const signature = "data:image/png;base64,AAAA";
  assert.equal(finishSchema.safeParse({ ...readings, signature }).success, false);
  assert.equal(finishSchema.safeParse({ ...readings, signature, control_result: "fail" }).success, false);
  assert.equal(finishSchema.safeParse({ ...readings, signature, control_result: "fail", issue_description: "Indicator failure" }).success, true);
  assert.equal(finishSchema.safeParse({ ...readings, signature, control_result: "not_checked" }).success, true);
  assert.equal(displayStatus({ status: "completed", control_result: "not_checked" }), "not_checked");
});
test("all three languages translate the primary actions", () => {
  assert.equal(translate("he")("start"), "התחלת מחזור");
  assert.equal(translate("en")("saveCycle"), "Save cycle");
  assert.equal(translate("ru")("pass"), "Пройдено");
});
