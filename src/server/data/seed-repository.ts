import { randomUUID } from "node:crypto";
import { buildSeedDataset } from "@/data/synthetic/dataset";
import { DEFAULT_FOOD_PREFERENCES } from "@/lib/domain";
import type {
  ActionHistoryEntry,
  ActionPlan,
  EventRequest,
  SuggestionReview,
  BiomarkerCorrectionInput,
  TimelineNote,
  Biomarker,
  ChatMessage,
  HealthDocument,
  Profile,
  SupplementSuggestion,
  SymptomEntry,
  WearableMetric, FoodPreferences, MealLog, AuthIdentity, OnboardingState, PersonalMeasurements } from "@/lib/domain";
import type { HealthRepository, NewDocument } from "./repository";
import { applyCorrection } from "../biomarkers/correction";

/**
 * In-memory repository backed by the bundled synthetic dataset.
 * Used when Supabase is unreachable or DATA_MODE=seed.
 * Writes live only for the lifetime of the server process — NOT persistent.
 */
export class SeedRepository implements HealthRepository {
  readonly mode = "seed" as const;

  private profiles: Profile[];
  private documents: HealthDocument[];
  private biomarkers: Biomarker[];
  private wearables: WearableMetric[];
  private symptoms: SymptomEntry[];
  private suggestions: SupplementSuggestion[] = [];
  private messages: ChatMessage[] = [];
  private plans: ActionPlan[] = [];
  private history: ActionHistoryEntry[] = [];
  private eventRequests: EventRequest[] = [];
  private timeline: TimelineNote[] = [];
  private foodPrefs = new Map<string, FoodPreferences>();
  private onboarding = new Map<string, OnboardingState>();
  private authProfiles = new Map<string, string>();
  private meals: MealLog[] = [];
  private readonly data = buildSeedDataset();

  constructor() {
    const d = this.data;
    this.profiles = structuredClone(d.profiles);
    this.biomarkers = structuredClone(d.biomarkers);
    this.wearables = structuredClone(d.wearableMetrics);
    this.symptoms = structuredClone(d.symptoms);
    this.documents = [
      {
        id: d.historicalReport.documentId!,
        profileId: d.profiles[0].id,
        kind: "blood_report_pdf",
        originalFilename: "synthetic-history-2026-04.pdf",
        mimeType: "application/pdf",
        sizeBytes: 0,
        sha256: "synthetic-historical-report",
        status: "processed",
        extractionMethod: "synthetic_seed",
        collectedOn: d.historicalReport.collectedOn,
        errorMessage: null,
        isSynthetic: true,
        createdAt: "2026-04-10T10:00:00.000Z",
      },
    ];
  }

  async getProfile(profileId: string) {
    return this.profiles.find((p) => p.id === profileId) ?? null;
  }

  async updateProfile(
    profileId: string,
    patch: Partial<Pick<Profile, "displayName" | "goals" | "routine" | "birthYear" | "sexAtBirth">>,
    timelineNotes: Pick<TimelineNote, "kind" | "title" | "detail">[] = [],
  ) {
    const p = this.profiles.find((x) => x.id === profileId);
    if (!p) return null;
    Object.assign(p, patch);
    for (const n of timelineNotes) await this.addTimelineNote(profileId, n);
    return p;
  }

  async listDocuments(profileId: string) {
    return this.documents.filter((d) => d.profileId === profileId);
  }

  async findDocumentByHash(profileId: string, sha256: string) {
    return this.documents.find((d) => d.profileId === profileId && d.sha256 === sha256) ?? null;
  }

  async createDocument(profileId: string, doc: NewDocument) {
    const row: HealthDocument = { ...doc, id: randomUUID(), profileId, createdAt: new Date().toISOString() };
    this.documents.push(row);
    return row;
  }

  async listBiomarkers(profileId: string) {
    return this.biomarkers.filter((b) => b.profileId === profileId);
  }

  async addBiomarkers(profileId: string, rows: Omit<Biomarker, "id" | "profileId">[]) {
    const created = rows.map((r) => ({ ...r, id: randomUUID(), profileId }));
    this.biomarkers.push(...created);
    return created;
  }

  async correctBiomarker(profileId: string, biomarkerId: string, input: BiomarkerCorrectionInput) {
    const b = this.biomarkers.find((x) => x.id === biomarkerId && x.profileId === profileId);
    if (!b) return null;
    Object.assign(b, applyCorrection(b, input));
    return b;
  }

  async deleteDocument(profileId: string, documentId: string) {
    const doc = this.documents.find((d) => d.id === documentId && d.profileId === profileId);
    if (!doc) return false;
    this.biomarkers = this.biomarkers.filter((b) => !(b.documentId === documentId && b.profileId === profileId));
    this.wearables = this.wearables.filter((w) => !(w.documentId === documentId && w.profileId === profileId));
    this.documents = this.documents.filter((d) => d !== doc);
    return true;
  }

