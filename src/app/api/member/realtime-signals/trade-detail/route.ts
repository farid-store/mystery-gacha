import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { requireUser, isSuperAdmin, handleError } from "@/lib/auth/server";
import { LEVEL_RANK, type LevelKey } from "@/lib/brand";
import { fetchTradeDetailFromFj } from "@/lib/vipSignalEngine";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const decoded = await requireUser(req);
    const db = adminDb();
    const userSnap = await db.collection("users").doc(decoded.uid).get();
    const userData = (userSnap.data() ?? {}) as { level?: LevelKey; isAdmin?: boolean };
    const superAdmin = isSuperAdmin(decoded) || userData.isAdmin === true;
    const level: LevelKey = superAdmin ? "vip" : (userData.level ?? "member");

    if (LEVEL_RANK[level] < LEVEL_RANK.verified) {
      return NextResponse.json({ error: "Akses detail riwayat mulai level Verified." }, { status: 403 });
    }

    const ticket = new URL(req.url).searchParams.get("ticket")?.trim() ?? "";
    if (!ticket || ticket.length > 80) {
      return NextResponse.json({ error: "Ticket tidak valid." }, { status: 400 });
    }

    const result = await fetchTradeDetailFromFj(ticket);
    if (!result.trade) {
      return NextResponse.json({ error: "Detail trade tidak ditemukan." }, { status: 404 });
    }

    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
  } catch (error) {
    return handleError(error);
  }
}
