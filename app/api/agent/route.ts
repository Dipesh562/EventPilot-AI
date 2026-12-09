import { NextResponse } from "next/server";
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
} from "@/lib/schema";
import { checkFeasibility } from "@/lib/validators";

export const runtime = "nodejs";
export const maxDuration = 120;

const MAX_BODY_BYTES = 150_000;

export async function POST(req: Request) {
  try {
    const contentLength = Number(req.headers.get("content-length") ?? "0");
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      return NextResponse.json(
        { error: "Request payload exceeds the 150 KB limit.", retryable: false },
        { status: 413 },
      );
    }

    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
      return NextResponse.json(
        { error: "Request payload exceeds the 150 KB limit.", retryable: false },
        { status: 413 },
      );
    }

    let jsonBody: unknown;
    try {
      jsonBody = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { error: "Request body must be valid JSON.", retryable: false },
        { status: 400 },
      );
    }

    const parsed = AgentStepSchema.safeParse(jsonBody);
    if (!parsed.success) {
      const detail = parsed.error.issues
        .slice(0, 4)
        .map((i) => `${i.path.join(".") || "body"}: ${i.message}`)
        .join("; ");
      return NextResponse.json(
        { error: `Invalid request: ${detail}`, retryable: false },
        { status: 400 },
      );
    }

    const body = parsed.data;
    const today = getTodayInIndia();

    if (diffCalendarDays(today, body.input.eventDate) < 0) {
      return NextResponse.json(
        {
          error: `Event date cannot be in the past (today in IST is ${today}).`,
          retryable: false,
        },
        { status: 400 },
      );
    }

    const feasibility = checkFeasibility(body.input);
    if (!feasibility.feasible) {
      return NextResponse.json(
        {
          error: feasibility.reason ?? "Event inputs are not feasible as entered.",
          retryable: false,
        },
        { status: 422 },
      );
    }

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
  } catch (err) {
    if (err instanceof LlmError) {
      return NextResponse.json(
        { error: err.safeMessage, retryable: err.retryable },
        { status: err.statusCode },
      );
    }
    return NextResponse.json(
      {
        error: "Unexpected server error while processing agent request.",
        retryable: true,
      },
      { status: 500 },
    );
  }
}

