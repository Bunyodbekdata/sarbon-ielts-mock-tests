import crypto from "node:crypto";
import readline from "node:readline";
import { eq } from "drizzle-orm";
import { db } from "../src/server/db";
import { users } from "../src/server/db/schema";
import { hashPassword } from "../src/server/auth";
import { logActivity } from "../src/server/audit";

function parseArgs(argv: string[]) {
  let login = "";
  let name = "";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--login" && argv[i + 1]) {
      login = argv[++i];
    } else if (argv[i] === "--name" && argv[i + 1]) {
      name = argv[++i];
    }
  }
  return { login: login.trim(), name: name.trim() };
}

function promptHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    const origWrite = (rl as unknown as { _writeToOutput: (s: string) => void })
      ._writeToOutput;
    (rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput =
      function (str: string) {
        if (str.startsWith(question)) {
          process.stdout.write(str);
        }
      };
    rl.question(question, (answer) => {
      (rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput =
        origWrite;
      process.stdout.write("\n");
      rl.close();
      resolve(answer);
    });
  });
}

async function main() {
  const { login, name } = parseArgs(process.argv.slice(2));
  if (!login || !name) {
    console.error(
      'Usage: npm run create-admin -- --login <username> --name "<Full Name>"'
    );
    process.exit(1);
  }

  let password = process.env.ADMIN_PASSWORD || "";
  if (!password) {
    password = await promptHidden(`Password for admin "${login}": `);
  }
  if (password.length < 8) {
    console.error("Password must be at least 8 characters.");
    process.exit(1);
  }

  const now = Date.now();
  const passwordHash = await hashPassword(password);
  const existing = await db
    .select()
    .from(users)
    .where(eq(users.loginId, login))
    .get();

  let userId: string;
  if (existing) {
    if (existing.role !== "admin") {
      console.error(`Login ID "${login}" already exists with role "${existing.role}".`);
      process.exit(1);
    }
    userId = existing.id;
    await db
      .update(users)
      .set({
        fullName: name,
        passwordHash,
        status: "active",
        failedLoginCount: 0,
        lockedUntil: null,
        updatedAt: now,
      })
      .where(eq(users.id, existing.id));
    console.log(`Updated Super Admin "${login}" (${userId}).`);
  } else {
    userId = crypto.randomUUID();
    await db.insert(users).values({
      id: userId,
      role: "admin",
      loginId: login,
      fullName: name,
      passwordHash,
      status: "active",
      locale: "en",
      failedLoginCount: 0,
      lockedUntil: null,
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    });
    console.log(`Created Super Admin "${login}" (${userId}).`);
  }

  await logActivity({
    actorUserId: userId,
    actorRole: "admin",
    action: "admin.create_cli",
    targetType: "user",
    targetId: userId,
    metadata: { loginId: login },
    now,
  });

  process.exit(0);
}

main().catch((err) => {
  console.error("Failed to create admin:", err);
  process.exit(1);
});
