import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";
import { readJson, str, bad } from "@/lib/validate";
import { notifyAdmins } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";

const TV_SCRIPT_URL =
  "https://www.tradingview.com/script/wBNwPPdk-Golden-Zone-Confluence-SMC-OTE-FVG/";

function checkIsAdmin(
  authUser: Record<string, unknown>,
  uData: Record<string, unknown>
): boolean {
  if (
    uData.isAdmin === true ||
    uData.role === "admin" ||
    authUser.isAdmin === true ||
    authUser.admin === true
  ) {
    return true;
  }

  const email = String(authUser.email ?? uData.email ?? "").trim().toLowerCase();
  if (!email) return false;

  const adminEmails = (process.env.ADMIN_EMAILS || process.env.NEXT_PUBLIC_ADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  return adminEmails.includes(email);
}

async function resolveUserAccess(
  db: FirebaseFirestore.Firestore,
  authUser: { uid: string; email?: string | null } & Record<string, unknown>
) {
  const userSnap = await db.collection("users").doc(authUser.uid).get();
  const uData = (userSnap.data() ?? {}) as Record<string, unknown>;
  const isAdmin = checkIsAdmin(authUser, uData);
  const rawLevel = String(uData.level ?? "member") as LevelKey;
  const effectiveLevel: LevelKey = isAdmin ? "vip" : rawLevel;
  const hasVipAccess = LEVEL_RANK[effectiveLevel] >= LEVEL_RANK.vip;

  return { uData, isAdmin, effectiveLevel, hasVipAccess };
}

export async function GET(req: Request) {
  try {
    const authUser = (await requireUser(req)) as {
      uid: string;
      email?: string | null;
    } & Record<string, unknown>;
    const db = adminDb();

    const [{ hasVipAccess }, reqSnap] = await Promise.all([
      resolveUserAccess(db, authUser),
      db.collection("vipIndicatorRequests").doc(authUser.uid).get(),
    ]);

    if (!hasVipAccess) {
      return NextResponse.json(
        { error: "Akses khusus member level VIP." },
        { status: 403 }
      );
    }

    if (!reqSnap.exists) {
      return NextResponse.json({
        status: "none",
        tvUsername: "",
        reviewReason: "",
        scriptUrl: null,
      });
    }

    const rData = reqSnap.data() as {
      status?: "pending" | "approved" | "rejected";
      tvUsername?: string;
      reviewReason?: string;
      requestId?: string;
    };
    const status = rData.status ?? "pending";

    return NextResponse.json({
      status,
      tvUsername: rData.tvUsername ?? "",
      reviewReason: rData.reviewReason ?? "",
      requestId: rData.requestId ?? null,
      featureType: "vip_indicator",
      scriptUrl: status === "approved" ? TV_SCRIPT_URL : null,
    });
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: Request) {
  try {
    const authUser = (await requireUser(req)) as {
      uid: string;
      email?: string | null;
    } & Record<string, unknown>;
    const db = adminDb();
    const b = await readJson(req);

    const rawUsername = str(b.tvUsername, 60, "Username TradingView").trim();
    const tvUsername = rawUsername.replace(/^@+/, "");

    if (!tvUsername) {
      bad("Username TradingView wajib diisi.");
    }
    if (tvUsername.length < 2 || !/^[a-zA-Z0-9_.-]+$/.test(tvUsername)) {
      bad(
        "Username TradingView hanya boleh berisi huruf, angka, titik (.), strip (-), atau underscore (_) tanpa spasi."
      );
    }

    const { uData, hasVipAccess } = await resolveUserAccess(db, authUser);

    if (!hasVipAccess) {
      return NextResponse.json(
        { error: "Akses khusus member level VIP." },
        { status: 403 }
      );
    }

    const now = new Date().toISOString();
    const requestId = randomUUID();
    const docRef = db.collection("vipIndicatorRequests").doc(authUser.uid);
    const existing = await docRef.get();

    await docRef.set(
      {
        source: "vip_indicator",
        type: "vip_indicator",
        featureType: "vip_indicator",
        requestId,
        scriptSlug: "golden-zone-confluence-smc-ote-fvg",
        scriptTitle: "Golden Zone Confluence [SMC · OTE · FVG]",
        tvUsername,
        userId: authUser.uid,
        userEmail: authUser.email ?? (uData.email as string | null) ?? null,
        status: "pending",
        reviewReason: "",
        updatedAt: now,
        createdAt: existing.exists
          ? (existing.data()?.createdAt ?? now)
          : now,
      },
      { merge: true }
    );

    await notifyAdmins({ title: "Permintaan VIP Indicator baru", body: `${authUser.email ?? authUser.uid} mengajukan akses VIP Indicator.`, category: "membership_vip", deepLink: "/dashboard/submissions" });

    return NextResponse.json({
      ok: true,
      id: authUser.uid,
      requestId,
      featureType: "vip_indicator",
      status: "pending",
      tvUsername,
      scriptUrl: null,
    });
  } catch (e) {
    return handleError(e);
  }
}
