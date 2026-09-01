import { isCorrectEditorPassword } from "../editor-auth";

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as { password?: string };
    const password = String(payload.password ?? "");
    if (!(await isCorrectEditorPassword(password))) {
      return Response.json({ error: "编辑密码不正确" }, { status: 401 });
    }
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "验证失败" }, { status: 400 });
  }
}
