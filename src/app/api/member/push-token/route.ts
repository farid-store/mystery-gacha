import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { readJson, str, bad } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {\n  try {\n    const user = await requireUser(req);\n    const snap = await adminDb().collection("users").doc(user.uid).get();\n    const data = snap.data() ?? {};\n    const tokens = Array.isArray(data.fcmTokens) ? data.fcmTokens.filter((v): v is string => typeof v === "string" && !!v.trim()) : [];\n    return NextResponse.json({ pushEnabled: data.pushEnabled === true && tokens.length > 0, tokenCount: tokens.length, updatedAt: data.pushUpdatedAt ?? null });\n  } catch (e) { return handleError(e); }\n}\n\nexport async function POST(req: Request) {
  try {
    const decoded = await requireUser(req);
    const db = adminDb();
    const body = await readJson(req);
    const token = str(body.token, 512, "FCM Token").trim();
    if (!token) bad("FCM Token wajib diisi.");

    if (body.checkOnly === true) {
      const snap = await db.collection("users").doc(decoded.uid).get();
      const tokens = Array.isArray(snap.data()?.fcmTokens)
        ? (snap.data()?.fcmTokens as unknown[]).filter(
            (value): value is string => typeof value === "string"
          )
        : [];
      return NextResponse.json({ registered: tokens.includes(token) });
    }

    await db.collection("users").doc(decoded.uid).set(
      {
        pushEnabled: true,
        // arrayUnion keeps tokens from other registered devices intact.
        fcmTokens: FieldValue.arrayUnion(token),
        pushUpdatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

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

    const userRef = db.collection("users").doc(decoded.uid);
    const pushEnabled = await db.runTransaction(async (tx) => {
      const userSnap = await tx.get(userRef);
      const userData = userSnap.data() ?? {};
      const currentTokens = Array.isArray(userData.fcmTokens)
        ? userData.fcmTokens.filter(
            (value): value is string => typeof value === "string" && value.trim().length > 0
          )
        : [];

      // Disabling one device must not disable push on the user's other devices.
      if (!token) {
        tx.set(
          userRef,
          { pushEnabled: false, pushUpdatedAt: new Date().toISOString() },
          { merge: true }
        );
        return false;
      }

      const remainingTokens = currentTokens.filter((value) => value !== token);
      const nextPushEnabled = remainingTokens.length > 0;
      tx.set(
        userRef,
        {
          fcmTokens: remainingTokens,
          pushEnabled: nextPushEnabled,
          pushUpdatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      return nextPushEnabled;
    });

    return NextResponse.json({ ok: true, pushEnabled });
  } catch (e) {
    return handleError(e);
  }
}
