import { NextResponse } from "next/server";
import {
  MAX_BODY_BYTES,
  RATE_LIMIT_MAX_KEYS,
  RATE_LIMIT_MAX_REQUESTS,
  RATE_LIMIT_WINDOW_MS,
} from "@/lib/constants";
import { generateStructuredJson, LlmError } from "@/lib/llm";
import {
  buildCriticPrompt,
  buildMastermindPrompt,
  buildRepairPrompt,
  buildWorkhorsePrompt,
} from "@/lib/prompts";
import {
  AgentStepSchema,
  CriticOutputSchema,
  diffCalendarDays,
  getTodayInIndia,
  MastermindPlanSchema,
  RepairPayloadSchema,
  WorkhorseDraftPayloadSchema,
  type AgentRequest,
} from "@/lib/schema";
import { checkFeasibility } from "@/lib/validators";

export const runtime = "nodejs";
export const maxDuration = 120;

const requestWindowStore = new Map<string, number[]>();

/** Clears the in-memory sliding-window rate limiter (intended for deterministic tests). */
export function resetRateLimitStore(): void {
  requestWindowStore.clear();
}

function getClientKey(req: Request): string {
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  return realIp || "local";
}

function isRateLimited(clientKey: string, now: number = Date.now()): boolean {
  if (requestWindowStore.size > RATE_LIMIT_MAX_KEYS) {
    requestWindowStore.clear();
  }
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  const recent = (requestWindowStore.get(clientKey) ?? []).filter((ts) => ts > cutoff);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    requestWindowStore.set(clientKey, recent);
    return true;
  }
  recent.push(now);
  requestWindowStore.set(clientKey, recent);
  return false;
}

function errorResponse(error: string, status: number, retryable: boolean): NextResponse {
  return NextResponse.json({ error, retryable }, { status });
}

async function parseAndValidateRequest(
  req: Request,
): Promise<{ ok: true; data: AgentRequest } | { ok: false; response: NextResponse }> {
  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return {
      ok: false,
      response: errorResponse("Request payload exceeds the 150 KB limit.", 413, false),
    };
  }

  const rawBody = await req.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return {
      ok: false,
      response: errorResponse("Request payload exceeds the 150 KB limit.", 413, false),
    };
  }

  let jsonBody: unknown;
  try {
    jsonBody = JSON.parse(rawBody);
  } catch {
    return { ok: false, response: errorResponse("Request body must be valid JSON.", 400, false) };
  }

  const parsed = AgentStepSchema.safeParse(jsonBody);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .slice(0, 4)
      .map((i) => `${i.path.join(".") || "body"}: ${i.message}`)
      .join("; ");
    return { ok: false, response: errorResponse(`Invalid request: ${detail}`, 400, false) };
  }

  return { ok: true, data: parsed.data };
}

async function dispatchAgentStep(body: AgentRequest, today: string): Promise<NextResponse> {
  switch (body.step) {
    case "mastermind": {
      const data = await generateStructuredJson({
        prompt: buildMastermindPrompt(body.input, today),
        schema: MastermindPlanSchema,
      });
      return NextResponse.json({ step: "mastermind", data });
    }
    case "workhorse": {
      const data = await generateStructuredJson({
        prompt: buildWorkhorsePrompt(body.input, body.plan),
        schema: WorkhorseDraftPayloadSchema,
      });
      return NextResponse.json({ step: "workhorse", data });
    }
    case "critic": {
      const data = await generateStructuredJson({
        prompt: buildCriticPrompt({
          input: body.input,
          plan: body.plan,
          draft: body.draft,
          ruleIssues: body.ruleIssues,
          previousIssues: body.previousIssues,
        }),
        schema: CriticOutputSchema,
      });
      return NextResponse.json({ step: "critic", data });
    }
    case "repair": {
      const data = await generateStructuredJson({
        prompt: buildRepairPrompt({
          input: body.input,
          plan: body.plan,
          draft: body.draft,
          issues: body.issues,
        }),
        schema: RepairPayloadSchema,
      });
      return NextResponse.json({ step: "repair", data });
    }
  }
}

/** Handles authenticated server-side Gemini step invocations with strict validation and safe errors. */
export async function POST(req: Request): Promise<NextResponse> {
  try {
    if (isRateLimited(getClientKey(req))) {
      return errorResponse(
        "Too many planning requests from this client. Please wait a moment and retry.",
        429,
        true,
      );
    }

    const parsed = await parseAndValidateRequest(req);
    if (!parsed.ok) return parsed.response;

    const body = parsed.data;
    const today = getTodayInIndia();

    if (diffCalendarDays(today, body.input.eventDate) < 0) {
      return errorResponse(
        `Event date cannot be in the past (today in IST is ${today}).`,
        400,
        false,
      );
    }

    const feasibility = checkFeasibility(body.input);
    if (!feasibility.feasible) {
      return errorResponse(
        feasibility.reason ?? "Event inputs are not feasible as entered.",
        422,
        false,
      );
    }

    return await dispatchAgentStep(body, today);
  } catch (err: unknown) {
    if (err instanceof LlmError) {
      return errorResponse(err.safeMessage, err.statusCode, err.retryable);
    }
    return errorResponse("Unexpected server error while processing agent request.", 500, true);
  }
}
