import { NextRequest, NextResponse } from "next/server";
import { getRepo, resetRepo } from "@/server/db";
import { BelongingRecord, CategoryTag, ReportKind } from "@/server/models";
import {
  hasGeminiKey,
  runClaimStage,
  runIntakeStage,
  runMatchStage,
} from "@/server/pipeline";

function snapshot() {
  const repo = getRepo();
  const records = Array.from(repo.records.values()).map(
    ({ hiddenProof: _hidden, ...pub }) => pub
  );
  const matches = Array.from(repo.matches.values());
  return {
    records,
    matches,
    events: repo.events,
    engine: hasGeminiKey() ? "gemini" : "heuristic",
  };
}

export async function GET() {
  return NextResponse.json(snapshot());
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body.action || "");
    const repo = getRepo();
    const nowIso = new Date().toISOString();

    if (action === "reset") {
      resetRepo();
      return NextResponse.json(snapshot());
    }

    if (action === "submit") {
      const p = body.payload || {};
      const kind: ReportKind = p.kind === "found" ? "found" : "lost";
      const name = String(p.name || "").trim();
      const details = String(p.details || "").trim();
      const zone = String(p.zone || "").trim();
      const email = String(p.email || "").trim();
      const category = (p.category || "Personal") as CategoryTag;
      const occurredAt = p.occurredAt
        ? new Date(p.occurredAt).toISOString()
        : nowIso;
      const photoDataUrl =
        typeof p.photoDataUrl === "string" && p.photoDataUrl.startsWith("data:image/")
          ? p.photoDataUrl
          : undefined;
      const hiddenProof =
        kind === "found" ? String(p.hiddenProof || "").trim() || undefined : undefined;

      if (!name || !details || !zone || !email) {
        return NextResponse.json(
          { error: "Name, details, zone, and email are required." },
          { status: 400 }
        );
      }

      const keywords = await runIntakeStage({
        name,
        category,
        details,
        zone,
        photoDataUrl,
      });

      const id = `${kind === "lost" ? "L" : "F"}-${Date.now().toString().slice(-4)}`;
      const record: BelongingRecord = {
        id,
        kind,
        name,
        category,
        details,
        zone,
        occurredAt,
        email,
        photoDataUrl,
        hiddenProof,
        keywords,
        state: "active",
      };

      repo.records.set(id, record);
      repo.events.unshift({
        id: `ev-${Date.now()}`,
        stage: "INTAKE",
        text: `Logged ${kind.toUpperCase()} "${name}" (${id}) with tags: ${keywords.join(", ")}.`,
        at: nowIso,
      });

      return NextResponse.json(snapshot(), { status: 201 });
    }

    if (action === "scan") {
      const all = Array.from(repo.records.values());
      const lostList = all.filter((r) => r.kind === "lost" && r.state !== "verified");
      const foundList = all.filter((r) => r.kind === "found" && r.state !== "verified");

      const proposals = await runMatchStage(lostList, foundList);
      const existing = new Set(
        Array.from(repo.matches.values()).map((m) => `${m.lostId}::${m.foundId}`)
      );

      let added = 0;
      for (const prop of proposals) {
        const key = `${prop.lostId}::${prop.foundId}`;
        if (existing.has(key)) continue;

        const matchId = `M-${Date.now().toString().slice(-4)}-${added}`;
        repo.matches.set(matchId, {
          id: matchId,
          ...prop,
          status: "awaiting_claim",
        });
        existing.add(key);
        added++;

        const lost = repo.records.get(prop.lostId);
        const found = repo.records.get(prop.foundId);
        if (lost && lost.state === "active") lost.state = "linked";
        if (found && found.state === "active") found.state = "linked";

        if (lost && found) {
          repo.events.unshift({
            id: `ev-${Date.now()}-${added}`,
            stage: "MATCH",
            text: `Matched "${lost.name}" ↔ "${found.name}" (${prop.confidence}%). Notified ${lost.email}.`,
            at: nowIso,
          });
        }
      }

      if (added === 0) {
        repo.events.unshift({
          id: `ev-${Date.now()}`,
          stage: "MATCH",
          text: "Scan complete: no new match pairs above threshold.",
          at: nowIso,
        });
      }

      return NextResponse.json(snapshot());
    }

    if (action === "claim") {
      const { matchId, answers } = body.payload || {};
      const match = repo.matches.get(String(matchId || ""));
      if (!match) {
        return NextResponse.json({ error: "Match not found." }, { status: 404 });
      }
      const lost = repo.records.get(match.lostId);
      const found = repo.records.get(match.foundId);
      if (!lost || !found) {
        return NextResponse.json({ error: "Records missing." }, { status: 404 });
      }

      const verdict = await runClaimStage({
        lost,
        found,
        questions: match.challengeQuestions,
        answers: Array.isArray(answers) ? answers.map(String) : [],
      });

      match.verdictNote = verdict.note;
      if (verdict.approved) {
        match.status = "approved";
        match.handoffToken = `CLAIM-${Math.floor(1000 + Math.random() * 9000)}`;
        lost.state = "verified";
        found.state = "verified";
        repo.events.unshift({
          id: `ev-${Date.now()}`,
          stage: "VERIFY",
          text: `APPROVED claim for "${found.name}". Handoff token ${match.handoffToken} sent to ${lost.email}.`,
          at: nowIso,
        });
      } else {
        match.status = "declined";
        repo.events.unshift({
          id: `ev-${Date.now()}`,
          stage: "VERIFY",
          text: `Claim declined for "${found.name}": ${verdict.note}`,
          at: nowIso,
        });
      }

      return NextResponse.json(snapshot());
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}
