import { readFile } from "node:fs/promises";
import path from "node:path";
import { jsPDF } from "jspdf";
import bidiFactory from "bidi-js";
import { clock, displayStatus, formatDate, type Business, type Cycle, type Language } from "../domain";
import { translate } from "../i18n";

const bidi = bidiFactory();
const fonts = ["NotoSans-Regular", "NotoSansHebrew-Regular"] as const;
const hebrew = /[\u0590-\u05ff\ufb1d-\ufb4f]/u;
const widths = [29, 41, 38, 40, 29, 62, 34];
const lineHeight = 3.5;
const margin = 12;
const gridWidth = widths.reduce((total, width) => total + width, 0);
const pageBottom = 193;
const headings = ["cycle", "device", "instruments", "actual", "control_result", "notes", "signature"];

type Report = {
  business: Business;
  cycles: Cycle[];
  language: Language | "all";
  from: string; to: string;
  created: string;
  signatures: ReadonlyMap<string, string>;
  deviceLabel?: string;
};

let fontFiles: Promise<string[]> | undefined;
function loadFontFiles() {
  fontFiles ??= Promise.all([
    readFile(path.join(process.cwd(), "src/lib/pdf/fonts/NotoSans-Regular.ttf"), "base64"),
    readFile(path.join(process.cwd(), "src/lib/pdf/fonts/NotoSansHebrew-Regular.ttf"), "base64"),
  ]);
  return fontFiles;
}

function segments(value: string) {
  const parts: { font: typeof fonts[number]; text: string }[] = [];
  for (const char of value) {
    const font = hebrew.test(char) ? fonts[1] : fonts[0];
    const last = parts.at(-1);
    if (last?.font === font) last.text += char;
    else parts.push({ font, text: char });
  }
  return parts;
}

