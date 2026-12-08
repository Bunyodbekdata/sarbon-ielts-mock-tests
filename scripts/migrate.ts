import { db } from "../src/server/db";
import { runMigrations } from "../src/server/db/migrate";

async function main() {
  await runMigrations(db);
  console.log("Migrations applied successfully.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
