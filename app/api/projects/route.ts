import { env } from "cloudflare:workers";

type ProjectPayload = {
  id?: string;
  name?: string;
  code?: string;
  tagline?: string;
  projectLeads?: string;
  status?: string;
  totalEpisodes?: number;
  scriptDone?: number;
  assetsDone?: number;
  productionDone?: number;
  delivered?: number;
  accent?: string;
  coverImage?: string;
  visibleOnHome?: boolean;
  sortOrder?: number;
};

const schemaSql = `CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  tagline TEXT NOT NULL,
  project_leads TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  total_episodes INTEGER NOT NULL,
  script_done INTEGER NOT NULL,
  assets_done INTEGER NOT NULL,
  production_done INTEGER NOT NULL,
  delivered INTEGER NOT NULL,
  accent TEXT NOT NULL,
  cover_image TEXT NOT NULL DEFAULT '',
  visible_on_home INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  sort_order INTEGER NOT NULL
)`;

const episodeSchemaSql = `CREATE TABLE IF NOT EXISTS episode_progress (
  project_id TEXT NOT NULL,
  episode_number INTEGER NOT NULL,
  stage TEXT NOT NULL,
  assignee TEXT NOT NULL DEFAULT '',
  production_started_at TEXT NOT NULL DEFAULT '',
  production_ended_at TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (project_id, episode_number)
)`;

const episodeStages = new Set([
  "unmade",
  "producing",
  "revision",
  "completed",
  "delivered",
]);

const seeds = [
  {
    id: "project-nebula",
    name: "星河回响",
    code: "项目 / 01",
    tagline: "一部关于记忆、远航与重逢的智能科幻动画短篇集。",
    status: "制作进行中",
    totalEpisodes: 20,
    scriptDone: 20,
    assetsDone: 17,
    productionDone: 13,
    delivered: 9,
    accent: "#d98276",
    sortOrder: 1,
  },
  {
    id: "project-card",
    name: "星卡梦少女",
    code: "项目 / 02",
    tagline: "魔法卡牌与少女成长交织的明快 3D 动画番剧。",
    status: "资产制作中",
    totalEpisodes: 24,
    scriptDone: 18,
    assetsDone: 12,
    productionDone: 7,
    delivered: 4,
    accent: "#d2a45f",
    sortOrder: 2,
  },
  {
    id: "project-dream",
    name: "白日梦事务所",
    code: "项目 / 03",
    tagline: "把不可思议的日常，变成每集三分钟的视觉奇遇。",
    status: "剧本开发中",
    totalEpisodes: 12,
    scriptDone: 8,
    assetsDone: 5,
    productionDone: 3,
    delivered: 2,
    accent: "#718aa6",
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
  await binding.prepare(episodeSchemaSql).run();
  const columns = await binding
    .prepare("PRAGMA table_info(projects)")
    .all<{ name: string }>();
  if (!columns.results.some((column) => column.name === "cover_image")) {
    await binding
      .prepare("ALTER TABLE projects ADD COLUMN cover_image TEXT NOT NULL DEFAULT ''")
      .run();
  }
  if (!columns.results.some((column) => column.name === "project_leads")) {
    await binding
      .prepare(
        "ALTER TABLE projects ADD COLUMN project_leads TEXT NOT NULL DEFAULT ''",
      )
      .run();
  }
  if (!columns.results.some((column) => column.name === "visible_on_home")) {
    await binding
      .prepare("ALTER TABLE projects ADD COLUMN visible_on_home INTEGER NOT NULL DEFAULT 1")
      .run();
  }
  const episodeColumns = await binding
    .prepare("PRAGMA table_info(episode_progress)")
    .all<{ name: string }>();
  if (!episodeColumns.results.some((column) => column.name === "assignee")) {
    await binding
      .prepare(
        "ALTER TABLE episode_progress ADD COLUMN assignee TEXT NOT NULL DEFAULT ''",
      )
      .run();
  }
  if (
    !episodeColumns.results.some(
      (column) => column.name === "production_started_at",
    )
  ) {
    await binding
      .prepare(
        "ALTER TABLE episode_progress ADD COLUMN production_started_at TEXT NOT NULL DEFAULT ''",
      )
      .run();
  }
  if (
    !episodeColumns.results.some(
      (column) => column.name === "production_ended_at",
    )
  ) {
    await binding
      .prepare(
        "ALTER TABLE episode_progress ADD COLUMN production_ended_at TEXT NOT NULL DEFAULT ''",
      )
      .run();
  }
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
    code: String(payload.code ?? "项目 / 新建").trim(),
    tagline: String(payload.tagline ?? "").trim(),
    projectLeads: String(payload.projectLeads ?? "").trim().slice(0, 240),
    status: String(payload.status ?? "前期筹备").trim(),
    totalEpisodes: total,
    scriptDone: bounded(payload.scriptDone),
    assetsDone: bounded(payload.assetsDone),
    productionDone: bounded(payload.productionDone),
    delivered: bounded(payload.delivered),
    accent: /^#[0-9a-fA-F]{6}$/.test(String(payload.accent))
      ? String(payload.accent)
      : "#d8ff5f",
    coverImage:
      /^data:image\/(?:jpeg|png|webp);base64,/.test(
        String(payload.coverImage ?? ""),
      ) && String(payload.coverImage).length <= 1_500_000
        ? String(payload.coverImage)
        : "",
    visibleOnHome: payload.visibleOnHome !== false,
    sortOrder: Math.round(Number(payload.sortOrder ?? 99)),
  };
}

