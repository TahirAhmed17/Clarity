/**
 * Isomorphic domain types used by UI, API routes and services.
 * Numeric DB columns are converted to numbers here; the original text is kept alongside.
 */

export type RecordSource = "extracted" | "user_provided" | "calculated" | "synthetic_seed";

export interface Profile {
  id: string;
  role: "member" | "reviewer";
  displayName: string;
  birthYear: number | null;
  sexAtBirth: string | null;
  goals: string[];
  routine: Record<string, string>;
  isSynthetic: boolean;
}

export interface HealthDocument {
  id: string;
  profileId: string;
  kind: "blood_report_pdf" | "apple_health_xml" | "wearable_csv";
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  status: "uploaded" | "processing" | "processed" | "failed";
  extractionMethod: string | null;
  collectedOn: string | null;
  errorMessage: string | null;
  isSynthetic: boolean;
  createdAt: string;
}

export interface Biomarker {
  id: string;
  profileId: string;
  documentId: string | null;
  code: string | null;
  nameAsReported: string;
  valueNumeric: number | null;
  valueText: string;
  unitAsReported: string | null;
  refLow: number | null;
  refHigh: number | null;
  refText: string | null;
  flagAsReported: string | null;
  observedOn: string | null;
  source: RecordSource;
  confidence: number | null;
  pageNumber: number | null;
  /** Present when the user corrected this record; holds the original extracted values. */
  correction?: { original: { valueText: string; unitAsReported: string | null; refText: string | null; source: string }; correctedAt: string } | null;
}

export interface BiomarkerCorrectionInput {
  valueText: string;
  unitAsReported: string | null;
  refText: string | null;
}

export type NewBiomarker = Omit<Biomarker, "id" | "profileId">;

export type WearableMetricType =
  | "steps"
  | "active_energy"
  | "resting_heart_rate"
  | "heart_rate"
  | "hrv_sdnn"
  | "sleep_asleep";

export interface WearableMetric {
  id: string;
  profileId: string;
  documentId: string | null;
  metricType: WearableMetricType;
  value: number;
  unit: "count" | "kcal" | "bpm" | "ms" | "min";
  aggregation: "sum" | "avg" | "min" | "max";
  day: string;
  sampleCount: number;
  sourceFormat: string;
  sourceName: string | null;
}

export type NewWearableMetric = Omit<WearableMetric, "id" | "profileId">;

export interface SymptomEntry {
  id: string;
  profileId: string;
  description: string;
  severity: number | null;
  startedOn: string | null;
  resolvedOn: string | null;
  tags: string[];
  source: RecordSource;
  createdAt: string;
}

export interface SupplementCatalogueItem {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  relevanceNotes: string;
  cautionNotes: string;
  sourceUrl: string | null;
  isSample: boolean;
}

export interface SupplementSuggestion {
  id: string;
  profileId: string;
  catalogueId: string;
  rationale: string;
  status: "pending" | "approved" | "changed" | "rejected";
  reviewerDose: string | null;
  reviewerNote: string | null;
  reviewedAt: string | null;
  isSimulatedReview: boolean;
  createdAt: string;
}

export interface WellnessEvent {
  id: string;
  slug: string;
  title: string;
  category: string;
  description: string;
  howItMayHelp: string;
  expectedOutcome: string;
  tags: string[];
  location: string | null;
  startsAt: string | null;
  priceText: string | null;
  isSample: boolean;
}

export interface ChatMessage {
  id: string;
  profileId: string;
  conversationId: string;
  role: "user" | "assistant";
  content: string;
  structured: unknown | null;
  engine: string | null;
  createdAt: string;
}

export type RangeStatus = "below" | "within" | "above" | "no_range" | "not_numeric";

/* ---------------- M2 ---------------- */

export type ActionCategory = "movement" | "nutrition" | "sleep" | "supplement" | "professional" | "other";

export interface PlanActionItem {
  id: string;
  title: string;
  detail: string;
  category: ActionCategory;
  status: "pending" | "completed" | "skipped";
  reasons?: string[];
  evidenceChunkIds?: string[];
}

export interface ActionPlan {
  id: string;
  profileId: string;
  planDate: string;
  primaryAction: PlanActionItem;
  supportingActions: PlanActionItem[];
  rationale: string;
  generatedBy: string;
  status: "active" | "superseded";
  createdAt: string;
}

export interface ActionHistoryEntry {
  id: string;
  profileId: string;
  planId: string | null;
  actionId: string;
  actionTitle: string;
  category: string;
  outcome: "completed" | "skipped";
  note: string | null;
  createdAt: string;
}

export interface EventRequest {
  id: string;
  profileId: string;
  eventId: string;
  status: "requested" | "mock_confirmed" | "cancelled";
  note: string | null;
  isMock: boolean;
  createdAt: string;
}

/** Phase 1: first-time onboarding. Stored in profiles.preferences.onboarding (no new column). */
export interface OnboardingState {
  status: "not_started" | "completed" | "skipped";
  at: string | null;
}

/** Phase 1: the Supabase Auth identity a profile is created for (only what's needed). */
export interface AuthIdentity {
  authUserId: string;
  email: string | null;
  /** From the provider (e.g. Google full name), used only as the initial display name. */
  name: string | null;
}

/** M6: dietary pattern and exclusions. Exclusions are HARD filters on every food suggestion. */
export type DietPattern = "none" | "vegetarian" | "vegan" | "pescatarian";
export type FoodExclusion = "dairy" | "egg" | "gluten" | "nuts" | "peanuts" | "fish" | "shellfish" | "soy" | "sesame" | "pork" | "alcohol";
export interface FoodPreferences {
  pattern: DietPattern;
  exclusions: FoodExclusion[];
  /** Free-text dislikes, matched against meal names and ingredients (case-insensitive). */
  dislikes: string[];
  updatedAt: string | null;
}
export const DEFAULT_FOOD_PREFERENCES: FoodPreferences = { pattern: "none", exclusions: [], dislikes: [], updatedAt: null };

export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";
export interface MealLog {
  id: string;
  profileId: string;
  eatenOn: string;
  slot: MealSlot;
  mealId: string | null;
  description: string;
  createdAt: string;
}

export interface TimelineNote {
  id: string;
  profileId: string;
  kind: string;
  title: string;
  detail: Record<string, unknown>;
  occurredAt: string;
}

export type SuggestionReview =
  | { status: "approved"; reviewerDose: string; reviewerNote?: string | null }
  | { status: "changed"; catalogueId: string; reviewerDose?: string | null; reviewerNote: string }
  | { status: "rejected"; reviewerNote: string };

/** One personal measurement and where it came from (demo sprint: age, height, weight). */
export interface Measurement {
  value: number;
  unit: "years" | "cm" | "kg";
  /** "report" = read from an uploaded report and confirmed; "user" = typed by the person. */
  source: "report" | "user";
  documentId: string | null;
  /** Date the value applies to (the report's collection date, or the day it was entered). */
  recordedOn: string | null;
  confirmedAt: string;
}

export interface PersonalMeasurements {
  ageYears?: Measurement;
  heightCm?: Measurement;
  weightKg?: Measurement;
}

/** A value read from a report header, before the person confirms it. */
export interface ExtractedMeasure {
  value: number;
  unit: "years" | "cm" | "kg";
  /** The text as printed, for provenance. */
  raw: string;
}

export interface ExtractedPersonalDetails {
  ageYears: ExtractedMeasure | null;
  heightCm: ExtractedMeasure | null;
  weightKg: ExtractedMeasure | null;
  ambiguous: string[];
}
