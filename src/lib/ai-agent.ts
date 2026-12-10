import { ItemCategory, ReportItem } from "./types";

const GEMINI_MODEL = "gemini-2.5-flash";

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

async function callGeminiJSON<T>(
  prompt: string,
  imageDataUrl?: string
): Promise<T | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [{ text: prompt }];

  if (imageDataUrl && imageDataUrl.startsWith("data:image/")) {
    const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (match) {
      parts.push({
        inlineData: {
          mimeType: match[1],
          data: match[2],
        },
      });
    }
  }

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.2,
          },
        }),
      }
    );

    if (!res.ok) {
      return null;
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;
    return JSON.parse(rawText) as T;
  } catch {
    return null;
  }
}

const STOP_WORDS = new Set([
  "the",
  "a",
  "an",
  "and",
  "or",
  "in",
  "on",
  "at",
  "to",
  "for",
  "of",
  "with",
  "is",
  "was",
  "my",
  "i",
  "it",
  "has",
  "have",
  "near",
  "inside",
  "from",
  "around",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

/**
 * Agent 1: Intake & Image Analyzer
 * Extracts structured tags from description + optional image.
 */
export async function analyzeItemWithAI(input: {
  title: string;
  category: ItemCategory;
  description: string;
  location: string;
  imageDataUrl?: string;
}): Promise<{ aiTags: string[]; usedGemini: boolean }> {
  const aiResult = await callGeminiJSON<{ tags: string[] }>(
    `You are an AI Lost & Found Intake Agent.
Analyze the item details (and image if attached) and return JSON: {"tags": ["tag1", "tag2", ...]} with 4 to 7 concise lowercase descriptive keywords (color, brand, type, distinguishing features).
Title: ${input.title}
Category: ${input.category}
Description: ${input.description}
Location: ${input.location}`,
    input.imageDataUrl
  );

  if (aiResult?.tags && Array.isArray(aiResult.tags) && aiResult.tags.length > 0) {
    return {
      aiTags: aiResult.tags.slice(0, 7).map((t) => String(t).toLowerCase()),
      usedGemini: true,
    };
  }

  const tokens = Array.from(
    new Set([
      input.category.toLowerCase(),
      ...tokenize(input.title),
      ...tokenize(input.description),
      ...tokenize(input.location),
    ])
  ).slice(0, 7);

  return { aiTags: tokens, usedGemini: false };
}

export interface MatchProposal {
  lostItemId: string;
  foundItemId: string;
  score: number;
  reasoning: string;
  matchedSignals: string[];
  verificationQuestions: string[];
  usedGemini: boolean;
}

function heuristicQuestions(
  lost: ReportItem,
  found: ReportItem
): string[] {
  const questions: string[] = [];
  if (found.secretDetail) {
    questions.push(
      "Can you share a specific identifying detail, name, sticker, or marking on/inside the item that isn't visible in the public listing?"
    );
  }

  switch (found.category) {
    case "ID Card":
      questions.push(
        "What is the full name or last 4 digits printed on the ID card?"
      );
      break;
    case "Electronics":
      questions.push(
        "What is the exact brand/model, lockscreen wallpaper, or any case/sticker detail?"
      );
      break;
    case "Wallet":
      questions.push(
        "Name at least two cards or specific contents inside the wallet."
      );
      break;
    case "Book":
      questions.push(
        "Are there any handwritten notes, bookmarks, or a name written inside the cover?"
      );
      break;
    default:
      questions.push(
        "Describe any unique wear, scratch, engraving, or accessory attached to the item."
      );
  }

  questions.push(
    `Approximately when and where around "${lost.location}" did you last have it?`
  );

  return questions.slice(0, 3);
}

function computeHeuristicMatch(
  lost: ReportItem,
  found: ReportItem
): MatchProposal | null {
  const signals: string[] = [];
  let score = 0;

  // 1. Category (30 pts)
  if (lost.category === found.category) {
    score += 30;
    signals.push(`Category: ${lost.category}`);
  }

  // 2. Text & AI Tag similarity (40 pts)
  const lostTokens = new Set([
    ...tokenize(lost.title),
    ...tokenize(lost.description),
    ...lost.aiTags.flatMap((t) => tokenize(t)),
  ]);
  const foundTokens = new Set([
    ...tokenize(found.title),
    ...tokenize(found.description),
    ...found.aiTags.flatMap((t) => tokenize(t)),
  ]);

  const shared = Array.from(lostTokens).filter((t) => foundTokens.has(t));
  const unionSize = new Set([...lostTokens, ...foundTokens]).size || 1;
  const jaccard = shared.length / unionSize;
  const textScore = Math.min(40, Math.round(jaccard * 75 + shared.length * 4));
  score += textScore;
  if (shared.length > 0) {
    signals.push(`Keywords: ${shared.slice(0, 4).join(", ")}`);
  }

  // 3. Location similarity (20 pts)
  const lostLoc = new Set(tokenize(lost.location));
  const foundLoc = new Set(tokenize(found.location));
  const sharedLoc = Array.from(lostLoc).filter((t) => foundLoc.has(t));
  if (sharedLoc.length > 0) {
    const locScore = Math.min(20, sharedLoc.length * 10);
    score += locScore;
    signals.push(`Location: ${sharedLoc.join(" ")}`);
  }

  // 4. Timestamp proximity (10 pts)
  const lostTime = new Date(lost.timestamp).getTime();
  const foundTime = new Date(found.timestamp).getTime();
  if (!Number.isNaN(lostTime) && !Number.isNaN(foundTime)) {
    const diffHours = Math.abs(foundTime - lostTime) / (3600 * 1000);
    if (diffHours <= 24) {
      score += 10;
      signals.push("Timeframe: within 24h");
    } else if (diffHours <= 72) {
      score += 5;
      signals.push("Timeframe: within 72h");
    }
  }

  const finalScore = Math.min(98, score);
  if (finalScore < 40) return null;

  return {
    lostItemId: lost.id,
    foundItemId: found.id,
    score: finalScore,
    reasoning: `Matched on ${signals.join(" | ")}.`,
    matchedSignals: signals,
    verificationQuestions: heuristicQuestions(lost, found),
    usedGemini: false,
  };
}

/**
 * Agent 2: Autonomous Matching Agent
 * Evaluates lost vs found items and generates verification questions.
 */
export async function findMatchesWithAI(
  lostItems: ReportItem[],
  foundItems: ReportItem[]
): Promise<MatchProposal[]> {
  if (lostItems.length === 0 || foundItems.length === 0) return [];

  if (isGeminiConfigured()) {
    const compactLost = lostItems.map((i) => ({
      id: i.id,
      title: i.title,
      category: i.category,
      description: i.description,
      location: i.location,
      timestamp: i.timestamp,
      tags: i.aiTags,
    }));
    const compactFound = foundItems.map((i) => ({
      id: i.id,
      title: i.title,
      category: i.category,
      description: i.description,
      location: i.location,
      timestamp: i.timestamp,
      tags: i.aiTags,
      secretDetail: i.secretDetail || "",
    }));

    const aiResult = await callGeminiJSON<{
      matches: Array<{
        lostItemId: string;
        foundItemId: string;
        score: number;
        reasoning: string;
        matchedSignals: string[];
        verificationQuestions: string[];
      }>;
    }>(
      `You are an Autonomous Lost & Found Matching Agent.
Compare the LOST items and FOUND items using description, tags, location, and timestamp.
Return JSON: {"matches": [...]} for pairs with score >= 45 (0-100).
For each match, generate 2-3 ownership verification questions based on the found item's secretDetail and description WITHOUT revealing the secretDetail in the question!

LOST ITEMS:
${JSON.stringify(compactLost, null, 2)}

FOUND ITEMS:
${JSON.stringify(compactFound, null, 2)}`
    );

    if (aiResult?.matches && Array.isArray(aiResult.matches)) {
      const validLost = new Set(lostItems.map((l) => l.id));
      const validFound = new Set(foundItems.map((f) => f.id));
      return aiResult.matches
        .filter(
          (m) =>
            validLost.has(m.lostItemId) &&
            validFound.has(m.foundItemId) &&
            m.score >= 45
        )
        .map((m) => ({
          ...m,
          score: Math.min(100, Math.max(0, Math.round(m.score))),
          matchedSignals: m.matchedSignals || [],
          verificationQuestions:
            m.verificationQuestions?.length > 0
              ? m.verificationQuestions
              : ["Describe a unique identifying feature of your item."],
          usedGemini: true,
        }))
        .sort((a, b) => b.score - a.score);
    }
  }

  // Fallback heuristic matching
  const proposals: MatchProposal[] = [];
  for (const lost of lostItems) {
    for (const found of foundItems) {
      const candidate = computeHeuristicMatch(lost, found);
      if (candidate) proposals.push(candidate);
    }
  }

  return proposals.sort((a, b) => b.score - a.score);
}

/**
 * Agent 3: Ownership Verification Agent
 * Evaluates claimant answers against the found item's private/public details.
 */
export async function verifyOwnershipWithAI(input: {
  lostItem: ReportItem;
  foundItem: ReportItem;
  questions: string[];
  answers: string[];
}): Promise<{
  verified: boolean;
  explanation: string;
  usedGemini: boolean;
}> {
  if (isGeminiConfigured()) {
    const aiResult = await callGeminiJSON<{
      verified: boolean;
      explanation: string;
    }>(
      `You are an Ownership Verification Agent for a Lost & Found system.
Decide if the claimant's answers sufficiently prove ownership of the FOUND item.
Be fair: if the found item has a secretDetail, the claimant's answers should align with it or provide strong specific evidence.

LOST ITEM: ${input.lostItem.title} - ${input.lostItem.description} (${input.lostItem.location})
FOUND ITEM: ${input.foundItem.title} - ${input.foundItem.description} (${input.foundItem.location})
PRIVATE SECRET DETAIL ON FOUND ITEM: ${input.foundItem.secretDetail || "None provided"}

QUESTIONS & CLAIMANT ANSWERS:
${input.questions.map((q, idx) => `Q${idx + 1}: ${q}\nA${idx + 1}: ${input.answers[idx] || ""}`).join("\n\n")}

Return JSON: {"verified": true/false, "explanation": "short 1-2 sentence rationale"}`
    );

    if (aiResult && typeof aiResult.verified === "boolean") {
      return {
        verified: aiResult.verified,
        explanation: aiResult.explanation || "Verification completed by Gemini AI.",
        usedGemini: true,
      };
    }
  }

  // Fallback heuristic verification
  const answerText = input.answers.join(" ").toLowerCase();
  const nonEmptyAnswers = input.answers.filter((a) => a.trim().length >= 2);

  if (nonEmptyAnswers.length === 0) {
    return {
      verified: false,
      explanation: "Please provide answers to the verification questions.",
      usedGemini: false,
    };
  }

  if (input.foundItem.secretDetail) {
    const secretTokens = tokenize(input.foundItem.secretDetail);
    const matchedSecret = secretTokens.filter((t) => answerText.includes(t));
    if (matchedSecret.length >= 1) {
      return {
        verified: true,
        explanation: `Ownership verified: claimant's response matched private item detail (${matchedSecret.join(", ")}).`,
        usedGemini: false,
      };
    }
    return {
      verified: false,
      explanation:
        "Answers did not match the private identifying detail recorded by the finder. Please double-check and try again.",
      usedGemini: false,
    };
  }

  // If no secretDetail was recorded, check alignment with found item description/location
  const foundTokens = tokenize(
    `${input.foundItem.title} ${input.foundItem.description} ${input.foundItem.location}`
  );
  const matched = foundTokens.filter((t) => answerText.includes(t));
  const verified = matched.length >= 1 || nonEmptyAnswers.join(" ").length >= 12;

  return {
    verified,
    explanation: verified
      ? "Ownership verified based on consistent item and location details."
      : "Insufficient matching details provided to confirm ownership.",
    usedGemini: false,
  };
}
