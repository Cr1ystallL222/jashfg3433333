/**
 * free-port.js — защита от параллельных dev-серверов (один писатель в .next).
 *
 * Проблема: повторный `npm run dev` при живом старом сервере (а тем более
 * тройной клик — три старта в одну секунду) = несколько писателей в один
 * `.next`. Чанки перезаписываются на ходу — падает классическая
 * `Cannot find module './NNN.js'`. Чистка кеша тут бессильна, лечится
 * только взаимным исключением запусков.
 *
 * Как работает (вызывается из `predev`, см. package.json):
 * 1. Есть свежая заявка + её автор жив → параллельный старт ПРЯМО СЕЙЧАС.
 *    Прерываем ЭТОТ запуск с понятным сообщением (чужую компиляцию не трогаем).
 * 2. Заявка свежая, автор мёртв, порт свободен → неоднозначность: либо кто-то
 *    грузится (порт ещё не занят), либо недавний Ctrl+C. Ждём до 30с: порт
 *    занялся — значит, сервер уже есть, прерываемся; нет — стартуем сами.
 * 3. Порт занят, а заявки нет/протухла → забытый старый сервер: гасим
 *    его (taskkill/SIGKILL) и забираем порт себе.
 * 4. Иначе — пишем свежую заявку и стартуем (дальше predev чистит .next).
 *
 * Лок-файл лежит в node_modules (clean его не трёт), протухает за 25с,
 * поэтому зависших локов не бывает. Использование:
 * `node scripts/free-port.js 3000`
 */
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const port = process.argv[2] || "3000";
// ВНЕ .next: predev-clean его не удалит раньше времени
const LOCK = path.join(__dirname, "..", "node_modules", ".dev-lock.json");
const CLAIM_TTL_MS = 25000;
const WAIT_BOOT_MS = 30000;
const POLL_MS = 1500;

function readClaim() {
  try {
    const data = JSON.parse(fs.readFileSync(LOCK, "utf8"));
    if (data && typeof data.at === "number" && Date.now() - data.at < CLAIM_TTL_MS) {
      return data;
    }
  } catch {
    /* лока нет или протух — как будто его нет */
  }
  return null;
}

function writeClaim() {
  try {
    fs.mkdirSync(path.dirname(LOCK), { recursive: true });
    fs.writeFileSync(LOCK, JSON.stringify({ at: Date.now(), pid: process.pid }));
  } catch {
    /* не смогли — стартуем как обычно, порт-килл всё равно сработает */
  }
}

/** Жив ли процесс с таким PID */
function isAlive(pid) {
  if (!pid || pid === process.pid) return false;
  try {
    if (process.platform === "win32") {
      const out = execSync(`tasklist /FI "PID eq ${pid}" /FO CSV /NH`, { encoding: "utf8" });
      return out.includes(`"${pid}"`);
    }
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** PID процессов, слушающих порт (без текущего) */
function listeningPids(port) {
  const pids = new Set();
  try {
    if (process.platform === "win32") {
      const out = execSync("netstat -ano -p TCP", { encoding: "utf8" });
      for (const line of out.split("\n")) {
        // Формат: TCP  0.0.0.0:3000  0.0.0.0:0  LISTENING  1234
        const parts = line.trim().split(/\s+/);
        if (parts.length >= 5 && parts[3] === "LISTENING" && parts[1].endsWith(`:${port}`)) {
          const pid = Number(parts[4]);
          if (pid && pid !== process.pid) pids.add(pid);
        }
      }
    } else {
      const out = execSync(`lsof -tiTCP:${port} -sTCP:LISTEN`, { encoding: "utf8" });
      for (const line of out.split("\n")) {
        const pid = Number(line.trim());
        if (pid && pid !== process.pid) pids.add(pid);
      }
    }
  } catch {
    /* Порт свободен или netstat/lsof недоступен — это норма */
  }
  return [...pids];
}

function killPids(pids) {
  for (const pid of pids) {
    try {
      if (process.platform === "win32") {
        execSync(`taskkill /PID ${pid} /F`);
      } else {
        process.kill(pid, "SIGKILL");
      }
      console.log(`[free-port] остановлен зависший сервер PID ${pid} (слушал :${port})`);
    } catch (e) {
      console.log(`[free-port] не смог остановить PID ${pid}: ${e.message}`);
    }
  }
}

/** Кросс-платформенная пауза без зависимостей */
function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** Ждать, пока порт займут (до limitMs). true — кто-то поднялся. */
function waitForPort(port, limitMs) {
  const deadline = Date.now() + limitMs;
  while (Date.now() < deadline) {
    if (listeningPids(port).length > 0) return true;
    sleep(POLL_MS);
  }
  return false;
}

function abort(msg) {
  console.error(`[free-port] ${msg}`);
  process.exit(1);
}

// --- 1. Параллельный старт прямо сейчас: автор заявки ещё жив ---
const claim = readClaim();
if (claim && isAlive(claim.pid)) {
  abort(
    'параллельный запуск "npm run dev" обнаружен — прерываю этот. ' +
      "Пользуйтесь уже открытым терминалом (сервер там поднимется сам).",
  );
}

// --- 2-3. Порт занят или неоднозначность после недавнего старта ---
const busy = listeningPids(port).length > 0;

if (claim && !busy) {
  // Заявка была, но её автор умер и порт свободен: либо сервер грузится,
  // либо это перезапуск сразу после Ctrl+C. Ждём — если порт займётся,
  // значит, чужой сервер всё-таки поднялся, и нам стартовать нельзя.
  console.log("[free-port] недавний запуск обнаружен, жду до 30с...");
  if (waitForPort(port, WAIT_BOOT_MS)) {
    abort("dev-сервер уже поднимается в другом терминале — пользуйтесь им.");
  }
  // Порт так и не занят — прошлый старт умер, стартуем сами.
} else if (busy) {
  // Слушатель есть, а свежей заявки нет — забытый старый сервер. Гасим.
  killPids(listeningPids(port));
  sleep(1500); // даём ОС освободить порт
}

// --- 4. Заявляем старт и отдаём управление дальше по predev-цепочке ---
writeClaim();
console.log(`[free-port] :${port} свободен, запускаемся`);
