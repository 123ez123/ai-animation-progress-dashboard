import { env } from "cloudflare:workers";

type EpisodeStage =
  | "unmade"
  | "producing"
  | "revision"
  | "completed"
  | "delivered";

type EpisodePayload = {
  projectId?: string;
  episodeNumber?: number;
  stage?: EpisodeStage;
  assignee?: string;
};

const schemaSql = `CREATE TABLE IF NOT EXISTS episode_progress (
  project_id TEXT NOT NULL,
  episode_number INTEGER NOT NULL,
  stage TEXT NOT NULL,
  assignee TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (project_id, episode_number)
)`;

const allowedStages = new Set<EpisodeStage>([
  "unmade",
  "producing",
  "revision",
  "completed",
  "delivered",
]);

function db() {
  const binding = env.DB;
  if (!binding) throw new Error("数据服务暂不可用");
  return binding;
}

async function ensureDatabase() {
  const binding = db();
  await binding.prepare(schemaSql).run();
  const columns = await binding
    .prepare("PRAGMA table_info(episode_progress)")
    .all<{ name: string }>();
  if (!columns.results.some((column) => column.name === "assignee")) {
    await binding
      .prepare(
        "ALTER TABLE episode_progress ADD COLUMN assignee TEXT NOT NULL DEFAULT ''",
      )
      .run();
  }
}

async function validateEpisode(projectId: string, episodeNumber: number) {
  const project = await db()
    .prepare("SELECT total_episodes FROM projects WHERE id = ?")
    .bind(projectId)
    .first<{ total_episodes: number }>();
  if (!project) throw new Error("项目不存在");
  if (
    !Number.isInteger(episodeNumber) ||
    episodeNumber < 1 ||
    episodeNumber > Number(project.total_episodes)
  ) {
    throw new Error("集数超出项目范围");
  }
}

export async function PUT(request: Request) {
  try {
    await ensureDatabase();
    const payload = (await request.json()) as EpisodePayload;
    const projectId = String(payload.projectId ?? "").trim();
    const episodeNumber = Number(payload.episodeNumber);
    const stage = payload.stage;
    const hasStage = stage !== undefined;
    const hasAssignee = Object.prototype.hasOwnProperty.call(payload, "assignee");
    if (
      !projectId ||
      (!hasStage && !hasAssignee) ||
      (hasStage && (!stage || !allowedStages.has(stage)))
    ) {
      return Response.json({ error: "分集状态参数不正确" }, { status: 400 });
    }
    await validateEpisode(projectId, episodeNumber);
    const assignee = String(payload.assignee ?? "").trim().slice(0, 20);
    const now = new Date().toISOString();

    if (hasStage && hasAssignee) {
      await db()
        .prepare(
          `INSERT INTO episode_progress (
            project_id, episode_number, stage, assignee, updated_at
          ) VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(project_id, episode_number) DO UPDATE SET
            stage = excluded.stage,
            assignee = excluded.assignee,
            updated_at = excluded.updated_at`,
        )
        .bind(projectId, episodeNumber, stage, assignee, now)
        .run();
    } else if (hasStage) {
      await db()
        .prepare(
          `INSERT INTO episode_progress (
            project_id, episode_number, stage, assignee, updated_at
          ) VALUES (?, ?, ?, '', ?)
          ON CONFLICT(project_id, episode_number) DO UPDATE SET
            stage = excluded.stage,
            updated_at = excluded.updated_at`,
        )
        .bind(projectId, episodeNumber, stage, now)
        .run();
    } else {
      await db()
        .prepare(
          `INSERT INTO episode_progress (
            project_id, episode_number, stage, assignee, updated_at
          ) VALUES (?, ?, 'unmade', ?, ?)
          ON CONFLICT(project_id, episode_number) DO UPDATE SET
            assignee = excluded.assignee,
            updated_at = excluded.updated_at`,
        )
        .bind(projectId, episodeNumber, assignee, now)
        .run();
    }
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "分集状态保存失败" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    await ensureDatabase();
    const url = new URL(request.url);
    const projectId = String(url.searchParams.get("projectId") ?? "").trim();
    const episodeNumber = Number(url.searchParams.get("episodeNumber"));
    if (!projectId) {
      return Response.json({ error: "缺少项目编号" }, { status: 400 });
    }
    await validateEpisode(projectId, episodeNumber);
    const existing = await db()
      .prepare(
        "SELECT assignee FROM episode_progress WHERE project_id = ? AND episode_number = ?",
      )
      .bind(projectId, episodeNumber)
      .first<{ assignee: string }>();
    if (String(existing?.assignee ?? "").trim()) {
      await db()
        .prepare(
          `UPDATE episode_progress
           SET stage = 'unmade', updated_at = ?
           WHERE project_id = ? AND episode_number = ?`,
        )
        .bind(new Date().toISOString(), projectId, episodeNumber)
        .run();
    } else {
      await db()
        .prepare(
          "DELETE FROM episode_progress WHERE project_id = ? AND episode_number = ?",
        )
        .bind(projectId, episodeNumber)
        .run();
    }
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "恢复默认状态失败" },
      { status: 500 },
    );
  }
}
