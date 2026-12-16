import { FieldValue } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin, handleError } from "@/lib/auth/server";
import { readJson, oneOf, NOTIF_CATEGORIES, bad } from "@/lib/validate";

export const dynamic = "force-dynamic";

const CATEGORY_LABELS: Record<(typeof NOTIF_CATEGORIES)[number], string> = {
  announcements: "Pengumuman",
  events_giveaways: "Event & Giveaway",
  new_challenges: "Challenge Baru",
  reward_updates: "Hadiah",
  account_security: "Akun / Keamanan",
};

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const body = await readJson(req);
    const category = oneOf(body.category, NOTIF_CATEGORIES, "Kategori");
    const label = CATEGORY_LABELS[category];
    const title = `[SYSTEM TEST] ${label}`;
    const messageBody = `Ini hanya test sistem, bukan notifikasi resmi. Push test untuk kategori ${label}.`;
    const db = adminDb();

    // Kumpulkan token unik dari semua user yang mengaktifkan browser push.
    const tokenOwners = new Map<string, Set<string>>();
    let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
    while (true) {
      let query = db.collection("users")
        .where("pushEnabled", "==", true)
        .orderBy("__name__")
        .limit(500);
      if (cursor) query = query.startAfter(cursor);
      const users = await query.get();
      if (users.empty) break;
      cursor = users.docs[users.docs.length - 1];

      for (const doc of users.docs) {
        const tokens: unknown = doc.data().fcmTokens;
        if (!Array.isArray(tokens)) continue;
        for (const rawToken of tokens) {
          if (typeof rawToken !== "string" || !rawToken.trim()) continue;
          const token = rawToken.trim();
          const owners = tokenOwners.get(token) ?? new Set<string>();
          owners.add(doc.id);
          tokenOwners.set(token, owners);
        }
      }
      if (users.size < 500) break;
    }

    const tokens = Array.from(tokenOwners.keys());
    if (tokens.length === 0) {
      return Response.json({
        ok: true,
        category,
        eligibleTokens: 0,
        sentCount: 0,
        failedCount: 0,
        cleanedTokens: 0,
        message: "Tidak ada token FCM aktif dari user yang mengaktifkan push.",
      });
    }

    let sentCount = 0;
    let failedCount = 0;
    const staleByUid = new Map<string, Set<string>>();
    const messaging = getMessaging();
    const tag = `system-test-${category}-${Date.now()}`;

    for (let i = 0; i < tokens.length; i += 500) {
      const batch = tokens.slice(i, i + 500);
      const result = await messaging.sendEachForMulticast({
        tokens: batch,
        data: {
          title,
          body: messageBody,
          url: "/notifications",
          tag,
          category,
          systemTest: "true",
        },
        webpush: { headers: { Urgency: "high" } },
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

      sentCount += result.successCount;
      failedCount += result.failureCount;
      result.responses.forEach((response, index) => {
        const code = response.error?.code ?? "";
        if (response.success || ![
          "messaging/registration-token-not-registered",
          "messaging/invalid-registration-token",
        ].includes(code)) return;

        const deadToken = batch[index];
        for (const uid of tokenOwners.get(deadToken) ?? []) {
          const dead = staleByUid.get(uid) ?? new Set<string>();
          dead.add(deadToken);
          staleByUid.set(uid, dead);
        }
      });
    }

    if (staleByUid.size > 0) {
      await Promise.all(Array.from(staleByUid.entries()).map(([uid, deadTokens]) =>
        db.collection("users").doc(uid).set({
          fcmTokens: FieldValue.arrayRemove(...Array.from(deadTokens)),
        }, { merge: true })
      ));
    }

    await db.collection("adminLogs").add({
      actorUid: admin.uid,
      action: "notification.system_test",
      targetType: "notification_category",
      targetId: category,
      details: { eligibleTokens: tokens.length, sentCount, failedCount },
      createdAt: new Date().toISOString(),
    });

    return Response.json({
      ok: true,
      category,
      eligibleTokens: tokens.length,
      sentCount,
      failedCount,
      cleanedTokens: Array.from(staleByUid.values()).reduce((sum, set) => sum + set.size, 0),
      note: "Test push only. No inbox notification was created.",
    });
  } catch (e) {
    return handleError(e);
  }
}
