import { NextRequest, NextResponse } from "next/server";
import { analyzeItemWithAI, isGeminiConfigured } from "@/lib/ai-agent";
import { getStore } from "@/lib/store";
import { ItemCategory, ItemType, ReportItem } from "@/lib/types";

export async function GET() {
  const store = getStore();
  // Redact secretDetail so claimants cannot see private verification answers
  const publicItems = store.items.map(({ secretDetail, ...rest }) => ({
    ...rest,
    hasSecretDetail: Boolean(secretDetail),
  }));

  return NextResponse.json({
    items: publicItems,
    matches: store.matches,
    notifications: store.notifications,
    aiMode: isGeminiConfigured() ? "gemini" : "heuristic",
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const type: ItemType = body.type === "found" ? "found" : "lost";
    const title = String(body.title || "").trim();
    const category = (body.category || "Other") as ItemCategory;
    const description = String(body.description || "").trim();
    const location = String(body.location || "").trim();
    const timestamp = body.timestamp
      ? new Date(body.timestamp).toISOString()
      : new Date().toISOString();
    const contactEmail = String(body.contactEmail || "").trim();
    const secretDetail = String(body.secretDetail || "").trim();
    const imageDataUrl =
      typeof body.imageDataUrl === "string" && body.imageDataUrl.startsWith("data:image/")
        ? body.imageDataUrl
        : undefined;

    if (!title || !description || !location || !contactEmail) {
      return NextResponse.json(
        { error: "Title, description, location, and contact email are required." },
        { status: 400 }
      );
    }

    const { aiTags, usedGemini } = await analyzeItemWithAI({
      title,
      category,
      description,
      location,
      imageDataUrl,
    });

    const newItem: ReportItem = {
      id: `${type}-${Date.now()}`,
      type,
      title,
      category,
      description,
      location,
      timestamp,
      contactEmail,
      imageDataUrl,
      secretDetail: secretDetail || undefined,
      aiTags,
      status: "open",
      createdAt: new Date().toISOString(),
    };

    const store = getStore();
    store.items.unshift(newItem);

    store.notifications.unshift({
      id: `notif-${Date.now()}`,
      recipientEmail: contactEmail,
      subject: `${type === "lost" ? "Lost" : "Found"} Report Logged`,
      message: `Intake Agent (${usedGemini ? "Gemini AI" : "Smart Tagging"}) processed "${title}" with tags: ${aiTags.join(", ")}.`,
      createdAt: new Date().toISOString(),
    });

    const { secretDetail: _hidden, ...publicItem } = newItem;
    return NextResponse.json(
      { item: { ...publicItem, hasSecretDetail: Boolean(_hidden) } },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }
}
