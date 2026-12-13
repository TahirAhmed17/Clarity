import type { RangeStatus } from "@/lib/domain";
import type { CompanionResponse } from "../ai/schemas";
import type { ReportReview } from "../ingestion/pending-report";
import type { ReportIngestionResult } from "../ingestion/service";
import type { ClarityScoreResult } from "../score/clarity-score";
import type { TodaysThree } from "../today/todays-three";

/** Everything the bot says, as Telegram HTML. All data is escaped; only these templates add tags. */

const LIMIT = 4096;
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);
const icon = (s: RangeStatus) => (s === "above" ? "🔺" : s === "below" ? "🔻" : s === "within" ? "✅" : "▫️");

/** Joins whole blocks that fit and leaves out any that don't, so a tag is never cut in half. */
export function fit(blocks: (string | null | false | undefined)[], limit = LIMIT): string {
  let out = "";
  for (const b of blocks) {
    if (!b) continue;
    const next = out ? `${out}\n\n${b}` : b;
    if (next.length > limit) continue;
    out = next;
  }
  return out;
}

export function answer(res: CompanionResponse): string {
  const emergency = res.engine === "safety-rules" && !res.doctorHandoff;
  const footer = `<i>${esc(res.disclaimer)}</i>`;
  const t = res.translation;
  if (emergency) return fit([t && `🚨 <b>${esc(t.title)}</b>\n${esc(t.detail)}\n\n${esc(t.whyItMatters)}`, `🚨 <b>${esc(res.nextMove.title)}</b>`, esc(res.nextMove.detail), esc(res.whyItMatters)]);
  const urls = new Map(res.sources.map((s) => [s.url, s]));
  const detail = [
    res.noticed.length ? `<b>What I noticed</b>\n${res.noticed.slice(0, 4).map((n) => `• <b>${esc(n.title)}</b>: ${esc(cut(n.detail, 220))}`).join("\n")}` : "",
    urls.size ? `<b>Sources</b>\n${[...urls.values()].slice(0, 4).map((s) => `• <a href="${esc(s.url).replace(/"/g, "&quot;")}">${esc(s.publisher)}: ${esc(cut(s.title, 80))}</a>`).join("\n")}` : "",
    res.limitations.length ? `<b>Limits</b>\n${res.limitations.slice(0, 3).map((l) => `• ${esc(l)}`).join("\n")}` : "",
    res.engine === "safety-rules" ? "Answered by fixed safety rules, not by AI." : res.engine === "mock" ? "Offline demo answer." : `Wording by ${esc(res.engine)}. The next step was chosen by rules, not by AI.`,
  ].filter(Boolean);
  const follow = t?.followUps ?? res.followUps;
  const body = fit([
    t && `<b>${esc(t.title)}</b>\n${esc(t.detail)}\n\n${esc(t.whyItMatters)}\n\n<i>${esc(t.disclaimer)}</i>\n\n<i>Machine translation. The checked answer, in English:</i>`,
    `<b>${esc(res.nextMove.title)}</b>\n${esc(res.nextMove.detail)}`,
    esc(res.whyItMatters),
    `<blockquote expandable>${detail.join("\n\n")}</blockquote>`,
    follow.length && !res.doctorHandoff ? `<b>You could ask next</b>\n${follow.slice(0, 3).map((f, i) => `${i + 1}. ${esc(f)}`).join("\n")}` : null,
  ], LIMIT - footer.length - 2);
  return `${body}\n\n${footer}`;
}

export function today(t: TodaysThree): string {
  if (t.insufficient) return fit([`<b>Today</b>`, esc(t.insufficient)]);
  const title = t.actions.length === 1 ? "One step for today" : `Today's ${t.actions.length}`;
  return fit([
    `<b>${title}</b>`,
    ...t.actions.map((a, i) => `${i + 1}. <b>${esc(a.title)}</b>\n${esc(a.step)}${a.evidence.length ? `\n<i>Based on: ${esc(a.evidence.slice(0, 2).map((e) => `${e.label} (${cut(e.detail.split(" · from ")[0], 90)})`).join("; "))}</i>` : ""}`),
    "Chosen by rules from this profile's data. General steps, not a diagnosis.",
  ]);
}

export function results(s: ClarityScoreResult): string {
  if (!s.flagged.length) return fit(["<b>Nothing is outside the lab's printed ranges</b>", "That isn't the same as everything being fine: missing tests are unknown, not normal."]);
  return fit([
    `<b>Outside the lab's printed range</b>`,
    s.flagged
      .slice(0, 15)
      .map((f) => `${icon(f.status)} <b>${esc(f.name)}</b> ${esc(f.valueText)} ${esc(f.unit ?? "")} (range ${esc(f.refText ?? "not printed")})${f.previous ? `\n     before: ${esc(f.previous.valueText)}${f.previous.observedOn ? ` on ${esc(f.previous.observedOn)}` : ""}` : ""}`)
      .join("\n"),
    "Out of range isn't a diagnosis. It's worth going through with a professional.",
  ]);
}

export function score(s: ClarityScoreResult): string {
  const bar = (n: number) => "█".repeat(Math.round(n / 10)) + "░".repeat(10 - Math.round(n / 10));
  return fit([
    s.score === null ? "<b>Clarity Score: not enough data yet</b>" : `<b>Clarity Score: ${s.score} out of 100</b>`,
    s.domains
      .filter((d) => d.status === "scored" && d.score !== null)
      .map((d) => `<code>${bar(d.score!)}</code> ${esc(d.name)} ${d.score}`)
      .join("\n"),
    s.flagged.length ? `${s.flagged.length} result${s.flagged.length === 1 ? " is" : "s are"} outside the lab's range, whatever the score says. See /results` : null,
    `<i>${esc(s.experimentalLabel)}</i>`,
  ]);
}

export function review(r: ReportReview): string {
  const rows = r.rows.map((x) => `${icon(x.status)} ${esc(x.name)}: <b>${esc(x.value)}</b> ${esc(x.unit ?? "")}${x.range ? ` (range ${esc(x.range)})` : ""}`);
  const shown = rows.slice(0, 40);
  return fit([
    `<b>I read ${r.rows.length} results from your photo. Please check them.</b>`,
    `Collected: ${esc(r.collectedOn ?? "no clear date found")}`,
    shown.join("\n") + (rows.length > shown.length ? `\n…and ${rows.length - shown.length} more` : ""),
    r.unclear.length ? `⚠️ Not clear enough to read, so left out: ${esc(r.unclear.slice(0, 10).join(", "))}` : null,
    "Compare the numbers with the paper. Nothing is saved until you tap <b>Save</b>.",
  ]);
}

export function saved(r: ReportIngestionResult): string {
  const out = r.biomarkers.filter((b) => b.rangeStatus === "above" || b.rangeStatus === "below");
  return fit([
    `<b>Saved ${r.biomarkers.length} results</b>${r.document.collectedOn ? ` collected ${esc(r.document.collectedOn)}` : ""}`,
    out.length
      ? `${out.length} outside the lab's printed range:\n${out.slice(0, 12).map((b) => `${icon(b.rangeStatus)} <b>${esc(b.nameAsReported)}</b> ${esc(b.valueText)} ${esc(b.unitAsReported ?? "")} (range ${esc(b.refText ?? "not printed")})`).join("\n")}`
      : "All the compared results sit inside the lab's printed ranges.",
    r.document.collectedOn ? null : "No clear collection date was found, so these don't count towards the score yet.",
  ]);
}
