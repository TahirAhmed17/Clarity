import type { ExtractedPersonalDetails, ExtractedMeasure } from "@/lib/domain";

/**
 * Reads age, height and weight from a lab report's header, ONLY when the label, number and unit are
 * printed together. Anything without a clear unit (or "34 M", which could be months or male) is
 * returned as `ambiguous` for the person to confirm. Nothing is guessed or invented.
 */

const NUM = String.raw`(\d{1,3}(?:\.\d{1,2})?)`;
const at = (raw: string, value: number, unit: ExtractedMeasure["unit"]): ExtractedMeasure => ({ value: Math.round(value * 100) / 100, unit, raw: raw.trim() });

function findAge(text: string, ambiguous: string[]): ExtractedMeasure | null {
  const label = /\bage(?:\s*\/\s*(?:sex|gender))?\s*[:\-]?\s*/i;
  const m = text.match(new RegExp(`${label.source}${NUM}\\s*(years?|yrs?|y|months?|mths?|mo)?\\b(\\s*\\/\\s*[MF]\\b)?`, "i"));
  if (!m) return null;
  if (!m[2] && !m[3] && /^\s*M\b/i.test(text.slice((m.index ?? 0) + m[0].length - 0))) {
    ambiguous.push(`Age was printed as "${m[0].trim()} M", which could mean months or male. Please confirm it.`);
    return null;
  }
  const n = Number(m[1]);
  const unit = (m[2] ?? "").toLowerCase();
  if (/^(months?|mths?|mo)$/.test(unit)) return n <= 36 ? at(m[0], n / 12, "years") : null;
  if (/^(years?|yrs?|y)$/.test(unit) || m[3]) return n >= 0 && n <= 120 ? at(m[0], n, "years") : null;
  // "Age: 34" with no unit at all: the usual way labs print years, but say so.
  if (n >= 0 && n <= 120) {
    ambiguous.push(`Age was printed as "${m[0].trim()}" without a unit, so it's shown for you to confirm.`);
    return at(m[0], n, "years");
  }
  return null;
}

function findHeight(text: string, ambiguous: string[]): ExtractedMeasure | null {
  const ftIn = text.match(/\bheight\s*[:\-]?\s*(\d)\s*(?:ft|feet|')\s*(\d{1,2})?\s*(?:in|inches|")?/i);
  if (ftIn) return at(ftIn[0], (Number(ftIn[1]) * 12 + Number(ftIn[2] ?? 0)) * 2.54, "cm");
  const m = text.match(new RegExp(`\\bheight\\s*[:\\-]?\\s*${NUM}\\s*(cms?|centimet(?:re|er)s?|m|mtrs?|met(?:re|er)s?|in|inch(?:es)?)?\\b`, "i"));
  if (!m) return null;
  const n = Number(m[1]);
  const unit = (m[2] ?? "").toLowerCase();
  if (/^(cms?|centimet)/.test(unit)) return at(m[0], n, "cm");
  if (/^(m|mtrs?|met)/.test(unit)) return at(m[0], n * 100, "cm");
  if (/^in/.test(unit)) return at(m[0], n * 2.54, "cm");
  ambiguous.push(`Height was printed as "${m[0].trim()}" without a unit. Please enter it in centimetres.`);
  return null;
}

function findWeight(text: string, ambiguous: string[]): ExtractedMeasure | null {
  const m = text.match(new RegExp(`\\b(?:body\\s*)?weight\\s*[:\\-]?\\s*${NUM}\\s*(kgs?|kilograms?|lbs?|pounds?)?\\b`, "i"));
  if (!m) return null;
  const n = Number(m[1]);
  const unit = (m[2] ?? "").toLowerCase();
  if (/^(kgs?|kilo)/.test(unit)) return at(m[0], n, "kg");
  if (/^(lbs?|pound)/.test(unit)) return at(m[0], n * 0.45359237, "kg");
  ambiguous.push(`Weight was printed as "${m[0].trim()}" without a unit. Please enter it in kilograms.`);
  return null;
}

export function extractPersonalDetails(lines: string[]): ExtractedPersonalDetails {
  // Only the report's header area: personal details sit above the results table.
  const header = lines.slice(0, 25).map((l) => l.replace(/\t/g, "  ")).join("\n");
  const ambiguous: string[] = [];
  return {
    ageYears: findAge(header, ambiguous),
    heightCm: findHeight(header, ambiguous),
    weightKg: findWeight(header, ambiguous),
    ambiguous,
  };
}
