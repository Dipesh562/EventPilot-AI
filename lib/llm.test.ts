import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const generateContentMock = vi.fn();

vi.mock("@google/genai", () => ({
  GoogleGenAI: vi.fn().mockImplementation(() => ({
    models: {
      generateContent: generateContentMock,
    },
  })),
}));

import { generateStructuredJson, LlmError } from "./llm";

const TestSchema = z.object({
  title: z.string().min(3),
  count: z.number().int().min(1),
});

describe("generateStructuredJson", () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalModel = process.env.GEMINI_MODEL;

  beforeEach(() => {
    generateContentMock.mockReset();
    process.env.GEMINI_API_KEY = '"AIza-fake-test-secret-key"';
    process.env.GEMINI_MODEL = '"gemini-3.5-flash-lite"';
  });

  afterEach(() => {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
    if (originalModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = originalModel;
  });

  it("parses valid structured JSON and strips surrounding quotes from env vars", async () => {
    generateContentMock.mockResolvedValueOnce({
      text: JSON.stringify({ title: "TechFest", count: 5 }),
    });

    const out = await generateStructuredJson({ prompt: "Hello", schema: TestSchema });
    expect(out).toEqual({ title: "TechFest", count: 5 });
    expect(generateContentMock).toHaveBeenCalledTimes(1);
    expect(generateContentMock.mock.calls[0]?.[0]?.model).toBe("gemini-3.5-flash-lite");
  });

  it("retries once with Zod validation feedback when first response fails validation", async () => {
    generateContentMock
      .mockResolvedValueOnce({ text: JSON.stringify({ title: "X", count: 0 }) })
      .mockResolvedValueOnce({ text: JSON.stringify({ title: "Valid", count: 2 }) });

    const out = await generateStructuredJson({ prompt: "Make plan", schema: TestSchema });
    expect(out).toEqual({ title: "Valid", count: 2 });
    expect(generateContentMock).toHaveBeenCalledTimes(2);
    const secondPrompt = String(generateContentMock.mock.calls[1]?.[0]?.contents ?? "");
    expect(secondPrompt).toContain("PREVIOUS ATTEMPT FAILED VALIDATION");
  });

  it("retries on malformed JSON and fails safely if second attempt is also malformed", async () => {
    generateContentMock
      .mockResolvedValueOnce({ text: "{not json" })
      .mockResolvedValueOnce({ text: "{still bad" });

    await expect(
      generateStructuredJson({ prompt: "Make plan", schema: TestSchema }),
    ).rejects.toMatchObject({
      statusCode: 502,
      safeMessage: "Model output was not valid JSON.",
    });
    expect(generateContentMock).toHaveBeenCalledTimes(2);
  });

  it("classifies SDK status codes and AbortError cleanly without leaking API key", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const abortErr = new Error("Request aborted");
    abortErr.name = "AbortError";
    generateContentMock.mockRejectedValueOnce(abortErr);

    await expect(
      generateStructuredJson({ prompt: "Test timeout", schema: TestSchema }),
    ).rejects.toMatchObject({
      statusCode: 504,
      retryable: true,
    });

    const err401 = Object.assign(new Error("API key not valid for AIza-fake-test-secret-key"), {
      status: 401,
    });
    generateContentMock.mockRejectedValueOnce(err401);

    try {
      await generateStructuredJson({ prompt: "Test auth", schema: TestSchema });
      expect.unreachable("Should have thrown LlmError");
    } catch (caught: unknown) {
      expect(caught).toBeInstanceOf(LlmError);
      const llmErr = caught as LlmError;
      expect(llmErr.statusCode).toBe(502);
      expect(llmErr.retryable).toBe(false);
      expect(llmErr.safeMessage).not.toContain("AIza-fake-test-secret-key");
    }

    const err503 = Object.assign(new Error("Model overloaded"), { status: 503 });
    generateContentMock.mockRejectedValueOnce(err503);
    await expect(
      generateStructuredJson({ prompt: "Test 503", schema: TestSchema }),
    ).rejects.toMatchObject({
      statusCode: 503,
      retryable: true,
    });

    consoleSpy.mockRestore();
  });
});

