import {
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectDir = resolve(scriptDir, "..");
const lockPath = resolve(projectDir, "work", "reminder-watcher.lock");
const notificationScript = resolve(scriptDir, "show-reminder.ps1");
const apiUrl = "http://127.0.0.1:3000/api/schedule";

mkdirSync(dirname(lockPath), { recursive: true });

function processIsAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

try {
  const existingPid = Number(readFileSync(lockPath, "utf8"));
  if (existingPid && processIsAlive(existingPid)) {
    process.exit(0);
  }
  unlinkSync(lockPath);
} catch {
  // 首次启动时不存在锁文件属于正常情况。
}

const lock = openSync(lockPath, "wx");
writeFileSync(lock, String(process.pid));
closeSync(lock);

function cleanup() {
  try {
    unlinkSync(lockPath);
  } catch {
    // 文件已被清理时无需处理。
  }
}

process.on("exit", cleanup);
process.on("SIGINT", () => process.exit(0));
process.on("SIGTERM", () => process.exit(0));

function formatTime(value) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

function showNotification(event) {
  const detail = `${formatTime(event.startAt)}\n${event.notes || "请按计划推进项目。"}`;
  const child = spawn(
    "powershell.exe",
    [
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      notificationScript,
      "-Title",
      event.title,
      "-Message",
      detail,
    ],
    {
      detached: true,
      windowsHide: true,
      stdio: "ignore",
    },
  );
  child.unref();
}

async function markNotified(id) {
  await fetch(apiUrl, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, markNotified: true }),
  });
}

async function checkReminders() {
  try {
    const response = await fetch(`${apiUrl}?due=1`, { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    for (const event of data.events ?? []) {
      showNotification(event);
      await markNotified(event.id);
    }
  } catch {
    // 面板尚未启动或短暂重启时，下一轮会自动重试。
  }
}

console.log("本机日程提醒服务已启动。");
await checkReminders();
setInterval(checkReminders, 20_000);