function mapProject(row: Record<string, unknown>) {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    tagline: row.tagline,
    projectLeads: row.project_leads ?? "",
    status: row.status,
    totalEpisodes: row.total_episodes,
    scriptDone: row.script_done,
    assetsDone: row.assets_done,
    productionDone: row.production_done,
    delivered: row.delivered,
    accent: row.accent,
    coverImage: row.cover_image ?? "",
    visibleOnHome: Number(row.visible_on_home ?? 1) !== 0,
    updatedAt: row.updated_at,
    sortOrder: row.sort_order,
  };
}

function defaultEpisodeStage() {
  return "unmade";
}

function normalizeEpisodeStage(stage: string) {
  if (episodeStages.has(stage)) return stage;
  if (stage === "production") return "completed";
  if (stage === "delivered") return "delivered";
  return "unmade";
}

async function attachEpisodeProgress(
  projects: Array<ReturnType<typeof mapProject>>,
) {
  if (projects.length === 0) return projects;
  const rows = await db()
    .prepare(
      `SELECT project_id, episode_number, stage, assignee,
              production_started_at, production_ended_at
       FROM episode_progress
       ORDER BY project_id, episode_number`,
    )
    .all<{
      project_id: string;
      episode_number: number;
      stage: string;
      assignee: string;
      production_started_at: string;
      production_ended_at: string;
    }>();
  const overrides = new Map<string, Map<number, string>>();
  const assignees = new Map<string, Map<number, string>>();
  const startedDates = new Map<string, Map<number, string>>();
  const endedDates = new Map<string, Map<number, string>>();
  for (const row of rows.results) {
    if (!overrides.has(row.project_id)) {
      overrides.set(row.project_id, new Map());
    }
    overrides
      .get(row.project_id)
      ?.set(Number(row.episode_number), normalizeEpisodeStage(row.stage));
    if (!assignees.has(row.project_id)) {
      assignees.set(row.project_id, new Map());
    }
    assignees
      .get(row.project_id)
      ?.set(Number(row.episode_number), String(row.assignee ?? ""));
    if (!startedDates.has(row.project_id)) {
      startedDates.set(row.project_id, new Map());
      endedDates.set(row.project_id, new Map());
    }
    startedDates
      .get(row.project_id)
      ?.set(Number(row.episode_number), String(row.production_started_at ?? ""));
    endedDates
      .get(row.project_id)
      ?.set(Number(row.episode_number), String(row.production_ended_at ?? ""));
  }

  return projects.map((project) => {
    const projectOverrides = overrides.get(String(project.id));
    const projectAssignees = assignees.get(String(project.id));
    const projectStartedDates = startedDates.get(String(project.id));
    const projectEndedDates = endedDates.get(String(project.id));
    const total = Number(project.totalEpisodes);
    return {
      ...project,
      episodeProgress: Array.from({ length: total }, (_, index) => {
        const episode = index + 1;
        return (
          projectOverrides?.get(episode) ??
          defaultEpisodeStage()
        );
      }),
      episodeOverrides: Array.from(projectOverrides?.keys() ?? []).sort(
        (a, b) => a - b,
      ),
      episodeAssignees: Array.from({ length: total }, (_, index) =>
        projectAssignees?.get(index + 1) ?? "",
      ),
      episodeProductionStartedAt: Array.from({ length: total }, (_, index) =>
        projectStartedDates?.get(index + 1) ?? "",
      ),
      episodeProductionEndedAt: Array.from({ length: total }, (_, index) =>
        projectEndedDates?.get(index + 1) ?? "",
      ),
    };
  });
}

async function findProject(id: string) {
  const row = await db()
    .prepare("SELECT * FROM projects WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  if (!row) return null;
  const [project] = await attachEpisodeProgress([mapProject(row)]);
  return project;
}

export async function GET() {
  try {
    await ensureDatabase();
    const result = await db()
      .prepare("SELECT * FROM projects ORDER BY sort_order ASC, updated_at DESC")
      .all<Record<string, unknown>>();
    const projects = await attachEpisodeProgress(
      result.results.map(mapProject),
    );
    return Response.json({ projects });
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
          id, name, code, tagline, project_leads, status, total_episodes, script_done,
          assets_done, production_done, delivered, accent, cover_image, visible_on_home,
          updated_at, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        payload.name,
        payload.code,
        payload.tagline,
        payload.projectLeads,
        payload.status,
        payload.totalEpisodes,
        payload.scriptDone,
        payload.assetsDone,
        payload.productionDone,
        payload.delivered,
        payload.accent,
        payload.coverImage,
        payload.visibleOnHome ? 1 : 0,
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
          name = ?, code = ?, tagline = ?, project_leads = ?, status = ?, total_episodes = ?,
          script_done = ?, assets_done = ?, production_done = ?, delivered = ?,
          accent = ?, cover_image = ?, visible_on_home = ?, updated_at = ?, sort_order = ?
        WHERE id = ?`,
      )
      .bind(
        payload.name,
        payload.code,
        payload.tagline,
        payload.projectLeads,
        payload.status,
        payload.totalEpisodes,
        payload.scriptDone,
        payload.assetsDone,
        payload.productionDone,
        payload.delivered,
        payload.accent,
        payload.coverImage,
        payload.visibleOnHome ? 1 : 0,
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
