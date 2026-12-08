import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

function ensureLocalDbDir(url: string) {
  if (url.startsWith("file:")) {
    const filePath = url.slice("file:".length);
    const dir = path.dirname(path.resolve(/*turbopackIgnore: true*/ process.cwd(), filePath));
    fs.mkdirSync(dir, { recursive: true });
  }
}

const globalForDb = globalThis as unknown as {
  __libsqlClient?: Client;
};

function getClient(): Client {
  if (globalForDb.__libsqlClient) {
    return globalForDb.__libsqlClient;
  }
  const url = process.env.TURSO_DATABASE_URL || "file:./data/dev.db";
  ensureLocalDbDir(url);
  const client = createClient({
    url,
    authToken: process.env.TURSO_AUTH_TOKEN || undefined,
  });
  if (process.env.NODE_ENV !== "production") {
    globalForDb.__libsqlClient = client;
  }
  return client;
}

export const client = getClient();
export const db = drizzle(client, { schema });
export type DB = typeof db;
