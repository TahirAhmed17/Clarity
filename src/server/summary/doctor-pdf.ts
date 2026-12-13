import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import type { DoctorSummary } from "./doctor-summary";

/**
 * The doctor-ready summary as a one-page A4 PDF, for places without a browser print dialog (Telegram).
 * Same data as the web page: only the person's records, rearranged. Nothing here is AI-generated.
 */
const INK = rgb(0.07, 0.17, 0.18);
const SOFT = rgb(0.32, 0.4, 0.41);
const CORAL = rgb(0.69, 0.23, 0.15);
const LINE = rgb(0.8, 0.84, 0.84);

/** The built-in PDF fonts cover Latin-1 only; swap what we can and drop the rest. */
export const latin = (s: string) =>
  s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/≤/g, "<=").replace(/≥/g, ">=").replace(/μ/g, "µ").replace(/[^\x20-\x7e\xa0-\xff]/g, "");

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  let line = "";
  for (let word of latin(text).split(/\s+/)) {
    while (font.widthOfTextAtSize(word, size) > width) {
      const cut = Math.max(1, Math.floor((word.length * width) / font.widthOfTextAtSize(word, size)) - 1);
      if (line) out.push(line);
      line = "";
      out.push(word.slice(0, cut));
      word = word.slice(cut);
    }
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) > width) {
      out.push(line);
      line = word;
    } else line = next;
  }
  return line ? [...out, line] : out;
}

export async function doctorSummaryPdf(s: DoctorSummary, question: string | null): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Health summary for my appointment");
  const [regular, bold] = [await pdf.embedFont(StandardFonts.Helvetica), await pdf.embedFont(StandardFonts.HelveticaBold)];
  const page = pdf.addPage([595.28, 841.89]);
  const L = 48;
  const W = 595.28 - L * 2;
  const FOOT = 62;
  let y = 790;

  const text = (t: string, o: { size?: number; font?: PDFFont; color?: typeof INK; gap?: number; x?: number; width?: number } = {}) => {
    const { size = 9.5, font = regular, color = INK, gap = 3, x = L, width = W } = o;
    for (const line of wrap(t, font, size, width)) {
      if (y < FOOT) return;
      page.drawText(line, { x, y, size, font, color });
      y -= size * 1.32;
    }
    y -= gap;
  };
  const heading = (t: string) => {
    if (y < FOOT + 30) return;
    y -= 8;
    text(t, { size: 11.5, font: bold, gap: 2 });
    page.drawLine({ start: { x: L, y: y + 6 }, end: { x: L + W, y: y + 6 }, thickness: 0.7, color: LINE });
    y -= 8;
  };

  text("Health summary for my appointment", { size: 19, font: bold, gap: 1 });
  const latest = s.documents.filter((d) => d.kind === "Blood report").sort((a, b) => (b.collectedOn ?? "").localeCompare(a.collectedOn ?? ""))[0];
  text([`${s.profile.displayName}${s.profile.birthYear ? `, born ${s.profile.birthYear}` : ""}`, `prepared ${s.preparedOn}`, latest ? `latest report collected ${latest.collectedOn ?? "date not given"}` : null].filter(Boolean).join(", "), { color: SOFT });
  if (s.profile.synthetic) text("SYNTHETIC DEMO DATA: not a real person", { font: bold, color: CORAL });

  if (question) {
    heading("My question for the doctor");
    text(`"${question}"`, { size: 12, font: bold });
    text("Written by me. Clarity doesn't advise on medicines or treatment.", { size: 8.5, color: SOFT });
  }

  heading("Results outside the lab's printed range");
  if (!s.flagged.length) text("None in the records added to Clarity.");
  const cols = [L, L + 150, L + 245, L + 335];
  if (s.flagged.length) {
    ["Test", "Result", "Lab range", "Date and previous"].forEach((h, i) => page.drawText(h, { x: cols[i], y, size: 8.5, font: bold, color: SOFT }));
    y -= 14;
  }
  let hidden = 0;
  for (const f of s.flagged) {
    if (y < FOOT + 24) {
      hidden++;
      continue;
    }
    const cells = [wrap(f.name, bold, 9.5, 142), wrap(`${f.result} (${f.direction.toLowerCase()})`, regular, 9.5, 88), wrap(f.range, regular, 9.5, 82), wrap(`${f.observedOn ?? "no date"}${f.previous ? `; before: ${f.previous}` : ""}`, regular, 9.5, W - 335)];
    const rows = Math.max(...cells.map((c) => c.length));
    cells.forEach((c, i) => c.forEach((line, n) => page.drawText(line, { x: cols[i], y: y - n * 12.5, size: 9.5, font: i === 0 ? bold : regular, color: INK })));
    y -= rows * 12.5 + 4;
  }
  if (hidden) text(`${hidden} more result(s) outside range are in the full summary in Clarity.`, { size: 8.5, font: bold, color: CORAL });

  heading("What I've been feeling");
  if (!s.symptoms.length) text("Nothing recorded.");
  for (const x of s.symptoms) text(`- ${x.description}${x.severity ? ` (severity ${x.severity} of 5)` : ""}${x.startedOn ? `, since ${x.startedOn}` : ""}`);

  if (s.withinRange.length) {
    heading("Within the lab's printed range");
    text(s.withinRange.map((r) => `${r.name} ${r.result}`).join("; "), { size: 9, color: SOFT });
  }
  if (s.documents.length) {
    heading("Where this came from");
    text(s.documents.map((d) => `${d.filename}${d.collectedOn ? ` (${d.collectedOn})` : ""}`).join("; "), { size: 9, color: SOFT });
  }

  page.drawText("Prepared with Clarity for discussion. Not a diagnosis or a treatment plan. Check every value against the original report.", { x: L, y: 38, size: 8, font: regular, color: SOFT });
  return pdf.save();
}
