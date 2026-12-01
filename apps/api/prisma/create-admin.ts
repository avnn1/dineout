import "dotenv/config";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { registerAdminSchema } from "@dineout/shared";

const prisma = new PrismaClient();

function readArg(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  if (index !== -1 && process.argv[index + 1]) {
    return process.argv[index + 1];
  }
  const prefixed = process.argv.find((arg) => arg.startsWith(`${flag}=`));
  return prefixed ? prefixed.slice(flag.length + 1) : undefined;
}

async function main() {
  let email = readArg("--email");
  let displayName = readArg("--name");
  let password = readArg("--password");

  if (!email || !displayName || !password) {
    const rl = readline.createInterface({ input, output });
    try {
      email ??= await rl.question("Admin email: ");
      displayName ??= await rl.question("Display name: ");
      password ??= await rl.question("Password (min 8 chars): ");
    } finally {
      rl.close();
    }
  }

  const parsed = registerAdminSchema.parse({ email, displayName, password });
  const existing = await prisma.user.findUnique({ where: { email: parsed.email } });
  if (existing) {
    throw new Error(`Email ${parsed.email} sudah terdaftar.`);
  }

  const user = await prisma.user.create({
    data: {
      id: crypto.randomUUID(),
      accountType: "admin",
      email: parsed.email,
      passwordHash: await bcrypt.hash(parsed.password, 12),
      displayName: parsed.displayName,
    },
  });

  console.log("Admin berhasil dibuat:", {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    accountType: user.accountType,
  });
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
