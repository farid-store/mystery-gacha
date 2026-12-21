import { getMessaging } from "firebase-admin/messaging";
import { adminDb } from "@/lib/firebase/admin";

type Notice = {
  userId: string;
  title: string;
  body: string;
  category: string;
  deepLink?: string;
  createInbox?: boolean;
  notificationId?: string;
  preferenceKey?: "notifyLikes" | "notifyComments" | "notifyFollows" | "notifyMentions";
};

const safePath = (value?: string) =>
  value && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") ? value : "/notifications";

/** Uses existing settings, Inbox storage and the current FCM/Web Push payload convention. */
export async function notifyUser(input: Notice): Promise<string | null> {
  try {
    const db = adminDb();
    const settings = (await db.collection("notificationSettings").doc("global").get()).data();
    if (settings?.categories?.[input.category] === false) return null;
    if (input.preferenceKey) {
      const profile = (await db.collection("communityProfiles").doc(input.userId).get()).data();
      if (profile?.[input.preferenceKey] === false) return null;
    }

    let notificationId = input.notificationId;
    if (input.createInbox !== false) {
      const ref = notificationId ? db.collection("notifications").doc(notificationId) : db.collection("notifications").doc();
      try {
        await ref.create({
          audience: "user", userId: input.userId,
          title: input.title.slice(0, 100), body: input.body.slice(0, 500),
          category: input.category, deepLink: safePath(input.deepLink),
          createdAt: new Date().toISOString(),
        });
      } catch (error) {
        if (notificationId) return notificationId;
        throw error;
      }
      notificationId = ref.id;
    }

    const user = await db.collection("users").doc(input.userId).get();
    const data = user.data() ?? {};
    const tokens = Array.isArray(data.fcmTokens)
      ? [...new Set(data.fcmTokens.filter((token): token is string => typeof token === "string" && !!token.trim()))]
      : [];
    if (data.pushEnabled === true && tokens.length) {
      const messaging = getMessaging();
      const url = safePath(input.deepLink);
      const tag = `notice-${notificationId ?? input.userId}-${Date.now()}`;
      for (let i = 0; i < tokens.length; i += 500) {
        const batch = tokens.slice(i, i + 500);
        await messaging.sendEachForMulticast({
          tokens: batch,
          data: { title: input.title.slice(0, 100), body: input.body.slice(0, 500), url, tag },
          webpush: { headers: { Urgency: "high" }, notification: {
            title: input.title.slice(0, 100), body: input.body.slice(0, 500),
            icon: "/icons/icon-192.png", badge: "/icons/icon-192.png",
            tag, data: { url },
          } },
          apns: { headers: { "apns-priority": "10" }, payload: {
            aps: { alert: { title: input.title.slice(0, 100), body: input.body.slice(0, 500) }, sound: "default" },
          } },
        });
      }
    }
    return notificationId ?? null;
  } catch (error) {
    console.error("[notifyUser] delivery failed", error);
    return null;
  }
}

export async function notifyAdmins(input: Omit<Notice, "userId" | "createInbox" | "notificationId">): Promise<void> {
  try {
    const snap = await adminDb().collection("users").where("isAdmin", "==", true).limit(100).get();
    await Promise.all(snap.docs.map((doc) => notifyUser({ ...input, userId: doc.id })));
  } catch (error) {
    console.error("[notifyAdmins] delivery failed", error);
  }
}

export async function notifyAllUsers(input: Omit<Notice, "userId" | "createInbox">): Promise<boolean> {
  try {
    const db = adminDb();
    const settings = (await db.collection("notificationSettings").doc("global").get()).data();
    if (settings?.categories?.[input.category] === false) return false;
    const url = safePath(input.deepLink);
    const ref = input.notificationId
      ? db.collection("notifications").doc(input.notificationId)
      : db.collection("notifications").doc();
    try {
      await ref.create({
        audience: "all", userId: null, title: input.title.slice(0, 100),
        body: input.body.slice(0, 500), category: input.category, deepLink: url,
        createdAt: new Date().toISOString(),
      });
    } catch (error) {
      const rawCode = (error as { code?: unknown })?.code;
      const code = typeof rawCode === "string" ? rawCode.toLowerCase() : rawCode;
      const alreadyExists =
        code === 6 || code === 409 || code === "6" || code === "409" ||
        code === "already-exists" || code === "already_exists";
      if (!input.notificationId || !alreadyExists) throw error;
    }
    const messaging = getMessaging();
    let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
    while (true) {
      let query = db.collection("users").where("pushEnabled", "==", true).orderBy("__name__").limit(500);
      if (cursor) query = query.startAfter(cursor);
      const users = await query.get();
      if (users.empty) break;
      cursor = users.docs[users.docs.length - 1];
      const tokens = [...new Set(users.docs.flatMap((doc) => Array.isArray(doc.data().fcmTokens)
        ? doc.data().fcmTokens.filter((token: unknown): token is string => typeof token === "string" && !!token.trim())
        : []))];
      for (let i = 0; i < tokens.length; i += 500) {
        const batch = tokens.slice(i, i + 500);
        await messaging.sendEachForMulticast({
          tokens: batch,
          data: { title: input.title.slice(0, 100), body: input.body.slice(0, 500), url, tag: `notice-${ref.id}` },
          webpush: { headers: { Urgency: "high" }, notification: {
            title: input.title.slice(0, 100), body: input.body.slice(0, 500),
            icon: "/icons/icon-192.png", badge: "/icons/icon-192.png",
            tag: `notice-${ref.id}`, data: { url },
          } },
          apns: { headers: { "apns-priority": "10" }, payload: {
            aps: { alert: { title: input.title.slice(0, 100), body: input.body.slice(0, 500) }, sound: "default",
          } } },
        });
      }
      if (users.size < 500) break;
    }
    return true;
  } catch (error) {
    console.error("[notifyAllUsers] delivery failed", error);
    return false;
  }
}