  async setDocumentCollectedOn(profileId: string, documentId: string, collectedOn: string) {
    const doc = this.documents.find((d) => d.id === documentId && d.profileId === profileId);
    if (!doc) return null;
    doc.collectedOn = collectedOn;
    for (const b of this.biomarkers) if (b.documentId === documentId && b.profileId === profileId) b.observedOn = collectedOn;
    return doc;
  }

  async listWearableMetrics(profileId: string) {
    return this.wearables.filter((w) => w.profileId === profileId);
  }

  async upsertWearableMetrics(profileId: string, rows: Omit<WearableMetric, "id" | "profileId">[]) {
    for (const r of rows) {
      const i = this.wearables.findIndex(
        (w) =>
          w.profileId === profileId &&
          w.metricType === r.metricType &&
          w.day === r.day &&
          w.aggregation === r.aggregation &&
          w.sourceFormat === r.sourceFormat,
      );
      const row = { ...r, id: i >= 0 ? this.wearables[i].id : randomUUID(), profileId };
      if (i >= 0) this.wearables[i] = row;
      else this.wearables.push(row);
    }
    return rows.length;
  }

  async listSymptoms(profileId: string) {
    return this.symptoms.filter((s) => s.profileId === profileId);
  }

  async addSymptom(profileId: string, entry: Pick<SymptomEntry, "description" | "severity" | "startedOn" | "tags">) {
    const row: SymptomEntry = {
      ...entry,
      id: randomUUID(),
      profileId,
      resolvedOn: null,
      source: "user_provided",
      createdAt: new Date().toISOString(),
    };
    this.symptoms.push(row);
    return row;
  }

  async listSupplementCatalogue() {
    return this.data.supplementCatalogue;
  }

  async listSupplementSuggestions(profileId: string) {
    return this.suggestions.filter((s) => s.profileId === profileId);
  }

  async listEvents() {
    return this.data.events;
  }

  async listMessages(profileId: string, conversationId = "default") {
    return this.messages.filter((m) => m.profileId === profileId && m.conversationId === conversationId);
  }

  async addMessage(
    profileId: string,
    msg: Pick<ChatMessage, "role" | "content" | "structured" | "engine"> & { conversationId?: string },
  ) {
    const row: ChatMessage = {
      id: randomUUID(),
      profileId,
      conversationId: msg.conversationId ?? "default",
      role: msg.role,
      content: msg.content,
      structured: msg.structured ?? null,
      engine: msg.engine ?? null,
      createdAt: new Date().toISOString(),
    };
    this.messages.push(row);
    return row;
  }

  // ---- M2 ----

  async getActivePlan(profileId: string) {
    return [...this.plans].reverse().find((p) => p.profileId === profileId && p.status === "active") ?? null;
  }

  async savePlan(profileId: string, plan: Pick<ActionPlan, "planDate" | "primaryAction" | "supportingActions" | "rationale" | "generatedBy">) {
    for (const p of this.plans) if (p.profileId === profileId && p.status === "active") p.status = "superseded";
    const row: ActionPlan = { ...structuredClone(plan), id: randomUUID(), profileId, status: "active", createdAt: new Date().toISOString() };
    this.plans.push(row);
    return row;
  }

  async updatePlanActionStatus(profileId: string, planId: string, actionId: string, status: "completed" | "skipped" | "pending") {
    const plan = this.plans.find((p) => p.id === planId && p.profileId === profileId);
    if (!plan) return null;
    for (const a of [plan.primaryAction, ...plan.supportingActions]) if (a.id === actionId) a.status = status;
    return plan;
  }

  async addActionHistory(profileId: string, entry: Omit<ActionHistoryEntry, "id" | "profileId" | "createdAt">) {
    const row: ActionHistoryEntry = { ...entry, id: randomUUID(), profileId, createdAt: new Date().toISOString() };
    this.history.push(row);
    return row;
  }

