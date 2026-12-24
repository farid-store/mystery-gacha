import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { mt5SourceDb } from "@/lib/firebase/mt5-source-admin";
import { verifyMt5ApiAccess } from "@/lib/server/mt5-source-access";

export const dynamic = "force-dynamic";

const ACCOUNT_ID = /^[A-Za-z0-9._-]{1,128}$/;
const EVENT_ID = /^[A-Za-z0-9_-]{1,150}$/;
const IMPACTS = new Set(["high", "medium", "low"]);

async function authorize(accountId: string) {
  const access = await verifyMt5ApiAccess("news");
  if (!access.ok) return { response: NextResponse.json({ error: access.error }, { status: access.status }) };
  if (!ACCOUNT_ID.test(accountId)) return { response: NextResponse.json({ error: "invalid_account_id" }, { status: 400 }) };
  return { response: null };
}

export async function POST(
  request: Request,
  context: { params: Promise<{ accountId: string }> }
) {
  const { accountId } = await context.params;
  const auth = await authorize(accountId);
  if (auth.response) return auth.response;

  try {
    const body = await request.json() as { title?: unknown; time?: unknown; impact?: unknown; currency?: unknown };
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 180) : "";
    const time = Number(body.time);
    const impact = String(body.impact || "low");
    const currency = String(body.currency || "").trim().toUpperCase();
    if (title.length < 2) return NextResponse.json({ error: "invalid_title" }, { status: 400 });
    if (!Number.isFinite(time) || time <= 0) return NextResponse.json({ error: "invalid_event_time" }, { status: 400 });
    if (!IMPACTS.has(impact)) return NextResponse.json({ error: "invalid_impact" }, { status: 400 });
    if (currency && !/^[A-Z0-9._-]{2,8}$/.test(currency)) return NextResponse.json({ error: "invalid_currency" }, { status: 400 });

    const ref = await mt5SourceDb().collection("accounts").doc(accountId).collection("newsEvents").add({
      title,
      time,
      impact,
      currency,
      createdAt: FieldValue.serverTimestamp(),
    });
    return NextResponse.json({ saved: true, id: ref.id }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[News API] Failed to create event:", error);
    return NextResponse.json({ error: "news_event_save_unavailable" }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ accountId: string }> }
) {
  const { accountId } = await context.params;
  const auth = await authorize(accountId);
  if (auth.response) return auth.response;

  const eventId = new URL(request.url).searchParams.get("id") || "";
  if (!EVENT_ID.test(eventId)) return NextResponse.json({ error: "invalid_event_id" }, { status: 400 });

  try {
    await mt5SourceDb().collection("accounts").doc(accountId).collection("newsEvents").doc(eventId).delete();
    return NextResponse.json({ deleted: true, id: eventId }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[News API] Failed to delete event:", error);
    return NextResponse.json({ error: "news_event_delete_unavailable" }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
