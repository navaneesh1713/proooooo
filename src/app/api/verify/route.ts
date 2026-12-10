import { NextRequest, NextResponse } from "next/server";
import { verifyOwnershipWithAI } from "@/lib/ai-agent";
import { getStore } from "@/lib/store";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const matchId = String(body.matchId || "");
    const answers: string[] = Array.isArray(body.answers)
      ? body.answers.map((a: unknown) => String(a ?? ""))
      : [];

    const store = getStore();
    const match = store.matches.find((m) => m.id === matchId);
    if (!match) {
      return NextResponse.json({ error: "Match not found." }, { status: 404 });
    }

    const lostItem = store.items.find((i) => i.id === match.lostItemId);
    const foundItem = store.items.find((i) => i.id === match.foundItemId);
    if (!lostItem || !foundItem) {
      return NextResponse.json(
        { error: "Associated items not found." },
        { status: 404 }
      );
    }

    const result = await verifyOwnershipWithAI({
      lostItem,
      foundItem,
      questions: match.verificationQuestions,
      answers,
    });

    match.verificationExplanation = result.explanation;

    if (result.verified) {
      match.verificationStatus = "verified";
      match.recoveryCode = `REC-${Math.floor(1000 + Math.random() * 9000)}`;
      lostItem.status = "recovered";
      foundItem.status = "recovered";

      store.notifications.unshift({
        id: `notif-${Date.now()}`,
        recipientEmail: lostItem.contactEmail,
        subject: `Ownership Verified! Recovery Code: ${match.recoveryCode}`,
        message: `Your ownership of "${foundItem.title}" is confirmed. Contact ${foundItem.contactEmail} or visit ${foundItem.location} with code ${match.recoveryCode} to collect your item.`,
        matchId: match.id,
        createdAt: new Date().toISOString(),
      });
    } else {
      match.verificationStatus = "rejected";
      store.notifications.unshift({
        id: `notif-${Date.now()}`,
        recipientEmail: lostItem.contactEmail,
        subject: `Verification Needs More Detail`,
        message: `Claim for "${foundItem.title}" was not verified yet: ${result.explanation}`,
        matchId: match.id,
        createdAt: new Date().toISOString(),
      });
    }

    return NextResponse.json({
      match,
      verified: result.verified,
      explanation: result.explanation,
      notifications: store.notifications,
    });
  } catch {
    return NextResponse.json(
      { error: "Invalid verification request." },
      { status: 400 }
    );
  }
}
