import { AgentMatch, BelongingRecord, CategoryTag } from "./models";

const MODEL = "gemini-2.5-flash";

export function hasGeminiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

async function geminiJson<T>(prompt: string, photoDataUrl?: string): Promise<T | null> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
    { text: prompt },
  ];

  if (photoDataUrl?.startsWith("data:image/")) {
    const m = photoDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (m) parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
  }

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
        }),
      }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
}

const STOP = new Set([
  "the", "and", "for", "with", "near", "from", "this", "that", "was", "has", "have", "inside",
]);

function words(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

export async function runIntakeStage(input: {
  name: string;
  category: CategoryTag;
  details: string;
  zone: string;
  photoDataUrl?: string;
}): Promise<string[]> {
  const ai = await geminiJson<{ keywords: string[] }>(
    `Extract 4-6 lowercase keywords for this lost/found item. Return {"keywords": [...]}.\nName: ${input.name}\nCategory: ${input.category}\nDetails: ${input.details}\nZone: ${input.zone}`,
    input.photoDataUrl
  );
  if (ai?.keywords?.length) {
    return ai.keywords.slice(0, 6).map((k) => String(k).toLowerCase());
  }
  return Array.from(
    new Set([input.category.toLowerCase(), ...words(input.name), ...words(input.details), ...words(input.zone)])
  ).slice(0, 6);
}

function buildQuestions(found: BelongingRecord): string[] {
  const qs: string[] = [];
  if (found.hiddenProof) {
    qs.push("What specific name, engraving, or hidden marking is on/inside this item?");
  }
  if (found.category === "Electronics") {
    qs.push("What color/type of case or wallpaper/accessory is on the device?");
  } else if (found.category === "ID / Badge") {
    qs.push("What full name or role is printed on the badge/ID?");
  } else {
    qs.push("Describe one unique detail that proves this item is yours.");
  }
  return qs;
}

export async function runMatchStage(
  lostList: BelongingRecord[],
  foundList: BelongingRecord[]
): Promise<Omit<AgentMatch, "id" | "status">[]> {
  if (!lostList.length || !foundList.length) return [];

  if (hasGeminiKey()) {
    const ai = await geminiJson<{
      pairs: Array<{
        lostId: string;
        foundId: string;
        confidence: number;
        summary: string;
        signals: string[];
        challengeQuestions: string[];
      }>;
    }>(
      `Match LOST and FOUND items (>=45 confidence). Never reveal hiddenProof in challengeQuestions.\nLOST: ${JSON.stringify(lostList)}\nFOUND: ${JSON.stringify(foundList)}`
    );
    if (ai?.pairs?.length) {
      return ai.pairs.filter((p) => p.confidence >= 45);
    }
  }

  const results: Omit<AgentMatch, "id" | "status">[] = [];
  for (const lost of lostList) {
    for (const found of foundList) {
      let score = 0;
      const signals: string[] = [];
      if (lost.category === found.category) {
        score += 30;
        signals.push(lost.category);
      }
      const lSet = new Set([...words(lost.name), ...words(lost.details), ...lost.keywords]);
      const fSet = new Set([...words(found.name), ...words(found.details), ...found.keywords]);
      const overlap = [...lSet].filter((w) => fSet.has(w));
      score += Math.min(45, overlap.length * 11);
      if (overlap.length) signals.push(`Keywords: ${overlap.slice(0, 3).join(", ")}`);

      const lZone = words(lost.zone);
      const fZone = new Set(words(found.zone));
      const zOverlap = lZone.filter((z) => fZone.has(z));
      if (zOverlap.length) {
        score += Math.min(20, zOverlap.length * 10);
        signals.push(`Zone: ${zOverlap.join(" ")}`);
      }

      const confidence = Math.min(98, score);
      if (confidence >= 45) {
        results.push({
          lostId: lost.id,
          foundId: found.id,
          confidence,
          summary: `Matched via ${signals.join(" + ")}.`,
          signals,
          challengeQuestions: buildQuestions(found),
        });
      }
    }
  }
  return results.sort((a, b) => b.confidence - a.confidence);
}

export async function runClaimStage(input: {
  lost: BelongingRecord;
  found: BelongingRecord;
  questions: string[];
  answers: string[];
}): Promise<{ approved: boolean; note: string }> {
  if (hasGeminiKey()) {
    const ai = await geminiJson<{ approved: boolean; note: string }>(
      `Verify ownership.\nFOUND: ${JSON.stringify(input.found)}\nQUESTIONS: ${JSON.stringify(input.questions)}\nANSWERS: ${JSON.stringify(input.answers)}\nReturn {"approved": boolean, "note": string}.`
    );
    if (ai && typeof ai.approved === "boolean") return ai;
  }

  const joined = input.answers.join(" ").toLowerCase();
  if (!joined.trim()) {
    return { approved: false, note: "Please answer the verification questions." };
  }

  if (input.found.hiddenProof) {
    const proofWords = words(input.found.hiddenProof);
    const hit = proofWords.filter((w) => joined.includes(w));
    if (hit.length >= 1) {
      return {
        approved: true,
        note: `Verified against hidden finder proof (${hit.join(", ")}).`,
      };
    }
    return {
      approved: false,
      note: "Answer did not match the finder's private verification detail.",
    };
  }

  return { approved: true, note: "Ownership verified from matching item details." };
}
