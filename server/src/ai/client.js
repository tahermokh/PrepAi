// Single place where the app talks to the LLM (Claude API).
// Handles: missing key, timeouts, quota / rate limits, refusals and invalid output.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { AppError } from "../errors.js";

// Default: Claude Haiku 5.5, the cheapest current model ($0.10 / $0.50 per million tokens).
// For better quizzes, set CLAUDE_MODEL=claude-sonnet-5-5 or claude-opus-5-5 in server/.env.
export const MODEL = process.env.CLAUDE_MODEL || "claude-haiku-5-5";
const TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS || 90_000);

// Server-side refusal fallback exists for Opus/Sonnet/Fable, but not for Haiku 5.5.
const SUPPORTS_FALLBACK = !MODEL.startsWith("claude-haiku");
const fallbackParams = SUPPORTS_FALLBACK
  ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }
  : {};

export const isMockMode = () => process.env.AI_MOCK === "true";

let client;
function getClient() {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new AppError(
      503,
      "AI_KEY_MISSING",
      "The AI service is not configured: set ANTHROPIC_API_KEY in server/.env (or AI_MOCK=true for offline demo).",
    );
  }
  client ??= new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 2 });
  return client;
}

/**
 * Calls Claude and returns an object that matches `schema`.
 * @param {{ system: string, user: string, schema: import("zod").ZodType, effort?: string, maxTokens?: number }} opts
 */
export async function callStructured({ system, user, schema, effort = "low", maxTokens = 16000 }) {
  const anthropic = getClient();
  let response;
  try {
    response = await anthropic.beta.messages.parse({
      model: MODEL,
      max_tokens: maxTokens,
      // If a safety classifier declines, the API retries on a fallback model in the same call
      // (only on models that support it; otherwise a refusal becomes AI_REFUSED below).
      ...fallbackParams,
      system,
      messages: [{ role: "user", content: user }],
      output_config: { effort, format: betaZodOutputFormat(schema) },
    });
  } catch (err) {
    throw toAppError(err);
  }

  if (response.stop_reason === "refusal") {
    throw new AppError(422, "AI_REFUSED", "The AI declined this request. Try different content.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new AppError(502, "AI_TRUNCATED", "The AI answer was too long and got cut. Try fewer questions.");
  }

  // Second validation on our side: never trust model output blindly.
  const checked = schema.safeParse(response.parsed_output);
  if (!checked.success) {
    console.error("Invalid AI output:", checked.error.issues);
    throw new AppError(502, "AI_INVALID_OUTPUT", "The AI returned an invalid answer. Please try again.");
  }
  return checked.data;
}

function toAppError(err) {
  if (err instanceof AppError) return err;
  console.error("[AI error]", err?.constructor?.name, err?.message);
  if (err instanceof Anthropic.APIConnectionTimeoutError)
    return new AppError(504, "AI_TIMEOUT", "The AI took too long to answer. Please try again.");
  if (err instanceof Anthropic.APIConnectionError)
    return new AppError(502, "AI_UNREACHABLE", "Cannot reach the AI service. Check your internet connection.");
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.CredentialsError)
    return new AppError(503, "AI_KEY_INVALID", "The AI API key is invalid. Check ANTHROPIC_API_KEY.");
  if (err instanceof Anthropic.PermissionDeniedError)
    return new AppError(503, "AI_FORBIDDEN", "This API key is not allowed to use the configured model.");
  if (err instanceof Anthropic.RateLimitError)
    return new AppError(429, "AI_QUOTA", "AI quota or rate limit reached. Wait a minute and try again.");
  if (err instanceof Anthropic.PaymentRequiredError)
    return new AppError(402, "AI_BILLING", "The AI account has no credit left.");
  if (err instanceof Anthropic.BadRequestError)
    return new AppError(502, "AI_BAD_REQUEST", "The AI rejected the request: " + err.message);
  if (err instanceof Anthropic.APIError)
    return new AppError(502, "AI_ERROR", `AI service error (${err.status ?? "unknown"}). Please try again.`);
  return new AppError(500, "AI_UNKNOWN", "Unexpected error while calling the AI.");
}
