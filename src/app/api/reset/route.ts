import { NextResponse } from "next/server";
import { resetStore } from "@/lib/store";

export async function POST() {
  const store = resetStore();
  return NextResponse.json({ ok: true, itemsCount: store.items.length });
}
