import { NextResponse } from "next/server";
import { getMessaging } from "firebase-admin/messaging";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, isSuperAdmin, handleError } from "@/lib/auth/server";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";
import { readJson, str } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const decoded = await requireUser(req);
    const db = adminDb();

    const snap = await db.collection("users").doc(decoded.uid).get();
    const uData = (snap.data() ?? {}) as {
      level?: LevelKey;
      isAdmin?: boolean;
      fcmTokens?: unknown;
    };

    const superAdmin = isSuperAdmin(decoded) || uData.isAdmin === true;
    const effectiveLevel: LevelKey = superAdmin ? "vip" : (uData.level ?? "member");

    if (LEVEL_RANK[effectiveLevel] < LEVEL_RANK.vip) {
      return NextResponse.json(
        { error: "Tes notifikasi khusus member level VIP." },
        { status: 403 }
      );
    }

    let currentToken = "";
    try {
      const body = await readJson(req);
      if (body?.token) {
        currentToken = str(body.token, 512, "FCM Token").trim();
      }
    } catch {
      currentToken = "";
    }

    const storedTokens = Array.isArray(uData.fcmTokens)
      ? (uData.fcmTokens as unknown[]).filter(
          (t): t is string => typeof t === "string" && t.trim().length > 0
        )
      : [];

    // Test all registered devices, including the device that initiated the test.
    // A Set avoids sending duplicate multicast targets.
    const targets = Array.from(
      new Set([...(currentToken ? [currentToken] : []), ...storedTokens])
    );

    if (targets.length === 0) {
      return NextResponse.json(
        { error: "Belum ada token FCM terdaftar. Klik Aktifkan Push Notif VIP dulu." },
        { status: 400 }
      );
    }

    const title = "Tes Notif VIP · Golden Break Capital";
    const bodyText =
      "Perangkat ini berhasil terhubung! Sinyal masuk, BE, SL/TP & limit order akan muncul otomatis.";
    const tag = `vip-test-${Date.now()}`;

    const messaging = getMessaging();
    const res = await messaging.sendEachForMulticast({
      tokens: targets,
      data: {
        title,
        body: bodyText,
        url: "/",
        tag,
      },
      webpush: {
        headers: { Urgency: "high" },
        notification: {
          title,
          body: bodyText,
          icon: "/icons/icon-192.png",
          badge: "/icons/icon-192.png",
          tag,
          data: { url: "/" },
        },
      },
      apns: {
        headers: { "apns-priority": "10" },
        payload: {
          aps: {
            alert: { title, body: bodyText },
            sound: "default",
          },
        },
      },
    });

    if (res.successCount === 0) {
      const firstErr = res.responses[0]?.error?.message || "Gagal mengirim tes notifikasi.";
      return NextResponse.json({ error: firstErr }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      sentCount: res.successCount,
      message: `Tes notifikasi terkirim ke ${res.successCount} perangkat!`,
    });
  } catch (e) {
    return handleError(e);
  }
}
