import "server-only";

import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const APP_NAME = "funded-journey-mt5-source";

function sourceAdminApp() {
  const existing = getApps().find((item) => item.name === APP_NAME);
  if (existing) return existing;

  const projectId = process.env.MT5_SOURCE_PROJECT_ID;
  const clientEmail = process.env.MT5_SOURCE_CLIENT_EMAIL;
  const privateKey = process.env.MT5_SOURCE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error("MT5 source Firebase Admin environment variables are incomplete.");
  }

  return initializeApp(
    {
      credential: cert({ projectId, clientEmail, privateKey }),
      projectId,
    },
    APP_NAME
  );
}

export function mt5SourceDb() {
  return getFirestore(sourceAdminApp());
}
