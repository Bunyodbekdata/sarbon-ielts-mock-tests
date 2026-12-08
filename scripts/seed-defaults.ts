import { db } from "../src/server/db";
import { seedDefaults } from "../src/server/db/seed-defaults";

async function main() {
  await seedDefaults(db);
  console.log("Default criteria, band tables, and settings seeded.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Seed defaults failed:", err);
  process.exit(1);
});
