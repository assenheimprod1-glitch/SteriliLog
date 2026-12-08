import { z } from "zod";
import { languages, faultOptions, defaultTimezone } from "./domain";

const label = z.string().trim().min(1).max(120);
const text = z.string().trim().max(3000);
const id = z.uuid();
const number = z.number().finite();
const temperature = number.min(-273.15).max(1000);
const pressure = number.min(0).max(10000);
const duration = z.int().min(1).max(10080 * 60);
const result = z.enum(["pass", "fail", "not_checked"]);
const fault = z.enum(faultOptions);
const language = z.enum(languages);
export const timezone = label.refine(value => {
  try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
});
export const startSchema = z.object({
  request_id: id, sterilizer_id: id, program_id: id.nullable(), method: label, notes: text,
  instruments: z.array(z.object({ id, quantity: z.int().min(1).max(10000) })).min(1).max(100),
}).refine(data => new Set(data.instruments.map(item => item.id)).size === data.instruments.length, { path: ["instruments"] });
const readings = {
  actual_temperature: temperature, actual_pressure: pressure, pressure_unit: label.max(24),
  actual_duration_seconds: duration, control_result: result, faults: fault, issue_description: text,
  result_notes: text, device_cycle_number: z.string().trim().max(120),
};
const issueRequired = (value: { control_result: string; faults: string; issue_description: string }) =>
  (value.control_result !== "fail" && value.faults !== "other") || value.issue_description.length > 0;
export const finishSchema = z.object({
  ...readings, request_id: id, signature: z.string().max(350000).regex(/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/),
}).refine(issueRequired, { path: ["issue_description"] });
export const correctionSchema = z.object({ ...readings, request_id: id, reason: text.min(1) })
  .refine(issueRequired, { path: ["issue_description"] });
export const cancelSchema = z.object({ reason: text.min(1) });
export const sterilizerSchema = z.object({
  id: id.optional(), name: label, manufacturer: label, model: label, serial_number: label,
  default_method: label, is_active: z.boolean(),
});
export const profileSchema = z.object({ full_name: label, preferred_language: language });
export const instrumentSchema = z.object({ id: id.optional(), name: label, is_active: z.boolean(), default_quantity: z.int().min(1).max(10000) });
export const preferencesSchema = z.object({
  methods: z.array(label).min(1).max(30), temperatures: z.array(temperature).max(30), pressures: z.array(pressure).max(30),
  pressure_unit: label.max(24), report_language: z.enum(["he", "en", "ru", "all"]),
});
export const businessSchema = z.object({
  name: label, timezone, default_sterilizer_id: id.nullable(), preferences: preferencesSchema,
});
export const programSchema = z.object({
  id: id.optional(), sterilizer_id: id, name: label, method: label, is_default: z.boolean(), is_active: z.boolean(),
  target_temperature: temperature.nullable(), target_pressure: pressure.nullable(),
  pressure_unit: label.max(24), expected_duration_seconds: duration.nullable(),
});
export const onboardingSchema = z.object({
  business: label, profile: profileSchema, timezone: timezone.default(defaultTimezone), sterilizer: sterilizerSchema.omit({ id: true }),
  program: z.string().trim().max(120), instruments: z.array(label).min(1).max(50),
});
export const dateSchema = z.iso.date();
export type StartInput = z.infer<typeof startSchema>;
export type FinishInput = z.infer<typeof finishSchema>;
export type CorrectionInput = z.infer<typeof correctionSchema>;
