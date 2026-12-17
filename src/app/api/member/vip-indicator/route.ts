import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError, isSuperAdmin } from "@/lib/auth/server";
import { MODULES } from "@/terminal/meta";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";
import { readJson, str, bad } from "@/lib/validate";
import { notifyAdmins } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";

const TV_SCRIPT_URL =
  "https://www.tradingview.com/script/wBNwPPdk-Golden-Zone-Confluence-SMC-OTE-FVG/";

function cookieOf(req: Request, name: string): string | null {
  const raw = req.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

async function resolveUserAccess(
  db: FirebaseFirestore.Firestore,
  authUser: { uid: string; email?: string; email_verified?: boolean },
  viewAs: string | null
) {
  const [userSnap, settingsSnap] = await Promise.all([
    db.collection("users").doc(authUser.uid).get(),
    db.collection("siteSettings").doc("tradingTools").get(),
  ]);
  const uData = (userSnap.data() ?? {}) as Record<string, unknown>;
  const module = MODULES.find((item) => item.key === "golden-zone-vip");
  const saved = (settingsSnap.data()?.minLevels ?? {}) as Record<string, unknown>;
  const candidate = saved["golden-zone-vip"];
  const minLevel: LevelKey = typeof candidate === "string" && candidate in LEVEL_RANK
    ? candidate as LevelKey
    : module?.minLevel ?? "vip";
  const admin = isSuperAdmin(authUser);
  const rawLevel = String(uData.level ?? "member") as LevelKey;
  const expires = uData.levelExpiresAt;
  const expired = typeof expires === "string" && new Date().toISOString() > expires;
  const validViewAs = viewAs === "member" || viewAs === "verified" || viewAs === "vip" ? viewAs : null;
  const effectiveLevel: LevelKey = admin
    ? validViewAs ?? "vip"
    : expired ? "member" : (rawLevel in LEVEL_RANK ? rawLevel : "member");
  const hasVipAccess = admin && !validViewAs ? true : LEVEL_RANK[effectiveLevel] >= LEVEL_RANK[minLevel];
  return { uData, isAdmin: admin, effectiveLevel, minLevel, hasVipAccess };
}

export async function GET(req: Request) {
  try {
    const authUser = (await requireUser(req)) as {
      uid: string;
      email?: string;
      email_verified?: boolean;
    };
    const db = adminDb();

    const [{ hasVipAccess, minLevel }, reqSnap] = await Promise.all([
      resolveUserAccess(db, authUser, cookieOf(req, "gb_viewas")),
      db.collection("vipIndicatorRequests").doc(authUser.uid).get(),
    ]);

    if (!hasVipAccess) {
      return NextResponse.json(
        { error: `Akses membutuhkan level minimum ${minLevel}.` },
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
      email?: string;
      email_verified?: boolean;
    };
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

    const { uData, hasVipAccess, minLevel } = await resolveUserAccess(db, authUser, cookieOf(req, "gb_viewas"));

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
