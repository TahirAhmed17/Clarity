/**
 * SYNTHETIC demo fixtures for the upload → personal details → Today's 3 walkthrough.
 *   samples/demo/synthetic-fixture-a-adult.pdf    adult, age + height + weight printed
 *   samples/demo/synthetic-fixture-b-teen.pdf     15-year-old, height + weight printed
 *   samples/demo/synthetic-fixture-c-missing.pdf  adult, weight NOT printed
 * Usage: npx tsx scripts/generate-demo-fixtures.ts
 * Not real people and not clinical reference reports. Every range is the fictional lab's own.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

type Row = { name: string; value: string; unit: string; ref: string; flag?: string };
interface Fixture {
  file: string;
  patient: string;
  details: string;
  collected: string;
  rows: Row[];
}

const LAB = "Harbourline Example Laboratory (fictional)";

const FIXTURES: Fixture[] = [
  {
    file: "synthetic-fixture-a-adult.pdf",
    patient: "Patient: Sam Rivera (synthetic)    Ref: DEMO-A-0001",
    details: "Age: 34 Years    Sex: Female    Height: 165 cm    Weight: 74 kg",
    collected: "2026-11-20",
    rows: [
      { name: "Haemoglobin", value: "132", unit: "g/L", ref: "120 - 160" },
      { name: "Fasting Glucose", value: "5.3", unit: "mmol/L", ref: "3.9 - 5.5" },
      { name: "HbA1c", value: "38", unit: "mmol/mol", ref: "20 - 41" },
      { name: "Total Cholesterol", value: "5.8", unit: "mmol/L", ref: "< 5.2 Desirable", flag: "H" },
      { name: "LDL Cholesterol", value: "3.6", unit: "mmol/L", ref: "< 3.0 Optimal", flag: "H" },
      { name: "HDL Cholesterol", value: "1.3", unit: "mmol/L", ref: "> 1.2" },
      { name: "Triglycerides", value: "1.5", unit: "mmol/L", ref: "< 1.7 Normal" },
      { name: "ALT", value: "24", unit: "U/L", ref: "7 - 35" },
      { name: "TSH", value: "2.1", unit: "mIU/L", ref: "0.4 - 4.0" },
      { name: "Vitamin D (25-OH)", value: "62", unit: "nmol/L", ref: "50 - 175" },
    ],
  },
  {
    file: "synthetic-fixture-b-teen.pdf",
    patient: "Patient: Jordan Lee (synthetic)    Ref: DEMO-B-0002",
    details: "Age: 15 Years    Sex: Male    Height: 168 cm    Weight: 55 kg",
    collected: "2026-11-18",
    rows: [
      { name: "Haemoglobin", value: "141", unit: "g/L", ref: "125 - 165" },
      { name: "Ferritin", value: "22", unit: "ug/L", ref: "15 - 150" },
      { name: "Fasting Glucose", value: "4.8", unit: "mmol/L", ref: "3.9 - 5.5" },
      { name: "TSH", value: "2.0", unit: "mIU/L", ref: "0.5 - 4.5" },
      { name: "Vitamin D (25-OH)", value: "38", unit: "nmol/L", ref: "50 - 175", flag: "L" },
    ],
  },
  {
    file: "synthetic-fixture-c-missing.pdf",
    patient: "Patient: Riya Shah (synthetic)    Ref: DEMO-C-0003",
    details: "Age: 28 Years    Sex: Female    Height: 158 cm",
    collected: "2026-11-15",
    rows: [
      { name: "Haemoglobin", value: "118", unit: "g/L", ref: "120 - 160", flag: "L" },
      { name: "Ferritin", value: "11", unit: "ug/L", ref: "15 - 150", flag: "L" },
      { name: "Fasting Glucose", value: "5.0", unit: "mmol/L", ref: "3.9 - 5.5" },
      { name: "TSH", value: "1.8", unit: "mIU/L", ref: "0.4 - 4.0" },
      { name: "Total Cholesterol", value: "4.4", unit: "mmol/L", ref: "< 5.2 Desirable" },
    ],
  },
];

async function reportPdf(f: Fixture) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Synthetic demo fixture — ${f.file}`);
  pdf.setAuthor("Clarity synthetic data generator");
  pdf.setSubject("SYNTHETIC demo data — not a real person");
  const page = pdf.addPage([595.28, 841.89]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.11, 0.11, 0.12);
  const muted = rgb(0.4, 0.42, 0.44);
  const coral = rgb(0.78, 0.33, 0.25);
  let y = 800;
  const text = (t: string, x: number, size = 10, fnt = font, color = ink) => page.drawText(t, { x, y, size, font: fnt, color });

  text("SYNTHETIC DEMO REPORT — NOT A REAL PATIENT", 50, 12, bold, coral);
  y -= 22;
  text(LAB, 50, 14, bold);
  y -= 18;
  text(f.patient, 50, 9, font, muted);
  y -= 14;
  text(f.details, 50, 9, font, muted);
  y -= 14;
  text(`Collected: ${f.collected}    Reported: ${f.collected}`, 50, 9, font, muted);
  y -= 30;
  const cols = { name: 50, value: 230, unit: 300, ref: 400, flag: 520 };
  for (const [k, label] of [["name", "Test"], ["value", "Result"], ["unit", "Units"], ["ref", "Reference range"], ["flag", "Flag"]] as const) text(label, cols[k], 9, bold, muted);
  y -= 6;
  page.drawLine({ start: { x: 50, y }, end: { x: 545, y }, thickness: 0.5, color: muted });
  y -= 16;
  for (const r of f.rows) {
    text(r.name, cols.name);
    text(r.value, cols.value, 10, r.flag ? bold : font);
    text(r.unit, cols.unit);
    text(r.ref, cols.ref);
    if (r.flag) text(r.flag, cols.flag, 10, bold, coral);
    y -= 20;
  }
  y -= 16;
  text("Reference ranges are those of the issuing (fictional) laboratory.", 50, 8, font, muted);
  y -= 12;
  text("This document is synthetic and was generated for software demonstration only.", 50, 8, font, muted);
  return pdf.save();
}

async function main() {
  mkdirSync("samples/demo", { recursive: true });
  for (const f of FIXTURES) writeFileSync(`samples/demo/${f.file}`, await reportPdf(f));
  console.log(`Wrote ${FIXTURES.length} synthetic fixtures to samples/demo/`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
