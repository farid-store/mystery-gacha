import "server-only";
import type { DocumentData } from "firebase-admin/firestore";
import { adminAuth } from "@/lib/firebase/admin";

export type Task = {
  id: string;
  title: string;
  instruction: string;
  verification: "honor" | "code" | "manual";
  url: string | null;
  buttonLabel: string | null;
};

export type TaskState = {
  status: "submitted" | "rejected" | "done";
  answer?: string;
  reason?: string;
  attempts?: number;
  updatedAt: string;
};

export type TxResult = { error?: string; code?: number; [k: string]: unknown };

export function failIf(res: TxResult) {
  if (res.error) throw new Response(res.error, { status: res.code ?? 400 });
}

export async function optionalUser(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return null;
  try {
    return await adminAuth().verifyIdToken(header.slice(7));
  } catch {
    return null;
  }
}

export function isComplete(
  c: { tasks: Task[]; completionRule?: string; minTasks?: number | null },
  states: Record<string, TaskState | undefined>
) {
  const total = c.tasks.length;
  const done = c.tasks.filter((t) => states[t.id]?.status === "done").length;
  if (total === 0) return false;
  if (c.completionRule === "min") {
    return done >= Math.min(Math.max(c.minTasks ?? 1, 1), total);
  }
  return done === total;
}

export function inWindow(c: { startAt?: string | null; endAt?: string | null }) {
  const now = new Date().toISOString();
  if (c.startAt && now < c.startAt) return false;
  if (c.endAt && now > c.endAt) return false;
  return true;
}

export function publicChallenge(id: string, x: DocumentData) {
  return {
    id,
    title: x.title as string,
    description: (x.description as string) ?? "",
    status: x.status as string,
    startAt: (x.startAt as string | null) ?? null,
    endAt: (x.endAt as string | null) ?? null,
    participantLimit: (x.participantLimit as number) ?? 0,
    participantCount: (x.participantCount as number) ?? 0,
    completionRule: (x.completionRule as string) ?? "all",
    minTasks: (x.minTasks as number | null) ?? null,
    rewardLabel: (x.rewardLabel as string) ?? "",
    hasReward: !!x.rewardId,
    createdAt: (x.createdAt as string) ?? "",
    tasks: (x.tasks as Task[]) ?? [],
  };
}
