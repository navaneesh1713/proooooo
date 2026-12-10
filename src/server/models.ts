export type ReportKind = "lost" | "found";

export type CategoryTag =
  | "ID / Badge"
  | "Electronics"
  | "Wallet / Bag"
  | "Keys / Access"
  | "Books / Docs"
  | "Personal";

export type CaseState = "active" | "linked" | "verified" | "closed";

export interface BelongingRecord {
  id: string;
  kind: ReportKind;
  name: string;
  category: CategoryTag;
  details: string;
  zone: string;
  occurredAt: string;
  email: string;
  photoDataUrl?: string;
  hiddenProof?: string;
  keywords: string[];
  state: CaseState;
}

export interface AgentMatch {
  id: string;
  lostId: string;
  foundId: string;
  confidence: number;
  summary: string;
  signals: string[];
  challengeQuestions: string[];
  status: "awaiting_claim" | "approved" | "declined";
  verdictNote?: string;
  handoffToken?: string;
}

export interface PipelineEvent {
  id: string;
  stage: "INTAKE" | "MATCH" | "VERIFY" | "NOTIFY";
  text: string;
  at: string;
}
