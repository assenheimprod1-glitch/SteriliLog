import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import test from "node:test";
import { defaultPreferences, type Business, type Cycle } from "../src/lib/domain";
import { csv } from "../src/lib/pdf/csv";
import { makeReport } from "../src/lib/pdf/report";

const started = "2026-12-07T09:00:00Z";
const business: Business = { id: "business", name: "סטודיו נועה · Салон Анна", timezone: "Asia/Jerusalem",
  default_sterilizer_id: "device", preferences: defaultPreferences };
const cycle: Cycle = {
  id: "cycle", business_id: "business", sterilizer_id: "device", operator_id: "operator", cycle_number: 1, device_cycle_number: "EX-14",
  operator_name_snapshot: "נועה כהן · Анна", sterilizer_name_snapshot: "אוטוקלב ראשי", sterilizer_model_snapshot: "MELAG Vacuklav 31 B+",
  serial_number_snapshot: "AB 321", program_id: null, program_snapshot: null, sterilization_method: "steam",
  started_at: started, ended_at: "2026-12-07T09:20:00Z", elapsed_seconds: 1200, actual_duration_seconds: 1080,
  actual_temperature: 134, actual_pressure: 2.1, pressure_unit: "bar", control_result: "not_checked",
  status: "completed", notes: 'הערות בדיקה, "один"', result_notes: "=1+1", faults: "no_faults", issue_description: "",
  signature_path: null, signed_at: null, cancellation_reason: null, created_at: started, updated_at: started,
  cycle_instruments: [{ id: "item", cycle_id: "cycle", instrument_type_id: "instrument", instrument_name_snapshot: "tweezers", quantity: 4 }],
};

test("CSV keeps international text and escapes quotes and spreadsheet formulas", () => {
  const result = csv(business, [cycle], "all");
  assert.equal(result.charCodeAt(0), 0xfeff);
  assert.match(result, /סטודיו נועה · Салон Анна/);
  assert.match(result, /""один""/);
  assert.match(result, /"'=1\+1"/);
});
test("landscape PDF supports trilingual columns and paginates long notes", async () => {
  const notes = ("חשוב לתעד את התוצאה בפועל. " + "Проверка результата и запись параметров. ").repeat(75);
  const data = await makeReport({
    business, cycles: [{ ...cycle, notes }, { ...cycle, id: "cycle-2", cycle_number: 2 }],
    language: "all", from: "2026-12-07", to: "2026-12-07", created: started, signatures: new Map(),
  });
  const pdf = Buffer.from(data).toString("latin1");
  assert.ok(pdf.startsWith("%PDF-"));
  assert.match(pdf, /\/MediaBox \[0 0 841\.8\d+ 595\.2\d+/);
  assert.ok((pdf.match(/\/Type \/Page\b/g) ?? []).length > 1);
  if (process.env.STERILILOG_REPORT_PREVIEW) await writeFile(process.env.STERILILOG_REPORT_PREVIEW, Buffer.from(data));
});
