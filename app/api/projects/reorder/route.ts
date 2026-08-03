import { env } from "cloudflare:workers";

type ReorderDirection = "up" | "down" | "top" | "bottom";

type ReorderPayload = {
  projectId?: string;
  direction?: ReorderDirection;
};

const allowedDirections = new Set<ReorderDirection>([
  "up",
  "down",
  "top",
  "bottom",
]);

function db() {
  const binding = env.DB;
  if (!binding) throw new Error("数据服务暂不可用");
  return binding;
}

export async function PUT(request: Request) {
  try {
    const payload = (await request.json()) as ReorderPayload;
    const projectId = String(payload.projectId ?? "").trim();
    const direction = payload.direction;
    if (!projectId || !direction || !allowedDirections.has(direction)) {
      return Response.json({ error: "排序参数不正确" }, { status: 400 });
    }

    const result = await db()
      .prepare(
        "SELECT id FROM projects ORDER BY sort_order ASC, updated_at DESC",
      )
      .all<{ id: string }>();
    const orderedIds = result.results.map((row) => String(row.id));
    const currentIndex = orderedIds.indexOf(projectId);
    if (currentIndex < 0) {
      return Response.json({ error: "项目不存在" }, { status: 404 });
    }

    let targetIndex = currentIndex;
    if (direction === "up") targetIndex = Math.max(0, currentIndex - 1);
    if (direction === "down") {
      targetIndex = Math.min(orderedIds.length - 1, currentIndex + 1);
    }
    if (direction === "top") targetIndex = 0;
    if (direction === "bottom") targetIndex = orderedIds.length - 1;

    if (targetIndex !== currentIndex) {
      const [movedId] = orderedIds.splice(currentIndex, 1);
      orderedIds.splice(targetIndex, 0, movedId);
      await db().batch(
        orderedIds.map((id, index) =>
          db()
            .prepare("UPDATE projects SET sort_order = ? WHERE id = ?")
            .bind(index + 1, id),
        ),
      );
    }

    return Response.json({ ok: true, projectIds: orderedIds });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "排序失败" },
      { status: 500 },
    );
  }
}
