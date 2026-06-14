import Anthropic from "@anthropic-ai/sdk";

// AI intelligence layer for search. Two jobs:
//   1. analyzeQuery  — fix typos, normalize, extract structured intent
//      ("mailot de fot brasil" -> "maillot de foot Brésil", category "sportswear")
//   2. rankRelevance — given the intended product and candidate result titles,
//      decide which ones are ACTUALLY that product (drops stores that merely
//      matched the words, e.g. a Boulanger category page for a football jersey)
//
// Both gracefully no-op when ANTHROPIC_API_KEY is unset, so the app still works
// without AI — it just won't typo-correct or relevance-filter.

// Haiku is intentional here: query analysis sits on the blocking search path,
// so latency matters. Override with ANTHROPIC_MODEL to use a larger model.
const MODEL = process.env.ANTHROPIC_MODEL || "claude-haiku-4-5";

let client: Anthropic | null = null;
function getClient(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  if (!client) client = new Anthropic();
  return client;
}

export const aiEnabled = () => !!process.env.ANTHROPIC_API_KEY;

export interface QueryIntent {
  /** Cleaned, typo-corrected search query to actually search with. */
  query: string;
  /** Original user input. */
  raw: string;
  brand?: string;
  category?: string;
  /** Distinctive keywords that MUST be present for a result to be relevant. */
  keywords: string[];
  corrected: boolean;
}

/** Fix typos + extract intent. Falls back to the raw query when AI is off. */
export async function analyzeQuery(raw: string): Promise<QueryIntent> {
  const c = getClient();
  const fallback: QueryIntent = { query: raw, raw, keywords: [], corrected: false };
  if (!c) return fallback;

  try {
    const res = await c.messages.create({
      model: MODEL,
      max_tokens: 300,
      system:
        "You normalize shopping search queries for a French price-comparison app. " +
        "Fix spelling/typos, expand abbreviations, and keep the user's language. " +
        "Extract the brand if obvious, a broad product category, and the distinctive " +
        "keywords a listing MUST contain to be the right product. Be concise.",
      messages: [{ role: "user", content: `User typed: "${raw}"` }],
      output_config: {
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: {
              query: { type: "string" },
              brand: { type: "string" },
              category: { type: "string" },
              keywords: { type: "array", items: { type: "string" } },
            },
            required: ["query", "keywords"],
            additionalProperties: false,
          },
        },
      },
    });
    const text = res.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") return fallback;
    const data = JSON.parse(text.text) as Partial<QueryIntent>;
    const query = (data.query || raw).trim();
    return {
      query,
      raw,
      brand: data.brand,
      category: data.category,
      keywords: Array.isArray(data.keywords) ? data.keywords : [],
      corrected: query.toLowerCase() !== raw.trim().toLowerCase(),
    };
  } catch {
    return fallback;
  }
}

export interface RankInput {
  index: number;
  retailer: string;
  title: string;
}

/**
 * Given the intended product and candidate listings, return the indices that
 * genuinely match, each with a 0-100 confidence. Used to drop irrelevant
 * stores/listings. Falls back to "keep everything" when AI is off.
 */
export async function rankRelevance(
  intent: QueryIntent,
  candidates: RankInput[]
): Promise<Map<number, number>> {
  const keep = new Map<number, number>();
  const c = getClient();
  if (!c || candidates.length === 0) {
    candidates.forEach((x) => keep.set(x.index, 100));
    return keep;
  }

  try {
    const res = await c.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system:
        "You verify whether e-commerce listings actually match the product the " +
        "user wants. For each candidate, score 0-100 how confident you are that " +
        "it is THE product (not just a page that shares some words, not a generic " +
        "category/search page, not an unrelated accessory). Be strict: a store " +
        "that doesn't sell this kind of product should score low.",
      messages: [
        {
          role: "user",
          content:
            `Wanted product: "${intent.query}"` +
            (intent.brand ? `\nBrand: ${intent.brand}` : "") +
            (intent.category ? `\nCategory: ${intent.category}` : "") +
            `\nMust-have keywords: ${intent.keywords.join(", ") || "(none)"}` +
            `\n\nCandidates:\n` +
            candidates
              .map((x) => `[${x.index}] (${x.retailer}) ${x.title}`)
              .join("\n"),
        },
      ],
      output_config: {
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: {
              results: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    index: { type: "integer" },
                    score: { type: "integer" },
                  },
                  required: ["index", "score"],
                  additionalProperties: false,
                },
              },
            },
            required: ["results"],
            additionalProperties: false,
          },
        },
      },
    });
    const text = res.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") {
      candidates.forEach((x) => keep.set(x.index, 100));
      return keep;
    }
    const data = JSON.parse(text.text) as {
      results: { index: number; score: number }[];
    };
    for (const r of data.results) keep.set(r.index, r.score);
    return keep;
  } catch {
    candidates.forEach((x) => keep.set(x.index, 100));
    return keep;
  }
}
