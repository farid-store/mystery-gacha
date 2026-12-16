import { NextResponse } from "next/server";
import { getMessaging } from "firebase-admin/messaging";
import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { readJson, str, bad } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    await requireAdmin(req);
    const db = adminDb();
    const body = await readJson(req);

    const title = str(body.title, 120, "Judul Notifikasi").trim();
    const message = str(body.body, 280, "Isi Notifikasi").trim();
    const url = str(body.url || "/", 200, "Target URL").trim() || "/";

    if (!title || !message) {
      bad("Judul dan isi notifikasi wajib diisi.");
    }

    const vipSnap = await db
      .collection("users")
      .where("level", "==", "vip")
      .where("pushEnabled", "==", true)
      .limit(200)
      .get();

    const tokens = new Set<string>();
    vipSnap.forEach((doc) => {
      const d = doc.data() as { fcmTokens?: unknown };
      if (Array.isArray(d.fcmTokens)) {
        d.fcmTokens.forEach((t) => {
          if (typeof t === "string" && t.trim()) tokens.add(t.trim());
        });
      }
    });

    const tokenList = Array.from(tokens);
    if (tokenList.length === 0) {
      return NextResponse.json({
        ok: true,
        sentCount: 0,
        message: "Tidak ada token VIP aktif.",
      });
    }

    const res = await getMessaging().sendEachForMulticast({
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

    return NextResponse.json({
      ok: true,
      sentCount: res.successCount,
      failureCount: res.failureCount,
    });
  } catch (e) {
    return handleError(e);
  }
}
