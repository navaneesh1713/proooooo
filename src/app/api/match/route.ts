import { NextResponse } from "next/server";
import { findMatchesWithAI } from "@/lib/ai-agent";
import { getStore } from "@/lib/store";
import { MatchCandidate } from "@/lib/types";

export async function POST() {
  const store = getStore();
  const lostItems = store.items.filter(
    (i) => i.type === "lost" && i.status !== "recovered"
  );
  const foundItems = store.items.filter(
    (i) => i.type === "found" && i.status !== "recovered"
  );

  const proposals = await findMatchesWithAI(lostItems, foundItems);

  const existingPairs = new Set(
    store.matches.map((m) => `${m.lostItemId}::${m.foundItemId}`)
  );

  const createdMatches: MatchCandidate[] = [];

  for (const proposal of proposals) {
    const key = `${proposal.lostItemId}::${proposal.foundItemId}`;
    if (existingPairs.has(key)) continue;

    const match: MatchCandidate = {
      id: `match-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      lostItemId: proposal.lostItemId,
      foundItemId: proposal.foundItemId,
      score: proposal.score,
      reasoning: proposal.reasoning,
      matchedSignals: proposal.matchedSignals,
      verificationQuestions: proposal.verificationQuestions,
      verificationStatus: "questions_sent",
      createdAt: new Date().toISOString(),
    };

    store.matches.unshift(match);
    createdMatches.push(match);
    existingPairs.add(key);

    const lostItem = store.items.find((i) => i.id === proposal.lostItemId);
    const foundItem = store.items.find((i) => i.id === proposal.foundItemId);

    if (lostItem && lostItem.status === "open") lostItem.status = "matched";
    if (foundItem && foundItem.status === "open") foundItem.status = "matched";

    if (lostItem && foundItem) {
      store.notifications.unshift({
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        recipientEmail: lostItem.contactEmail,
        subject: `Potential Match Found (${proposal.score}% confidence)`,
        message: `Matching Agent linked your lost "${lostItem.title}" with found "${foundItem.title}". Please answer the verification questions to claim it.`,
        matchId: match.id,
        createdAt: new Date().toISOString(),
      });
    }
  }

  return NextResponse.json({
    newMatchesCount: createdMatches.length,
    matches: store.matches,
    notifications: store.notifications,
  });
}
