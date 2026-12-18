import { createHash } from "node:crypto";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { readJson, str } from "@/lib/validate";

export const dynamic = "force-dynamic";

function conversationId(a: string, b: string) {
  return createHash("sha256").update([a, b].sort().join(":")).digest("hex");
}

async function canReceive(db: ReturnType<typeof adminDb>, senderUid: string, recipientUid: string, policy: string) {
  if (policy === "none") return false;
  if (policy === "everyone") return true;
  const followId = policy === "followers" ? senderUid + "_" + recipientUid : recipientUid + "_" + senderUid;
  const follow = await db.collection("communityFollows").doc(followId).get();
  return follow.data()?.status === "active";
}

export async function GET(req: Request) {
  try {
    const user = await requireUser(req), db = adminDb();
    const targetUid = new URL(req.url).searchParams.get("uid");
    if (targetUid) {
      if (targetUid === user.uid) return new Response("Tidak dapat mengirim pesan ke akun sendiri.", { status: 400 });
      const targetSnap = await db.collection("communityProfiles").doc(targetUid).get();
      if (!targetSnap.exists) return new Response("Profil penerima tidak ditemukan.", { status: 404 });
      const target = targetSnap.data() ?? {};
      const canMessage = await canReceive(db, user.uid, targetUid, String(target.dmPolicy ?? "everyone"));
      return Response.json({ target: { uid: targetUid, nickname: target.nickname ?? "Member", username: target.username ?? "" }, canMessage });
    }
    const snap = await db.collection("communityConversations")
      .where("participants", "array-contains", user.uid).limit(100).get();
    const rows = await Promise.all(snap.docs.map(async doc => {
      const data = doc.data();
      if (data.status === "rejected") return null;
      const otherUid = (data.participants as string[]).find(uid => uid !== user.uid);
      if (!otherUid) return null;
      const profile = (await db.collection("communityProfiles").doc(otherUid).get()).data() ?? {};
      return {
        id: doc.id, status: data.status ?? "pending",
        requestDirection: data.requestRecipientUid === user.uid ? "received" : "sent",
        other: { uid: otherUid, nickname: profile.nickname ?? "Member", username: profile.username ?? "", avatarUrl: profile.avatarUrl ?? "" },
        lastMessage: data.lastMessage ?? "", lastMessageAt: data.lastMessageAt ?? data.createdAt ?? "",
        unreadCount: Number(data.unreadByUid?.[user.uid] ?? 0),
      };
    }));
    const conversations = rows.filter((x): x is NonNullable<typeof x> => !!x)
      .sort((a,b) => String(b.lastMessageAt).localeCompare(String(a.lastMessageAt)));
    return Response.json({
      conversations: conversations.filter(x => x.status === "accepted"),
      requests: conversations.filter(x => x.status === "pending"),
      unreadCount: conversations.reduce((n,x) => n + x.unreadCount, 0),
    });
  } catch (e) { return handleError(e); }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser(req), body = await readJson(req), db = adminDb();
    const recipientUid = str(body.recipientUid, 128, "Penerima");
    const message = str(body.body, 2000, "Pesan");
    if (recipientUid === user.uid) return new Response("Tidak dapat mengirim pesan ke akun sendiri.", { status: 400 });
    const recipientSnap = await db.collection("communityProfiles").doc(recipientUid).get();
    if (!recipientSnap.exists) return new Response("Profil penerima tidak ditemukan.", { status: 404 });
    const recipient = recipientSnap.data() ?? {};
    if (!(await canReceive(db, user.uid, recipientUid, String(recipient.dmPolicy ?? "everyone")))) {
      return new Response("Member ini membatasi siapa yang dapat mengirim pesan.", { status: 403 });
    }

    const id = conversationId(user.uid, recipientUid);
    const ref = db.collection("communityConversations").doc(id);
    const [existing, forward, reverse] = await Promise.all([
      ref.get(),
      db.collection("communityFollows").doc(user.uid + "_" + recipientUid).get(),
      db.collection("communityFollows").doc(recipientUid + "_" + user.uid).get(),
    ]);
    const now = new Date().toISOString();
    const mutual = forward.data()?.status === "active" && reverse.data()?.status === "active";
    let status: "accepted" | "pending" = mutual ? "accepted" : "pending";
    if (existing.exists) {
      const current = existing.data()!;
      if (current.status === "rejected") return new Response("Permintaan pesan sebelumnya ditolak.", { status: 403 });
      if (current.status === "pending") {
        if (current.requestRecipientUid === user.uid) return new Response("Terima permintaan pesan ini sebelum membalas.", { status: 409 });
        status = "pending";
      } else status = "accepted";
    }

    const messageRef = ref.collection("messages").doc();
    await db.runTransaction(async tx => {
      const latest = await tx.get(ref);
      if (latest.exists && latest.data()?.status === "rejected") throw new Response("Permintaan pesan ditolak.", { status: 403 });
      if (latest.exists && latest.data()?.status === "pending" && latest.data()?.requestRecipientUid === user.uid) {
        throw new Response("Terima permintaan pesan ini sebelum membalas.", { status: 409 });
      }
      const current = latest.data() ?? {};
      const finalStatus = latest.exists ? (current.status === "accepted" ? "accepted" : "pending") : status;
      const unread = { ...(current.unreadByUid ?? {}), [recipientUid]: Number(current.unreadByUid?.[recipientUid] ?? 0) + 1 };
      tx.set(ref, {
        participants: [user.uid, recipientUid].sort(), status: finalStatus,
        requestSenderUid: current.requestSenderUid ?? user.uid,
        requestRecipientUid: current.requestRecipientUid ?? (finalStatus === "pending" ? recipientUid : null),
        lastMessage: message, lastMessageAt: now, lastSenderUid: user.uid,
        unreadByUid: unread, updatedAt: now, createdAt: current.createdAt ?? now,
      }, { merge: true });
      tx.create(messageRef, { senderUid: user.uid, body: message, createdAt: now });
    });
    return Response.json({ ok: true, conversationId: id, status });
  } catch (e) { return handleError(e); }
}
