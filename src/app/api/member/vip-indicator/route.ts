import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, handleError } from "@/lib/auth/server";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";
import { readJson, str, bad } from "@/lib/validate";

export const dynamic = "force-dynamic";

const TV_SCRIPT_URL =
  "https://www.tradingview.com/script/wBNwPPdk-Golden-Zone-Confluence-SMC-OTE-FVG/";

export async function GET(req: Request) {
  try {
    const authUser = await requireUser(req);
    const db = adminDb();

    const [userSnap, reqSnap] = await Promise.all([
      db.collection("users").doc(authUser.uid).get(),
      db.collection("vipIndicatorRequests").doc(authUser.uid).get(),
    ]);

    const uData = (userSnap.data() ?? {}) as {
      level?: LevelKey;
      isAdmin?: boolean;
    };
    const effectiveLevel: LevelKey = uData.isAdmin
      ? "vip"
      : (uData.level ?? "member");

    if (LEVEL_RANK[effectiveLevel] < LEVEL_RANK.vip) {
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
    };
    const status = rData.status ?? "pending";

    return NextResponse.json({
      status,
      tvUsername: rData.tvUsername ?? "",
      reviewReason: rData.reviewReason ?? "",
      scriptUrl: status === "approved" ? TV_SCRIPT_URL : null,
    });
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: Request) {
  try {
    const authUser = await requireUser(req);
    const db = adminDb();
    const b = await readJson(req);
    const tvUsername = str(b.tvUsername, 60, "Username TradingView").trim();

    if (!tvUsername) bad("Username TradingView wajib diisi.");
    if (!/^[a-zA-Z0-9_.-]+$/.test(tvUsername)) {
      bad("Format username TradingView tidak valid.");
    }

    const userSnap = await db.collection("users").doc(authUser.uid).get();
    const uData = (userSnap.data() ?? {}) as {
      level?: LevelKey;
      isAdmin?: boolean;
      email?: string | null;
    };

    const effectiveLevel: LevelKey = uData.isAdmin
      ? "vip"
      : (uData.level ?? "member");

    if (LEVEL_RANK[effectiveLevel] < LEVEL_RANK.vip) {
      return NextResponse.json(
        { error: "Akses khusus member level VIP." },
        { status: 403 }
      );
    }

    const now = new Date().toISOString();
    const docRef = db.collection("vipIndicatorRequests").doc(authUser.uid);
    const existing = await docRef.get();

    await docRef.set(
      {
        source: "vip_indicator",
        type: "vip_indicator",
        scriptSlug: "golden-zone-confluence-smc-ote-fvg",
        scriptTitle: "Golden Zone Confluence [SMC · OTE · FVG]",
        tvUsername,
        userId: authUser.uid,
        userEmail: authUser.email ?? uData.email ?? null,
        status: "pending",
        reviewReason: "",
        updatedAt: now,
        createdAt: existing.exists
          ? (existing.data()?.createdAt ?? now)
          : now,
      },
      { merge: true }
    );

    return NextResponse.json({
      ok: true,
      id: authUser.uid,
      status: "pending",
      tvUsername,
      scriptUrl: null,
    });
  } catch (e) {
    return handleError(e);
  }
}
