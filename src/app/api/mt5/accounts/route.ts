import { NextResponse } from "next/server";
import { mt5SourceDb } from "@/lib/firebase/mt5-source-admin";
import { getLinkedMt5AccountIds, verifyMt5ApiAccess } from "@/lib/server/mt5-source-access";

export const dynamic = "force-dynamic";

export async function GET() {
  const access = await verifyMt5ApiAccess();
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const db = mt5SourceDb();
    let accounts;
    if (access.isAdmin) {
      const snapshot = await db.collection("accounts").get();
      accounts = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
    } else {
      const accountIds = await getLinkedMt5AccountIds(access.uid);
      const accountCollection = db.collection("accounts");
      const directSnapshots = await Promise.all(
        accountIds.map((accountId) => accountCollection.doc(accountId).get())
      );
      const found = new Map<string, Record<string, any>>();
      directSnapshots.filter((item) => item.exists).forEach((item) => {
        found.set(item.id, { id: item.id, ...item.data() });
      });

      // Some MT5 writers use an internal Firestore document ID while the
      // broker login is stored in the document's login field. Resolve those
      // records by login as a fallback, without exposing unrelated accounts.
      const missingIds = accountIds.filter((accountId) => !found.has(accountId));
      const loginValues = [...new Set(missingIds.flatMap((value) => {
        const numeric = Number(value);
        return Number.isSafeInteger(numeric) ? [value, numeric] : [value];
      }))];
      for (let index = 0; index < loginValues.length; index += 30) {
        const chunk = loginValues.slice(index, index + 30);
        const [loginMatches, nestedLoginMatches] = await Promise.all([
          accountCollection.where("login", "in", chunk).get(),
          accountCollection.where("account.login", "in", chunk).get(),
        ]);
        for (const item of [...loginMatches.docs, ...nestedLoginMatches.docs]) {
          const row = item.data();
          const login = String(row.login ?? row.account?.login ?? "");
          if (accountIds.includes(login)) found.set(item.id, { id: item.id, ...row });
        }
      }
      accounts = [...found.values()];
    }

    return NextResponse.json(
      { accounts },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error("[MT5 API] Failed to read source accounts:", error);
    return NextResponse.json(
      { error: "mt5_source_unavailable" },
      { status: 503, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
