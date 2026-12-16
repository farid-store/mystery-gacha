import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { readJson, str, bad } from "@/lib/validate";

export const dynamic = "force-dynamic";

const MAX_TOKENS_PER_USER = 3;


export async function POST(req: Request) {
  try {
    const decoded = await requireUser(req);
    const db = adminDb();
    const body = await readJson(req);
    const token = str(body.token, 512, "FCM Token").trim();
    if (!token) bad("FCM Token wajib diisi.");

    const userRef = db.collection("users").doc(decoded.uid);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(userRef);
      const existing = Array.isArray(snap.data()?.fcmTokens)
        ? (snap.data()?.fcmTokens as unknown[]).filter(
            (t): t is string => typeof t === "string" && t.trim().length > 0
          )
        : [];

      const deduped = [...existing.filter((t) => t !== token), token].slice(
        -MAX_TOKENS_PER_USER
      );

      tx.set(
        userRef,
        {
          pushEnabled: true,
          fcmTokens: deduped,
          pushUpdatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    });

    return NextResponse.json({ ok: true, pushEnabled: true });
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(req: Request) {
  try {
    const decoded = await requireUser(req);
    const db = adminDb();

    let token = "";
    try {
      const body = await readJson(req);
      if (body && body.token !== undefined && body.token !== null) {
        token = str(body.token, 512, "FCM Token").trim();
      }
    } catch {
      token = "";
    }

    await db
      .collection("users")
      .doc(decoded.uid)
      .set(
        {
          ...(token ? { fcmTokens: FieldValue.arrayRemove(token) } : {}),
          pushEnabled: false,
          pushUpdatedAt: new Date().toISOString(),
        },
        { merge: true }
      );

    return NextResponse.json({ ok: true, pushEnabled: false });
  } catch (e) {
    return handleError(e);
  }
}
