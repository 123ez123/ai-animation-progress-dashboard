import { env } from "cloudflare:workers";

type ProjectPayload = {
  id?: string;
  name?: string;
  code?: string;
  tagline?: string;
  status?: string;
  totalEpisodes?: number;
  scriptDone?: number;
  assetsDone?: number;
  productionDone?: number;
  delivered?: number;
  accent?: string;
  sortOrder?: number;
};

const schemaSql = `CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  tagline TEXT NOT NULL,
  status TEXT NOT NULL,
  total_episodes INTEGER NOT NULL,
  script_done INTEGER NOT NULL,
  assets_done INTEGER NOT NULL,
  production_done INTEGER NOT NULL,
  delivered INTEGER NOT NULL,
  accent TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sort_order INTEGER NOT NULL
)`;

const seeds = [
  {
    id: "project-nebula",
    name: "星河回响",
    code: "SERIES / 01",
    tagline: "一部关于记忆、远航与重逢的 AI 科幻动画短篇集。",
    status: "IN PRODUCTION",
    totalEpisodes: 20,
    scriptDone: 20,
    assetsDone: 17,
    productionDone: 13,
    delivered: 9,
    accent: "#d8ff5f",
    sortOrder: 1,
  },
  {
    id: "project-card",
    name: "星卡梦少女",
    code: "SERIES / 02",
    tagline: "魔法卡牌与少女成长交织的明快 3D 动画番剧。",
    status: "ASSET BUILD",
    totalEpisodes: 24,
    scriptDone: 18,
    assetsDone: 12,
    productionDone: 7,
    delivered: 4,
    accent: "#b69cff",
    sortOrder: 2,
  },
  {
    id: "project-dream",
    name: "白日梦事务所",
    code: "SERIES / 03",
    tagline: "用 AI 把不可思议的日常，变成每集三分钟的视觉奇遇。",
    status: "SCRIPT DEVELOPMENT",
    totalEpisodes: 12,
    scriptDone: 8,
    assetsDone: 5,
    productionDone: 3,
    delivered: 2,
    accent: "#64b5ff",
    sortOrder: 3,
  },
];

function db() {
  const binding = env.DB;
  if (!binding) throw new Error("数据服务暂不可用");
  return binding;
}

async function ensureDatabase() {
  const binding = db();
  await binding.prepare(schemaSql).run();
  const count = await binding
    .prepare("SELECT COUNT(*) AS total FROM projects")
    .first<{ total: number }>();

  if (Number(count?.total ?? 0) === 0) {
    const now = new Date().toISOString();
    await binding.batch(
      seeds.map((project) =>
        binding
          .prepare(
            `INSERT INTO projects (
              id, name, code, tagline, status, total_episodes, script_done,
              assets_done, production_done, delivered, accent, updated_at, sort_order
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            project.id,
            project.name,
            project.code,
            project.tagline,
            project.status,
            project.totalEpisodes,
            project.scriptDone,
            project.assetsDone,
            project.productionDone,
            project.delivered,
            project.accent,
            now,
            project.sortOrder,
          ),
      ),
    );
  }
}

function normalize(payload: ProjectPayload) {
  const total = Math.max(1, Math.round(Number(payload.totalEpisodes ?? 1)));
  const bounded = (value: number | undefined) =>
    Math.max(0, Math.min(total, Math.round(Number(value ?? 0))));

  return {
    name: String(payload.name ?? "").trim(),
    code: String(payload.code ?? "PROJECT / NEW").trim(),
    tagline: String(payload.tagline ?? "").trim(),
    status: String(payload.status ?? "IN PRODUCTION").trim(),
    totalEpisodes: total,
    scriptDone: bounded(payload.scriptDone),
    assetsDone: bounded(payload.assetsDone),
    productionDone: bounded(payload.productionDone),
    delivered: bounded(payload.delivered),
    accent: /^#[0-9a-fA-F]{6}$/.test(String(payload.accent))
      ? String(payload.accent)
      : "#d8ff5f",
    sortOrder: Math.round(Number(payload.sortOrder ?? 99)),
  };
}

function mapProject(row: Record<string, unknown>) {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    tagline: row.tagline,
    status: row.status,
    totalEpisodes: row.total_episodes,
    scriptDone: row.script_done,
    assetsDone: row.assets_done,
    productionDone: row.production_done,
    delivered: row.delivered,
    accent: row.accent,
    updatedAt: row.updated_at,
    sortOrder: row.sort_order,
  };
}

async function findProject(id: string) {
  const row = await db()
    .prepare("SELECT * FROM projects WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  return row ? mapProject(row) : null;
}

export async function GET() {
  try {
    await ensureDatabase();
    const result = await db()
      .prepare("SELECT * FROM projects ORDER BY sort_order ASC, updated_at DESC")
      .all<Record<string, unknown>>();
    return Response.json({ projects: result.results.map(mapProject) });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "读取失败" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    await ensureDatabase();
    const payload = normalize((await request.json()) as ProjectPayload);
    if (!payload.name) {
      return Response.json({ error: "请填写项目名称" }, { status: 400 });
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await db()
      .prepare(
        `INSERT INTO projects (
          id, name, code, tagline, status, total_episodes, script_done,
          assets_done, production_done, delivered, accent, updated_at, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        payload.name,
        payload.code,
        payload.tagline,
        payload.status,
        payload.totalEpisodes,
        payload.scriptDone,
        payload.assetsDone,
        payload.productionDone,
        payload.delivered,
        payload.accent,
        now,
        payload.sortOrder,
      )
      .run();
    return Response.json({ project: await findProject(id) }, { status: 201 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "创建失败" },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  try {
    await ensureDatabase();
    const raw = (await request.json()) as ProjectPayload;
    if (!raw.id) {
      return Response.json({ error: "缺少项目编号" }, { status: 400 });
    }
    const payload = normalize(raw);
    if (!payload.name) {
      return Response.json({ error: "请填写项目名称" }, { status: 400 });
    }
    const now = new Date().toISOString();
    await db()
      .prepare(
        `UPDATE projects SET
          name = ?, code = ?, tagline = ?, status = ?, total_episodes = ?,
          script_done = ?, assets_done = ?, production_done = ?, delivered = ?,
          accent = ?, updated_at = ?, sort_order = ?
        WHERE id = ?`,
      )
      .bind(
        payload.name,
        payload.code,
        payload.tagline,
        payload.status,
        payload.totalEpisodes,
        payload.scriptDone,
        payload.assetsDone,
        payload.productionDone,
        payload.delivered,
        payload.accent,
        now,
        payload.sortOrder,
        raw.id,
      )
      .run();
    return Response.json({ project: await findProject(raw.id) });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "更新失败" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    await ensureDatabase();
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return Response.json({ error: "缺少项目编号" }, { status: 400 });
    await db().prepare("DELETE FROM projects WHERE id = ?").bind(id).run();
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "删除失败" },
      { status: 500 },
    );
  }
}
