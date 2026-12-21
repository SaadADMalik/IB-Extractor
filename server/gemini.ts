import { record } from "./activity";
import { ServiceUnavailableException } from "@nestjs/common";
import { setTimeout as wait } from "node:timers/promises";
import { z } from "zod";

const responseSchema = z.object({
  candidates: z
    .array(
      z.object({
        finishReason: z.string().optional(),
        content: z.object({
          role: z.string().optional(),
          parts: z
            .array(
              z
                .object({
                  text: z.string().optional(),
                  thought: z.boolean().optional(),
                  functionCall: z
                    .object({
                      name: z.string(),
                      args: z.unknown(),
                      id: z.string().optional(),
                    })
                    .passthrough()
                    .optional(),
                })
                .passthrough(),
            )
            .min(1),
        }),
      }),
    )
    .min(1),
});

export async function generate(
  stage: "plan" | "extract" | "audio" | "image",
  payload: object,
) {
  const key = process.env.GEMINI_API_KEY;
  if (!key?.trim())
    throw new ServiceUnavailableException(
      "Gemini is not configured. Ask the administrator to set GEMINI_API_KEY.",
    );
  const model = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
  const url =
    "https://generativelanguage.googleapis.com/v1beta/models/" +
    encodeURIComponent(model) +
    ":generateContent";
  // A timed-out signal cannot be reused. Worst case for all three stages is 180s plus queueing.
  for (let attempt = 1; attempt <= 2; attempt++) {
    const signal = AbortSignal.timeout(
      stage === "audio" || stage === "image" ? 40000 : 25000,
    );
    const start = performance.now();
    const res = await fetch(url, {
      method: "POST",
      signal,
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(payload),
    }).catch(() => null);
    console.info(
      "Gemini",
      stage,
      "attempt",
      attempt,
      "status",
      res?.status ?? "connection",
    );
    const event = {
      type: "model" as const,
      stage,
      status: res?.status ?? 0,
      ms: Math.round(performance.now() - start),
    };
    if (!res?.ok) {
      record(event);
      await res?.body?.cancel().catch(() => {});
      if (res?.status === 400)
        throw new ServiceUnavailableException(
          "Gemini rejected the analysis request (400). Check the model configuration and schema.",
        );
      if (res?.status === 429)
        throw new ServiceUnavailableException(
          "Gemini rate limit (429). Wait before retrying. No draft was created.",
        );
      if (res?.status === 403 || res?.status === 401)
        throw new ServiceUnavailableException(
          "Gemini access denied (" +
            res.status +
            "). Check the server configuration.",
        );
      if (
        attempt === 1 &&
        (!res || [500, 502, 503, 504].includes(res.status))
      ) {
        await wait(350);
        continue;
      }
      throw new ServiceUnavailableException(
        "Gemini unavailable (" +
          (res?.status ?? (signal.aborted ? "timeout" : "connection")) +
          "). Please retry.",
      );
    }
    const body = await res.json().catch(() => null);
    if (signal.aborted) {
      record({
        ...event,
        status: 0,
        ms: Math.round(performance.now() - start),
      });
      if (attempt === 1) continue;
      throw new ServiceUnavailableException(
        "Gemini timed out reading the response. Please retry.",
      );
    }
    const usage = z
      .object({
        promptTokenCount: z.number().nonnegative(),
        totalTokenCount: z.number().nonnegative(),
      })
      .safeParse(body?.usageMetadata);
    record(
      usage.success
        ? {
            ...event,
            input: usage.data.promptTokenCount,
            total: usage.data.totalTokenCount,
          }
        : event,
    );
    const result = responseSchema.safeParse(body);
    if (
      !result.success ||
      ![undefined, "STOP"].includes(result.data.candidates[0].finishReason)
    )
      break;
    return result.data.candidates[0].content;
  }
  throw new ServiceUnavailableException(
    "Gemini returned an incomplete response. Please retry.",
  );
}
