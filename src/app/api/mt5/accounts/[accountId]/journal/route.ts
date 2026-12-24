import { NextResponse } from "next/server";
import { mt5SourceDb } from "@/lib/firebase/mt5-source-admin";
import { verifyMt5ApiAccess } from "@/lib/server/mt5-source-access";

export const dynamic = "force-dynamic";

const ALLOWED_TAGS = ["SnR", "Breakout", "CISD", "OTE", "Fibo", "News", "Revenge", "FOMO", "Lainnya"];
const TICKER_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;

async function authorize(accountId: string) {
  const access = await verifyMt5ApiAccess("trading-journal");
  if (!access.ok) {
    return { response: NextResponse.json({ error: access.error }, { status: access.status }) };
  }
  if (!/^[A-Za-z0-9._-]{1,128}$/.test(accountId)) {
    return { response: NextResponse.json({ error: "invalid_account_id" }, { status: 400 }) };
  }
  return { response: null };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ accountId: string }> }
) {
  const { accountId } = await context.params;
  const auth = await authorize(accountId);
  if (auth.response) return auth.response;

  try {
    const snapshot = await mt5SourceDb()
      .collection("accounts").doc(accountId)
      .collection("journal").limit(500).get();
    const entries: Record<string, { tag: string; rate: string; note: string }> = {};
    snapshot.docs.forEach((doc) => {
      const value = doc.data();
      entries[doc.id] = {
        tag: typeof value.tag === "string" && ALLOWED_TAGS.includes(value.tag) ? value.tag : "",
        rate: value.rate != null && ["1", "2", "3", "4", "5"].includes(String(value.rate)) ? String(value.rate) : "",
        note: typeof value.note === "string" ? value.note.slice(0, 500) : "",
      };
    });
    return NextResponse.json({ entries }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[Trading Journal] Failed to read journal:", error);
    return NextResponse.json({ error: "journal_unavailable" }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ accountId: string }> }
) {
  const { accountId } = await context.params;
  const auth = await authorize(accountId);
  if (auth.response) return auth.response;

  try {
    const body = await request.json() as { ticket?: unknown; entry?: unknown };
    const ticket = String(body.ticket ?? "");
    if (!TICKER_PATTERN.test(ticket)) {
      return NextResponse.json({ error: "invalid_ticket" }, { status: 400 });
    }
    if (!body.entry || typeof body.entry !== "object" || Array.isArray(body.entry)) {
      return NextResponse.json({ error: "invalid_entry" }, { status: 400 });
    }

    const candidate = body.entry as Record<string, unknown>;
    const patch: Record<string, string> = {};
    if (Object.prototype.hasOwnProperty.call(candidate, "tag")) {
      const tag = String(candidate.tag ?? "");
      if (tag && !ALLOWED_TAGS.includes(tag)) return NextResponse.json({ error: "invalid_tag" }, { status: 400 });
      patch.tag = tag;
    }
    if (Object.prototype.hasOwnProperty.call(candidate, "rate")) {
      const rate = String(candidate.rate ?? "");
      if (rate && !["1", "2", "3", "4", "5"].includes(rate)) return NextResponse.json({ error: "invalid_rating" }, { status: 400 });
      patch.rate = rate;
    }
    if (Object.prototype.hasOwnProperty.call(candidate, "note")) {
      if (typeof candidate.note !== "string" || candidate.note.length > 500) {
        return NextResponse.json({ error: "invalid_note" }, { status: 400 });
      }
      patch.note = candidate.note;
    }
    if (!Object.keys(patch).length) return NextResponse.json({ error: "empty_entry" }, { status: 400 });

    await mt5SourceDb()
      .collection("accounts").doc(accountId)
      .collection("journal").doc(ticket)
      .set(patch, { merge: true });

    return NextResponse.json({ saved: true, ticket, entry: patch }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[Trading Journal] Failed to save journal:", error);
    return NextResponse.json({ error: "journal_save_unavailable" }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
