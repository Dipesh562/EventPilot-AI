/**
 * Shared domain thresholds, bounds, and infrastructure constants.
 * Centralizes rules and limits so validators, prompts, API routes, and UI stay in lockstep.
 */

/** Minimum required reserve ratio (5% of budget) to absorb day-of variances. */
export const CONTINGENCY_RATE = 0.05;

/** Bounded repair rounds per run to cap latency and Gemini API calls. */
export const MAX_REPAIR_ROUNDS = 2;

/** Maximum qualitative issues returned per Devil's Advocate review pass. */
export const MAX_CRITIC_ISSUES = 6;

/** Default daily event start time (24h HH:MM). */
export const DEFAULT_START_TIME = "10:00";

/** Default event duration in hours and allowed bounds (same calendar day). */
export const DEFAULT_DURATION_HOURS = 6;
export const MIN_DURATION_HOURS = 1;
export const MAX_DURATION_HOURS = 18;

/** Default food budget floor assumption per guest in INR. */
export const DEFAULT_FOOD_FLOOR_PER_GUEST = 80;

/** Coordinator count bounds accepted by schema and forms. */
export const MIN_COORDINATORS = 1;
export const MAX_COORDINATORS = 50;

/** Crowd-to-coordinator ratio above which a manual staffing advisory fires. */
export const GUESTS_PER_COORDINATOR_ADVISORY_THRESHOLD = 60;

/** Share threshold above which one coordinator owning >60% while another has <=1 triggers a warning. */
export const WORKLOAD_IMBALANCE_SHARE_THRESHOLD = 0.6;
export const MIN_TASKS_FOR_WORKLOAD_CHECK = 3;

/** Input text and monetary bounds enforced at schema & API boundaries. */
export const MAX_EVENT_TYPE_LENGTH = 100;
export const MAX_NOTES_LENGTH = 500;
export const MAX_BUDGET_INR = 100_000_000;
export const MAX_GUEST_COUNT = 100_000;

/** Time math constants. */
export const MINUTES_PER_HOUR = 60;
export const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
export const MS_PER_DAY = 1000 * 60 * 60 * 24;

/** Readiness percentage bounds. */
export const READINESS_SCORE_MIN = 0;
export const READINESS_SCORE_MAX = 100;

/** LLM and serverless API constraints. */
export const DEFAULT_LLM_MODEL = "gemini-3.5-flash-lite";
export const LLM_TIMEOUT_MS = 45_000;
export const API_MAX_DURATION_SECONDS = 120;
export const MAX_BODY_BYTES = 150_000;

/** In-memory per-client burst protection (40 steps/min supports 5+ full multi-step runs). */
export const RATE_LIMIT_WINDOW_MS = 60_000;
export const RATE_LIMIT_MAX_REQUESTS = 40;
export const RATE_LIMIT_MAX_KEYS = 2_000;

/** Versioned localStorage persistence key. */
export const EVENT_STORAGE_KEY = "eventpilot-workspace-v1";

