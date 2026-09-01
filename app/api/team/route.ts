import { env } from "cloudflare:workers";
import { isTeamEditor } from "./editor-auth";

type TeamRole = "制作" | "资产" | "剪辑";

const schemaSql = `CREATE TABLE IF NOT EXISTS team_members (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  created_at TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
)`;

const progressSchemaSql = `CREATE TABLE IF NOT EXISTS team_monthly_progress (
  id TEXT PRIMARY KEY,
  month TEXT NOT NULL,
  member_id TEXT NOT NULL,
  target REAL NOT NULL DEFAULT 0,
  actual REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  UNIQUE(month, member_id)
)`;

const projectLinkSchemaSql = `CREATE TABLE IF NOT EXISTS team_member_projects (
  member_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  PRIMARY KEY (member_id, project_id)
)`;

function db() {
  if (!env.DB) throw new Error("数据服务暂不可用");
  return env.DB;
}

async function ensureDatabase() {
  const binding = db();
  await binding.prepare(schemaSql).run();
  await binding.prepare(progressSchemaSql).run();
  await binding.prepare(projectLinkSchemaSql).run();
}

function normalizeMonth(value: string | null) {
  return /^\d{4}-\d{2}$/.test(value ?? "") ? value! : new Date().toISOString().slice(0, 7);
}

function normalizeRole(value: unknown): TeamRole {
  return value === "资产" || value === "剪辑" ? value : "制作";
}

export async function GET(request: Request) {
  try {
    await ensureDatabase();
    const month = normalizeMonth(new URL(request.url).searchParams.get("month"));
    const result = await db()
      .prepare(
        `SELECT m.id, m.name, m.role, m.sort_order,
                COALESCE(p.target, 0) AS target,
                COALESCE(p.actual, 0) AS actual
         FROM team_members m
         LEFT JOIN team_monthly_progress p
           ON p.member_id = m.id AND p.month = ?
         ORDER BY m.sort_order ASC, m.created_at ASC`,
      )
      .bind(month)
      .all<Record<string, unknown>>();
    const links = await db()
      .prepare("SELECT member_id, project_id FROM team_member_projects")
      .all<{ member_id: string; project_id: string }>();
    const projectIdsByMember = new Map<string, string[]>();
    for (const link of links.results) {
      const current = projectIdsByMember.get(link.member_id) ?? [];
      current.push(link.project_id);
      projectIdsByMember.set(link.member_id, current);
    }
    return Response.json({
      month,
      members: result.results.map((row) => ({
        id: row.id,
        name: row.name,
        role: row.role,
        target: Number(row.target ?? 0),
        actual: Number(row.actual ?? 0),
        projectIds: projectIdsByMember.get(String(row.id)) ?? [],
      })),
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "读取人员进度失败" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    if (!(await isTeamEditor(request))) {
      return Response.json({ error: "需要编辑密码" }, { status: 401 });
    }
    await ensureDatabase();
    const payload = (await request.json()) as { name?: string; role?: TeamRole };
    const name = String(payload.name ?? "").trim().slice(0, 30);
    if (!name) return Response.json({ error: "请输入人员姓名" }, { status: 400 });
    const id = crypto.randomUUID();
    const count = await db().prepare("SELECT COUNT(*) AS total FROM team_members").first<{ total: number }>();
    await db()
      .prepare(
        "INSERT INTO team_members (id, name, role, created_at, sort_order) VALUES (?, ?, ?, ?, ?)",
      )
      .bind(id, name, normalizeRole(payload.role), new Date().toISOString(), Number(count?.total ?? 0))
      .run();
    return Response.json({ ok: true, id });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "添加人员失败" },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  try {
    if (!(await isTeamEditor(request))) {
      return Response.json({ error: "需要编辑密码" }, { status: 401 });
    }
    await ensureDatabase();
    const payload = (await request.json()) as {
      month?: string;
      memberId?: string;
      target?: number;
      actual?: number;
      name?: string;
      role?: TeamRole;
      projectIds?: unknown;
    };
    const month = normalizeMonth(payload.month ?? null);
    const memberId = String(payload.memberId ?? "").trim();
    const member = await db()
      .prepare("SELECT id, name, role FROM team_members WHERE id = ?")
      .bind(memberId)
      .first<{ id: string; name: string; role: TeamRole }>();
    if (!member) return Response.json({ error: "人员不存在" }, { status: 400 });
    const hasName = Object.prototype.hasOwnProperty.call(payload, "name");
    const hasRole = Object.prototype.hasOwnProperty.call(payload, "role");
    const hasTarget = Object.prototype.hasOwnProperty.call(payload, "target");
    const hasActual = Object.prototype.hasOwnProperty.call(payload, "actual");
    const hasProjectIds = Object.prototype.hasOwnProperty.call(payload, "projectIds");
    const nextName = hasName ? String(payload.name ?? "").trim().slice(0, 30) : member.name;
    if (!nextName) return Response.json({ error: "请输入人员姓名" }, { status: 400 });

    if (hasName || hasRole) {
      await db()
        .prepare("UPDATE team_members SET name = ?, role = ? WHERE id = ?")
        .bind(nextName, hasRole ? normalizeRole(payload.role) : member.role, memberId)
        .run();
    }

    if (hasProjectIds) {
      const projectIds = Array.isArray(payload.projectIds)
        ? [...new Set(payload.projectIds.map((id) => String(id).trim()).filter(Boolean))].slice(0, 50)
        : [];
      const binding = db();
      await binding.prepare("DELETE FROM team_member_projects WHERE member_id = ?").bind(memberId).run();
      if (projectIds.length > 0) {
        await binding.batch(
          projectIds.map((projectId) =>
            binding
              .prepare("INSERT OR IGNORE INTO team_member_projects (member_id, project_id) VALUES (?, ?)")
              .bind(memberId, projectId),
          ),
        );
      }
    }

    if (!hasTarget && !hasActual) return Response.json({ ok: true });
    const current = await db()
      .prepare(
        "SELECT target, actual FROM team_monthly_progress WHERE month = ? AND member_id = ?",
      )
      .bind(month, memberId)
      .first<{ target: number; actual: number }>();
    const target = Math.max(0, Number(hasTarget ? payload.target : current?.target ?? 0));
    const actual = Math.max(0, Number(hasActual ? payload.actual : current?.actual ?? 0));
    if (!Number.isFinite(target) || !Number.isFinite(actual)) {
      return Response.json({ error: "目标和实际完成量必须是数字" }, { status: 400 });
    }
    await db()
      .prepare(
        `INSERT INTO team_monthly_progress (id, month, member_id, target, actual, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(month, member_id) DO UPDATE SET
           target = excluded.target, actual = excluded.actual, updated_at = excluded.updated_at`,
      )
      .bind(crypto.randomUUID(), month, memberId, target, actual, new Date().toISOString())
      .run();
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "保存人员进度失败" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    if (!(await isTeamEditor(request))) {
      return Response.json({ error: "需要编辑密码" }, { status: 401 });
    }
    await ensureDatabase();
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return Response.json({ error: "缺少人员编号" }, { status: 400 });
    await db().batch([
      db().prepare("DELETE FROM team_monthly_progress WHERE member_id = ?").bind(id),
      db().prepare("DELETE FROM team_member_projects WHERE member_id = ?").bind(id),
      db().prepare("DELETE FROM team_members WHERE id = ?").bind(id),
    ]);
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "删除人员失败" },
      { status: 500 },
    );
  }
}
