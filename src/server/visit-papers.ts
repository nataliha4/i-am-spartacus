import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { MAX_NEXT_STEP_TEXT, MAX_NEXT_STEPS } from "../shared/limits";
import { AppError } from "./store";

// Reading a visit's papers (photos kept with its ⛑️ Visit entry) for the
// next steps they set out. The photos are sent to the Claude API; only the
// steps come back, and the person saves them with the entry.
// A visit keeps up to 10 photos; all of them are read together.
const MAX_PAPERS = 10;

export type VisitPaper = { image: string; mediaType: string };
export type ReadVisitPapers = (request: {
  images: VisitPaper[];
  // What the visit is called on the Timeline, e.g. "Knee appointment".
  visit: string;
}) => Promise<string[]>;

const modelOutputSchema = z.object({ steps: z.array(z.string()) });

export const visitInstructions = () =>
  [
    "You read photos of the paperwork someone was given at a medical visit (an after-visit summary, a referral, a prescription, test orders, discharge instructions) and list their next course of action, for their own health tracker.",
    "Return each next step as one short bullet in plain everyday English, addressed to them, starting with what to do: 'Start physical therapy for the right knee: 2–3 visits a week for 6–8 weeks', 'Book a follow-up in 6 weeks', 'Take ibuprofen 400 mg twice a day with food for 10 days', 'Get blood work done before the next visit'.",
    "Include what the papers ask or arrange: referrals and therapy (with how often and for how long), follow-up visits, tests and imaging, medicines started, changed or stopped (with dose and schedule as written), things to check or bring (such as checking insurance coverage when the papers say to), and whom to contact with questions (the office's name and phone number are fine for that).",
    "Only what the papers say: don't add advice, diagnoses or explanations of your own, and don't repeat the same step twice. Pages of one visit go together; combine them.",
    "Leave out personal details: the patient's name, date of birth, address and phone, record or member numbers, Social Security numbers, insurance group or subscriber IDs, and diagnosis codes. Never copy them into a step.",
    `List at most ${MAX_NEXT_STEPS} steps, most important first. If the papers give no next steps, return an empty list.`,
  ].join("\n\n");

/** Trimmed, de-duplicated, capped steps from the model's answer. */
export function cleanSteps(steps: string[]): string[] {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const raw of steps) {
    const step = raw
      .replace(/^[\s•\-*\d.)]+/, "")
      .trim()
      .slice(0, MAX_NEXT_STEP_TEXT);
    const key = step.toLowerCase();
    if (!step || seen.has(key)) continue;
    seen.add(key);
    kept.push(step);
    if (kept.length === MAX_NEXT_STEPS) break;
  }
  return kept;
}

export function claudeVisitReader(apiKey: string): ReadVisitPapers {
  const client = new Anthropic({ apiKey, timeout: 90_000, maxRetries: 2 });
  return async ({ images, visit }) => {
    const papers = images.slice(0, MAX_PAPERS);
    let response;
    try {
      response = await client.beta.messages.parse({
        model: "claude-opus-5-5",
        max_tokens: 4000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { format: betaZodOutputFormat(modelOutputSchema) },
        system: visitInstructions(),
        messages: [
          {
            role: "user",
            content: [
              ...papers.flatMap(({ image, mediaType }, index) => [
                {
                  type: "text" as const,
                  text: `Page ${index + 1} of ${papers.length}:`,
                },
                {
                  type: "image" as const,
                  source: {
                    type: "base64" as const,
                    media_type: mediaType as
                      "image/jpeg" | "image/png" | "image/webp",
                    data: image,
                  },
                },
              ]),
              {
                type: "text",
                text: `These are from a visit they call "${visit.slice(0, 200)}". List the next steps.`,
              },
            ],
          },
        ],
      });
    } catch (error) {
      if (error instanceof Anthropic.RateLimitError)
        throw new AppError(
          429,
          "RATE_LIMITED",
          "Reading visit papers is busy right now. Please try again in a minute.",
        );
      console.error(
        JSON.stringify({
          event: "visit_read_failed",
          ...(error instanceof Anthropic.APIError
            ? { status: error.status, type: error.name }
            : { type: error instanceof Error ? error.name : "unknown" }),
        }),
      );
      throw new AppError(
        502,
        "VISIT_UNREADABLE",
        "Couldn't read the visit's photos. Please try again.",
      );
    }
    if (response.stop_reason === "refusal" || !response.parsed_output)
      throw new AppError(
        422,
        "VISIT_UNREADABLE",
        "Couldn't find next steps in the visit's photos.",
      );
    return cleanSteps(response.parsed_output.steps);
  };
}

/**
 * Canned steps for browser tests, so CI never calls the real model. Only
 * ever enabled with NODE_ENV=test (see visitReaderFromEnv).
 */
export const fakeVisitReader: ReadVisitPapers = async ({ images }) =>
  cleanSteps([
    "Start physical therapy for the right knee: 2–3 visits a week for 6–8 weeks",
    "Check with your insurance that physical therapy is covered",
    ...(images.length > 1 ? ["Book a follow-up visit in 8 weeks"] : []),
  ]);

export function visitReaderFromEnv(
  env = process.env,
): ReadVisitPapers | undefined {
  const key = env.ANTHROPIC_API_KEY?.trim();
  if (key) return claudeVisitReader(key);
  if (env.NODE_ENV === "test" && env.SCREENSHOT_IMPORT_FAKE === "true")
    return fakeVisitReader;
  return undefined;
}