  async listActionHistory(profileId: string) {
    return this.history.filter((h) => h.profileId === profileId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listPlans(profileId: string) {
    return this.plans.filter((p) => p.profileId === profileId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createSupplementSuggestion(profileId: string, s: { catalogueId: string; rationale: string }) {
    const row: SupplementSuggestion = {
      id: randomUUID(),
      profileId,
      catalogueId: s.catalogueId,
      rationale: s.rationale,
      status: "pending",
      reviewerDose: null,
      reviewerNote: null,
      reviewedAt: null,
      isSimulatedReview: true,
      createdAt: new Date().toISOString(),
    };
    this.suggestions.push(row);
    return row;
  }

  async listSuggestionsForReview() {
    return this.suggestions.map((s) => ({ ...s, profileDisplayName: this.profiles.find((p) => p.id === s.profileId)?.displayName ?? "Unknown" }));
  }

  async reviewSuggestion(suggestionId: string, _reviewerProfileId: string, review: SuggestionReview) {
    const s = this.suggestions.find((x) => x.id === suggestionId);
    if (!s) return null;
    s.status = review.status;
    s.reviewerNote = review.reviewerNote ?? null;
    s.reviewerDose = review.status === "rejected" ? null : (review.reviewerDose ?? null);
    if (review.status === "changed") s.catalogueId = review.catalogueId;
    s.reviewedAt = new Date().toISOString();
    return s;
  }

  async createEventRequest(profileId: string, eventId: string, note: string | null) {
    const row: EventRequest = { id: randomUUID(), profileId, eventId, status: "requested", note, isMock: true, createdAt: new Date().toISOString() };
    this.eventRequests.push(row);
    return row;
  }

  async listEventRequests(profileId: string) {
    return this.eventRequests.filter((r) => r.profileId === profileId);
  }

  async addTimelineNote(profileId: string, note: Pick<TimelineNote, "kind" | "title" | "detail">) {
    const row: TimelineNote = { ...note, id: randomUUID(), profileId, occurredAt: new Date().toISOString() };
    this.timeline.push(row);
    return row;
  }

  async listTimelineNotes(profileId: string) {
    return this.timeline.filter((t) => t.profileId === profileId);
  }

  /** Used only by tests: seed mode itself never signs anyone in (it's the synthetic demo identity). */
  async findOrCreateProfileForAuthUser(identity: AuthIdentity): Promise<Profile> {
    const existing = this.authProfiles.get(identity.authUserId);
    if (existing) return this.profiles.find((p) => p.id === existing)!;
    const profile: Profile = {
      id: randomUUID(),
      role: "member",
      displayName: (identity.name?.trim() || identity.email?.split("@")[0] || "there").slice(0, 80),
      birthYear: null,
      sexAtBirth: null,
      goals: [],
      routine: {},
      isSynthetic: false,
    };
    this.profiles.push(profile);
    this.authProfiles.set(identity.authUserId, profile.id);
    return profile;
  }

  async getOnboarding(profileId: string): Promise<OnboardingState> {
    return this.onboarding.get(profileId) ?? { status: "not_started", at: null };
  }

  async setOnboarding(profileId: string, status: "completed" | "skipped"): Promise<OnboardingState> {
    const state: OnboardingState = { status, at: new Date().toISOString() };
    this.onboarding.set(profileId, state);
    return state;
  }

  private measurements = new Map<string, PersonalMeasurements>();

  async getMeasurements(profileId: string): Promise<PersonalMeasurements> {
    return this.measurements.get(profileId) ?? {};
  }

  async setMeasurements(profileId: string, m: PersonalMeasurements): Promise<PersonalMeasurements> {
    this.measurements.set(profileId, m);
    return m;
  }

  async getFoodPreferences(profileId: string) {
    return this.foodPrefs.get(profileId) ?? { ...DEFAULT_FOOD_PREFERENCES };
  }

  async setFoodPreferences(profileId: string, prefs: Omit<FoodPreferences, "updatedAt">) {
    const saved = { ...prefs, updatedAt: new Date().toISOString() };
    this.foodPrefs.set(profileId, saved);
    return saved;
  }

  async addMealLog(profileId: string, entry: Pick<MealLog, "eatenOn" | "slot" | "mealId" | "description">) {
    const row: MealLog = { id: randomUUID(), profileId, ...entry, createdAt: new Date().toISOString() };
    this.meals.push(row);
    return row;
  }

  async listMealLogs(profileId: string) {
    return this.meals.filter((m) => m.profileId === profileId).sort((a, b) => b.eatenOn.localeCompare(a.eatenOn) || b.createdAt.localeCompare(a.createdAt));
  }

  async deleteProfileHealthData(profileId: string) {
    const keep = <T extends { profileId: string }>(rows: T[]) => rows.filter((r) => r.profileId !== profileId);
    this.meals = keep(this.meals);
    this.foodPrefs.delete(profileId);
    this.documents = keep(this.documents);
    this.biomarkers = keep(this.biomarkers);
    this.wearables = keep(this.wearables);
    this.symptoms = keep(this.symptoms);
    this.suggestions = keep(this.suggestions);
    this.messages = keep(this.messages);
    this.plans = keep(this.plans);
    this.history = keep(this.history);
    this.eventRequests = keep(this.eventRequests);
    this.timeline = keep(this.timeline);
  }
}
