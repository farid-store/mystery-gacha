import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { requireUser, handleError } from "@/lib/auth/server";
import { adminDb } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";
const COLLECTION = "backtestLabSessions";
const SESSION_ID = "default";
const MAX_BYTES = 850_000;

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const ref = adminDb().collection("users").doc(user.uid).collection(COLLECTION);
    const snapshot = await ref.orderBy("updatedAt", "desc").limit(30).get();
    const sessions = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    return NextResponse.json({ sessions }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return handleError(error); }
}

export async function PUT(req: Request) {
  try {
    const user = await requireUser(req);
    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BYTES) {
      return NextResponse.json({ error: "session_too_large", maxBytes: MAX_BYTES }, { status: 413 });
    }
    let body: Record<string, unknown>;
    try { body = JSON.parse(raw) as Record<string, unknown>; }
    catch { return NextResponse.json({ error: "invalid_json" }, { status: 400 }); }
    const data = body.data;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return NextResponse.json({ error: "invalid_session_data" }, { status: 400 });
    }
    const payload = data as Record<string, unknown>;
    if (!Array.isArray(payload.bars) || payload.bars.length > 12000 ||
        !Array.isArray(payload.trades) || payload.trades.length > 5000) {
      return NextResponse.json({ error: "invalid_session_shape" }, { status: 400 });
    }
    const symbol = typeof payload.symbol === "string" ? payload.symbol.slice(0, 24) : "UNKNOWN";
    const timeframe = typeof payload.tf === "string" ? payload.tf.slice(0, 8) : "—";
    const ref = adminDb().collection("users").doc(user.uid).collection(COLLECTION).doc(SESSION_ID);
    await ref.set({
      ...payload,
      ownerUid: user.uid,
      symbol,
      timeframe,
      updatedAt: FieldValue.serverTimestamp(),
      schemaVersion: 1,
    }, { merge: true });
    return NextResponse.json({ ok: true, sessionId: SESSION_ID, savedAt: Date.now() }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) { return handleError(error); }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireUser(req);
    const ref = adminDb().collection("users").doc(user.uid).collection(COLLECTION).doc(SESSION_ID);
    await ref.delete();
    return NextResponse.json({ ok: true });
  } catch (error) { return handleError(error); }
}
