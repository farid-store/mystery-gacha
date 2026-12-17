import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, isSuperAdmin, handleError } from "@/lib/auth/server";
import { readJson, str, bad } from "@/lib/validate";

export const dynamic = "force-dynamic";

function sanitizeInternalPath(rawUrl: unknown): string {
  const s = typeof rawUrl === "string" ? rawUrl.trim() : "";
  if (!s.startsWith("/") || s.startsWith("//")) return "/";
  return s;
}

export async function POST(req: Request) {
  try {
    const decoded = await requireUser(req);
    const db = adminDb();

    const adminSnap = await db.collection("users").doc(decoded.uid).get();
    const adminData = (adminSnap.data() ?? {}) as { isAdmin?: boolean };
    if (!isSuperAdmin(decoded) && adminData.isAdmin !== true) {
      return NextResponse.json(
        { error: "Akses khusus admin." },
        { status: 403 }
      );
    }

    const body = await readJson(req);
    const title = str(body.title, 120, "Judul Push").trim();
    const messageBody = str(body.body, 300, "Isi Push").trim();
    const targetUrl = sanitizeInternalPath(body.url);
    if (!title) bad("Judul push wajib diisi.");
    if (!messageBody) bad("Isi push wajib diisi.");

    const vipSnap = await db
      .collection("users")
      .where("level", "==", "vip")
      .where("pushEnabled", "==", true)
      .limit(200)
      .get();

    const tokenToUids = new Map<string, Set<string>>();
    vipSnap.forEach((doc) => {
      const d = doc.data() as { fcmTokens?: unknown };
      if (!Array.isArray(d.fcmTokens)) return;
      for (const rawTok of d.fcmTokens) {
        if (typeof rawTok !== "string") continue;
        const t = rawTok.trim();
        if (!t) continue;
        const set = tokenToUids.get(t) ?? new Set<string>();
        set.add(doc.id);
        tokenToUids.set(t, set);
      }
    });

    const tokens = Array.from(tokenToUids.keys());
    if (tokens.length === 0) {
      return NextResponse.json({
        ok: true,
        sentCount: 0,
        failedCount: 0,
        cleanedTokens: 0,
        message: "Tidak ada token FCM VIP aktif.",
      });
    }

    const messaging = getMessaging();
    const tag = `admin-push-${Date.now()}`;
    const res = await messaging.sendEachForMulticast({
      tokens,
      data: {
        title,
        body: messageBody,
        url: targetUrl,
        tag,
      },
      webpush: {
        headers: { Urgency: "high" },
        notification: {
          title,
          body: messageBody,
          icon: "/icons/icon-192.png",
          badge: "/icons/icon-192.png",
          tag,
          data: { url: targetUrl },
        },
      },
      apns: {
        headers: { "apns-priority": "10" },
        payload: {
          aps: {
            alert: { title, body: messageBody },
            sound: "default",
          },
        },
      },
    });

    const staleByUid = new Map<string, string[]>();
    let cleanedTokens = 0;

    res.responses.forEach((item, idx) => {
      if (item.success) return;
      const code = item.error?.code || "";
      if (
        code === "messaging/registration-token-not-registered" ||
        code === "messaging/invalid-registration-token"
      ) {
        const dead = tokens[idx];
        cleanedTokens += 1;
        tokenToUids.get(dead)?.forEach((uid) => {
          const arr = staleByUid.get(uid) ?? [];
          arr.push(dead);
          staleByUid.set(uid, arr);
        });
      }
    });

    if (staleByUid.size > 0) {
      await Promise.all(
        Array.from(staleByUid.entries()).map(([uid, deadTokens]) =>
          db
            .collection("users")
            .doc(uid)
            .set({ fcmTokens: FieldValue.arrayRemove(...deadTokens) }, { merge: true })
        )
      );
    }

    return NextResponse.json({
      ok: true,
      sentCount: res.successCount,
      failedCount: res.failureCount,
      cleanedTokens,
    });
  } catch (e) {
    return handleError(e);
  }
}