export async function makeReport(input: Report) {
  const doc = new jsPDF({ orientation: "landscape", format: "a4", unit: "mm", putOnlyUsedFonts: true, compress: true });
  const files = await loadFontFiles();
  fonts.forEach((font, i) => { doc.addFileToVFS(font + ".ttf", files[i]); doc.addFont(font + ".ttf", font, "normal"); });
  doc.setProperties({ title: "SteriliLog - Sterilization control report", creator: "SteriliLog" });
  const locales: Language[] = input.language === "all" ? ["he", "ru", "en"] : [input.language];
  const lang = locales[0];
  const rtl = lang === "he";
  const t = translate(lang);
  const label = (key: string) => locales.map(locale => translate(locale)(key));
  const zone = input.business.timezone;
  function measure(value: string) {
    return segments(value).reduce((total, run) => { doc.setFont(run.font); return total + doc.getTextWidth(run.text); }, 0);
  }
  function draw(value: string, x: number, y: number, align: "left" | "right" = rtl ? "right" : "left") {
    const visual = bidi.getReorderedString(value, bidi.getEmbeddingLevels(value));
    let cursor = align === "right" ? x - measure(visual) : x;
    for (const run of segments(visual)) {
      doc.setFont(run.font);
      doc.text(run.text, cursor, y);
      cursor += doc.getTextWidth(run.text);
    }
  }
  function wrap(value: string, width: number) {
    const lines: string[] = [];
    for (const paragraph of value.split(/\r?\n/)) {
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        const next = line ? line + " " + word : word;
        if (measure(next) <= width) { line = next; continue; }
        if (line) lines.push(line);
        if (measure(word) <= width) { line = word; continue; }
        line = "";
        for (const char of word) {
          if (line && measure(line + char) > width) { lines.push(line); line = ""; }
          line += char;
        }
      }
      lines.push(line);
    }
    return lines;
  }
  const xFor = (col: number) => rtl ? margin + gridWidth - widths.slice(0, col + 1).reduce((a, b) => a + b, 0) :
    margin + widths.slice(0, col).reduce((a, b) => a + b, 0);
  const textX = (col: number) => xFor(col) + (rtl ? widths[col] - 2 : 2);
  const bodyText = (name: string, value: string | null) => value ? t(name) + " · " + value : null;
  const time = (value: string | null) => value ?
    formatDate(value, lang, zone, { dateStyle: "short", timeStyle: "short" }) : null;
  const dateRange = input.from === input.to ? input.from : input.from + "  —  " + input.to;
  let y = 0;

  function pageHeader(add: boolean) {
    if (add) doc.addPage();
    doc.setFillColor("#0f766e");
    doc.rect(margin, 10, gridWidth, 15, "F");
    doc.setTextColor("#ffffff");
    doc.setFontSize(12);
    draw("SteriliLog", margin + 4, 19.4, "left");
    doc.setFontSize(8);
    label("reportTitle").forEach((title, i) => draw(title, margin + gridWidth - 4, 14.5 + i * 3.3, "right"));
    doc.setTextColor("#173b34");
    doc.setFontSize(9);
    const anchor = rtl ? margin + gridWidth : margin;
    const metadata = [
      ...wrap(input.business.name, gridWidth - 90),
      ...wrap(t("period") + " · " + dateRange, gridWidth - 90),
      ...(input.deviceLabel ? wrap(input.deviceLabel, gridWidth - 90) : []),
    ];
    metadata.forEach((line, i) => draw(line, anchor, 31 + i * 4));
    y = 33 + metadata.length * 4;
    doc.setFillColor("#e7f3ed");
    const rowHeight = 4 + locales.length * 3.6;
    doc.rect(margin, y, gridWidth, rowHeight, "F");
    doc.setFontSize(7);
    for (const [index, heading] of headings.entries()) {
      label(heading).forEach((line, row) => draw(line, textX(index), y + 3.8 + row * 3.6));
    }
    y += rowHeight;
  }

  pageHeader(false);
  if (!input.cycles.length) { doc.setFontSize(8); draw(t("empty"), textX(0), y + 7); }
  for (const [index, c] of input.cycles.entries()) {
    doc.setFontSize(7.6);
    const data = [
      ["#" + c.cycle_number, time(c.started_at), time(c.ended_at), bodyText("device_cycle_number", c.device_cycle_number)],
      [c.sterilizer_name_snapshot, c.sterilizer_model_snapshot, c.serial_number_snapshot, t(c.sterilization_method), c.program_snapshot?.name],
      c.cycle_instruments.map(i => t(i.instrument_name_snapshot) + " × " + i.quantity),
      [c.actual_temperature == null ? null : c.actual_temperature + " °C",
        c.actual_pressure == null ? null : c.actual_pressure + " " + c.pressure_unit,
        bodyText("duration", c.actual_duration_seconds == null ? null : clock(c.actual_duration_seconds)),
        bodyText("elapsed", c.elapsed_seconds == null ? null : clock(c.elapsed_seconds))],
      locales.map(locale => translate(locale)(displayStatus(c))),
      [c.faults && t(c.faults), c.issue_description, c.notes, c.result_notes, bodyText("cancelReason", c.cancellation_reason)],
      [c.operator_name_snapshot, time(c.signed_at)],
    ];
    const lines = data.map((column, col) => {
      const values = column.filter((value): value is string => Boolean(value));
      return (values.length ? values : ["—"]).flatMap(value => wrap(value, widths[col] - 4));
    });
    const signature = input.signatures.get(c.id);
    const signOffset = lines[6].length;
    const total = Math.max(...lines.map(cell => cell.length), signature ? signOffset + 4 : signOffset);
    let offset = 0;
    while (offset < total) {
      let available = Math.floor((pageBottom - y - 3) / lineHeight);
      const keep = Math.max(1, ...lines.filter((_, i) => i !== 5).map(cell => cell.length), signature ? signOffset + 4 : 0);
      if (available < 1 || offset === 0 && available < keep) { pageHeader(true); available = Math.floor((pageBottom - y - 3) / lineHeight); }
      const count = Math.min(available, total - offset);
      const height = count * lineHeight + 3;
      doc.setFillColor(index % 2 ? "#f4f9f6" : "#ffffff");
      doc.rect(margin, y, gridWidth, height, "F");
      doc.setDrawColor("#d8e6df");
      doc.setLineWidth(0.2);
      doc.line(margin, y + height, margin + gridWidth, y + height);
      doc.setTextColor("#193b33");
      doc.setFontSize(7.6);
      lines.forEach((cell, col) => cell.slice(offset, offset + count).forEach((line, lineNo) =>
        draw(line, textX(col), y + 3.6 + lineNo * lineHeight)));
      if (offset > 0 && offset >= lines[0].length) draw("#" + c.cycle_number, textX(0), y + 3.6);
      if (signature && offset === 0) doc.addImage(signature, "PNG", xFor(6) + 2, y + signOffset * lineHeight + 2, 29, 10.9);
      y += height;
      offset += count;
    }
  }
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor("#44665c");
    draw(t("generation") + " · " + time(input.created), margin, 201, "left");
    draw(String(p) + " / " + pages, margin + gridWidth, 201, "right");
  }
  return doc.output("arraybuffer");
}
