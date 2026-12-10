export type ItemType = "lost" | "found";

export type ItemCategory =
  | "ID Card"
  | "Electronics"
  | "Wallet"
  | "Book"
  | "Accessory"
  | "Other";

export type ItemStatus = "open" | "matched" | "verifying" | "recovered";

export interface ReportItem {
  id: string;
  type: ItemType;
  title: string;
  category: ItemCategory;
  description: string;
  location: string;
  timestamp: string;
  contactEmail: string;
  imageDataUrl?: string;
  secretDetail?: string;
  aiTags: string[];
  status: ItemStatus;
  createdAt: string;
}

export type VerificationStatus =
  | "pending"
  | "questions_sent"
  | "verified"
  | "rejected";

export interface MatchCandidate {
  id: string;
  lostItemId: string;
  foundItemId: string;
  score: number;
  reasoning: string;
  matchedSignals: string[];
  verificationQuestions: string[];
  verificationStatus: VerificationStatus;
  verificationExplanation?: string;
  recoveryCode?: string;
  createdAt: string;
}

export interface NotificationLog {
  id: string;
  recipientEmail: string;
  subject: string;
  message: string;
  matchId?: string;
  createdAt: string;
}
