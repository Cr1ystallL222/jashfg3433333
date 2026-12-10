/**
 * promote-admin.js — ручной промот владельца в админа (P0-2).
 *
 * Использование:
 *   node scripts/promote-admin.js vkostuk773@gmail.com
 *   node scripts/promote-admin.js --login vkostuk77fa
 *
 * Ставит `isAdmin=true + emailVerified=true` (для Google) по уже
 * проверенной личности. Регистрация с той же почтой через форму
 * админом НЕ делает — только этот скрипт.
 */
const fs = require("node:fs");
const path = require("node:path");

const DATA = path.join(process.cwd(), "data", "accounts.json");

function usage() {
  console.log("Usage:");
  console.log('  node scripts/promote-admin.js owner@example.com');
  console.log('  node scripts/promote-admin.js --login some_login');
  process.exit(1);
}

async function main() {
  const arg = process.argv[2];
  const arg2 = process.argv[3];
  if (!arg) usage();
  let mode = "email";
  let value = arg;
  if (arg === "--login") {
    if (!arg2) usage();
    mode = "login";
    value = arg2;
  }
  const raw = fs.readFileSync(DATA, "utf8");
  const rows = JSON.parse(raw);
  const key = value.toLowerCase();
  const target = rows.find((r) =>
    mode === "email"
      ? typeof r.emailLower === "string" && r.emailLower === key
      : typeof r.loginLower === "string" && r.loginLower === key,
  );
  if (!target) {
    console.error("NOT_FOUND: нет аккаунта с таким email/login");
    process.exit(2);
  }
  target.isAdmin = true;
  if (target.provider === "google") target.emailVerified = true;
  fs.writeFileSync(`${DATA}.tmp`, JSON.stringify(rows, null, 2), "utf8");
  fs.renameSync(`${DATA}.tmp`, DATA);
  console.log(`OK: ${target.login} (${target.email ?? "без почты"}) теперь admin`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
