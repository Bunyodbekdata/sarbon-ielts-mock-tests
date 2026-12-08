import { migrate } from "drizzle-orm/libsql/migrator";
import path from "node:path";
import type { DB } from "./index";

export async function runMigrations(dbInstance: DB) {
  await migrate(dbInstance, {
    migrationsFolder: path.resolve(process.cwd(), "drizzle"),
  });
}
