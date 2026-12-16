import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { readJson, str, bad } from "@/lib/validate";

export const dynamic = "force-dynamic";

function sanitizeInternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return "/";
  }
  return trimmed;
}

export async function POST(req: Request) {
  try {
    await requireAdmin(req);
    const db = adminDb();
    const body = await readJson(req);

    const title = str(body.title, 120, "Judul Notifikasi").trim();
    const message = str(body.body, 280, "Isi Notifikasi").trim();
    const rawUrl = str(body.url || "/", 200, "Target URL");
    const url = sanitizeInternalUrl(rawUrl);

    if (!title || !message) {
      bad("Judul dan isi notifikasi wajib diisi.");
    }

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
      for (const rawToken of d.fcmTokens) {
        if (typeof rawToken !== "string") continue;
        const t = rawToken.trim();
        if (!t) continue;
        const set = tokenToUids.get(t) ?? new Set<string>();
        set.add(doc.id);
        tokenToUids.set(t, set);
      }
    });

    const tokenList = Array.from(tokenToUids.keys());
    if (tokenList.length === 0) {
      return NextResponse.json({
        ok: true,
        sentCount: 0,
        failureCount: 0,
        message: "Tidak ada token VIP aktif.",
      });
    }

    const messaging = getMessaging();
    const res = await messaging.sendEachForMulticast({
      tokens: tokenList,
      notification: {
        title,
        body: message,
      },
      data: {
        url,
      },
      webpush: {
        notification: {
          icon: "/icons/icon-192.svg",
          badge: "/icons/icon-192.svg",
        },
        fcmOptions: {
          link: url,
        },
      },
    });

    const staleByUid = new Map<string, string[]>();
    res.responses.forEach((item, idx) => {
      if (item.success) return;
      const code = item.error?.code || "";
      if (
        code === "messaging/registration-token-not-registered" ||
        code === "messaging/invalid-registration-token"
      ) {
        const deadToken = tokenList[idx];
        const uids = tokenToUids.get(deadToken);
        if (!uids) return;
        uids.forEach((uid) => {
          const arr = staleByUid.get(uid) ?? [];
          arr.push(deadToken);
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
            .set(
              { fcmTokens: FieldValue.arrayRemove(...deadTokens) },
              { merge: true }
            )
        )
      );
    }

    return NextResponse.json({
      ok: true,
      sentCount: res.successCount,
      failureCount: res.failureCount,
      cleanedTokens: staleByUid.size,
    });
  } catch (e) {
    return handleError(e);
  }
}
