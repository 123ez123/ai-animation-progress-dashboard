import { env } from "cloudflare:workers";

type SchedulePayload = {
  id?: string;
  projectId?: string | null;
  title?: string;
  notes?: string;
  startAt?: string;
  reminderAt?: string | null;
  status?: string;
  markNotified?: boolean;
};

const schemaSql = `CREATE TABLE IF NOT EXISTS schedule_events (
  id TEXT PRIMARY KEY,
  project_id TEXT,
  title TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  start_at TEXT NOT NULL,
  reminder_at TEXT,
  status TEXT NOT NULL DEFAULT '待开始',
  notified_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`;

function db() {
  if (!env.DB) throw new Error("日程数据服务暂不可用");
  return env.DB;
}

function addDays(base: Date, days: number, hour: number) {
  const date = new Date(base);
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

async function ensureDatabase() {
  const binding = db();
  await binding.prepare(schemaSql).run();
  const count = await binding
    .prepare("SELECT COUNT(*) AS total FROM schedule_events")
    .first<{ total: number }>();

  if (Number(count?.total ?? 0) === 0) {
    const now = new Date();
    const timestamp = now.toISOString();
    const seeds = [
      {
        id: "schedule-demo-1",
        projectId: "project-nebula",
        title: "完成第十集制作",
        notes: "确认成片、字幕和声音版本。",
        startAt: addDays(now, 1, 10),
      },
      {
        id: "schedule-demo-2",
        projectId: "project-card",
        title: "资产阶段检查",
        notes: "核对本阶段角色与场景资产。",
        startAt: addDays(now, 3, 14),
      },
      {
        id: "schedule-demo-3",
        projectId: "project-dream",
        title: "下一阶段启动",
        notes: "整理制作清单并确认推进顺序。",
        startAt: addDays(now, 7, 9),
      },
    ];
    await binding.batch(
      seeds.map((event) =>
        binding
          .prepare(
            `INSERT INTO schedule_events (
              id, project_id, title, notes, start_at, reminder_at, status,
              notified_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, NULL, '待开始', NULL, ?, ?)`,
          )
          .bind(
            event.id,
            event.projectId,
            event.title,
            event.notes,
            event.startAt,
            timestamp,
            timestamp,
          ),
      ),
    );
  }
}

function mapEvent(row: Record<string, unknown>) {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    notes: row.notes,
    startAt: row.start_at,
    reminderAt: row.reminder_at,
    status: row.status,
    notifiedAt: row.notified_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalize(payload: SchedulePayload) {
  const title = String(payload.title ?? "").trim();
  const notes = String(payload.notes ?? "").trim();
  const startAt = String(payload.startAt ?? "");
  const reminderAt = payload.reminderAt
    ? String(payload.reminderAt)
    : null;
  const allowedStatuses = new Set(["待开始", "进行中", "已完成"]);
  const status = allowedStatuses.has(String(payload.status))
    ? String(payload.status)
    : "待开始";

  if (!title) throw new Error("请填写日程标题");
  if (!startAt || Number.isNaN(new Date(startAt).getTime())) {
    throw new Error("请选择有效的日程时间");
  }
  if (reminderAt && Number.isNaN(new Date(reminderAt).getTime())) {
    throw new Error("提醒时间无效");
  }

  return {
    projectId: payload.projectId ? String(payload.projectId) : null,
    title,
    notes,
    startAt,
    reminderAt,
    status,
  };
}

async function findEvent(id: string) {
  const row = await db()
    .prepare("SELECT * FROM schedule_events WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  return row ? mapEvent(row) : null;
}

export async function GET(request: Request) {
  try {
    await ensureDatabase();
    const url = new URL(request.url);

    if (url.searchParams.get("due") === "1") {
      const now = new Date().toISOString();
      const result = await db()
        .prepare(
          `SELECT * FROM schedule_events
           WHERE reminder_at IS NOT NULL
             AND reminder_at <= ?
             AND notified_at IS NULL
             AND status != '已完成'
           ORDER BY reminder_at ASC
           LIMIT 20`,
        )
        .bind(now)
        .all<Record<string, unknown>>();
      return Response.json({ events: result.results.map(mapEvent) });
    }

    const result = await db()
      .prepare(
        "SELECT * FROM schedule_events ORDER BY start_at ASC LIMIT 500",
      )
      .all<Record<string, unknown>>();
    return Response.json({ events: result.results.map(mapEvent) });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "读取日程失败" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    await ensureDatabase();
    const payload = normalize((await request.json()) as SchedulePayload);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await db()
      .prepare(
        `INSERT INTO schedule_events (
          id, project_id, title, notes, start_at, reminder_at, status,
          notified_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
      )
      .bind(
        id,
        payload.projectId,
        payload.title,
        payload.notes,
        payload.startAt,
        payload.reminderAt,
        payload.status,
        now,
        now,
      )
      .run();
    return Response.json({ event: await findEvent(id) }, { status: 201 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "创建日程失败" },
      { status: 400 },
    );
  }
}

export async function PUT(request: Request) {
  try {
    await ensureDatabase();
    const raw = (await request.json()) as SchedulePayload;
    if (!raw.id) {
      return Response.json({ error: "缺少日程编号" }, { status: 400 });
    }
    const existing = await db()
      .prepare("SELECT * FROM schedule_events WHERE id = ?")
      .bind(raw.id)
      .first<Record<string, unknown>>();
    if (!existing) {
      return Response.json({ error: "日程不存在" }, { status: 404 });
    }
    const payload = normalize(raw);
    const now = new Date().toISOString();
    const notifiedAt =
      payload.reminderAt === existing.reminder_at
        ? (existing.notified_at as string | null)
        : null;
    await db()
      .prepare(
        `UPDATE schedule_events SET
          project_id = ?, title = ?, notes = ?, start_at = ?, reminder_at = ?,
          status = ?, notified_at = ?, updated_at = ?
        WHERE id = ?`,
      )
      .bind(
        payload.projectId,
        payload.title,
        payload.notes,
        payload.startAt,
        payload.reminderAt,
        payload.status,
        notifiedAt,
        now,
        raw.id,
      )
      .run();
    return Response.json({ event: await findEvent(raw.id) });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "更新日程失败" },
      { status: 400 },
    );
  }
}

export async function PATCH(request: Request) {
  try {
    await ensureDatabase();
    const payload = (await request.json()) as SchedulePayload;
    if (!payload.id || !payload.markNotified) {
      return Response.json({ error: "无效的提醒更新" }, { status: 400 });
    }
    const now = new Date().toISOString();
    await db()
      .prepare(
        "UPDATE schedule_events SET notified_at = ?, updated_at = ? WHERE id = ?",
      )
      .bind(now, now, payload.id)
      .run();
    return Response.json({ event: await findEvent(payload.id) });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "更新提醒失败" },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    await ensureDatabase();
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return Response.json({ error: "缺少日程编号" }, { status: 400 });
    await db().prepare("DELETE FROM schedule_events WHERE id = ?").bind(id).run();
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "删除日程失败" },
      { status: 500 },
    );
  }
}
