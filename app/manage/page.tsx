"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Project } from "../components/Dashboard";

const colors = [
  { label: "酸性青柠", value: "#d8ff5f" },
  { label: "数字蓝", value: "#64b5ff" },
  { label: "珊瑚红", value: "#ff755d" },
  { label: "电光紫", value: "#b69cff" },
];

const emptyProject: Project = {
  id: "",
  name: "未命名项目",
  code: "PROJECT / NEW",
  tagline: "填写一句项目状态说明。",
  status: "PRE-PRODUCTION",
  totalEpisodes: 12,
  scriptDone: 0,
  assetsDone: 0,
  productionDone: 0,
  delivered: 0,
  accent: "#d8ff5f",
  updatedAt: new Date().toISOString(),
  sortOrder: 99,
};

export default function ManagePage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState<Project>(emptyProject);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState("");

  async function refresh(preferredId?: string) {
    const response = await fetch("/api/projects", { cache: "no-store" });
    const data = (await response.json()) as { projects: Project[] };
    setProjects(data.projects);
    const nextId =
      preferredId && data.projects.some((item) => item.id === preferredId)
        ? preferredId
        : (data.projects[0]?.id ?? "");
    setSelectedId(nextId);
    setDraft(data.projects.find((item) => item.id === nextId) ?? emptyProject);
  }

  useEffect(() => {
    const initialLoad = window.setTimeout(() => refresh(), 0);
    return () => window.clearTimeout(initialLoad);
  }, []);

  function selectProject(project: Project) {
    setSelectedId(project.id);
    setDraft(project);
    setNote("");
  }

  function update<K extends keyof Project>(key: K, value: Project[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setNote("");
  }

  async function save() {
    setSaving(true);
    setNote("");
    const isNew = !draft.id;
    const response = await fetch("/api/projects", {
      method: isNew ? "POST" : "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(draft),
    });
    const data = (await response.json()) as { project?: Project; error?: string };
    if (!response.ok || !data.project) {
      setNote(data.error ?? "保存失败");
    } else {
      await refresh(data.project.id);
      setNote("已保存，前台将在几秒内同步");
    }
    setSaving(false);
  }

  async function remove() {
    if (!draft.id || projects.length <= 1) return;
    await fetch(`/api/projects?id=${encodeURIComponent(draft.id)}`, {
      method: "DELETE",
    });
    await refresh();
    setNote("项目已删除");
  }

  return (
    <main className="manage-shell">
      <div className="manage-wrap">
        <header className="manage-header">
          <div>
            <span className="manage-kicker">FRAMEFLOW / CONTROL ROOM</span>
            <h1>项目数据管理</h1>
          </div>
          <Link href="/" className="back-link">
            查看进度面板 ↗
          </Link>
        </header>

        <nav className="manage-tabs" aria-label="选择编辑项目">
          {projects.map((project) => (
            <button
              type="button"
              key={project.id}
              className={`manage-tab ${selectedId === project.id ? "active" : ""}`}
              onClick={() => selectProject(project)}
            >
              {project.name}
            </button>
          ))}
          <button
            type="button"
            className="add-project"
            onClick={() => {
              setSelectedId("");
              setDraft({ ...emptyProject });
              setNote("");
            }}
          >
            ＋ 新项目
          </button>
        </nav>

        <section className="editor">
          <div className="form-grid">
            <div className="field">
              <label htmlFor="name">项目名称</label>
              <input
                id="name"
                value={draft.name}
                onChange={(event) => update("name", event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="code">项目编号</label>
              <input
                id="code"
                value={draft.code}
                onChange={(event) => update("code", event.target.value)}
              />
            </div>
            <div className="field full">
              <label htmlFor="tagline">项目说明</label>
              <textarea
                id="tagline"
                value={draft.tagline}
                onChange={(event) => update("tagline", event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="status">当前状态</label>
              <input
                id="status"
                value={draft.status}
                onChange={(event) => update("status", event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="total">计划总集数</label>
              <input
                id="total"
                type="number"
                min="1"
                value={draft.totalEpisodes}
                onChange={(event) =>
                  update("totalEpisodes", Math.max(1, Number(event.target.value)))
                }
              />
            </div>
            <div className="field full">
              <label htmlFor="accent">项目主题色</label>
              <select
                id="accent"
                value={draft.accent}
                onChange={(event) => update("accent", event.target.value)}
              >
                {colors.map((color) => (
                  <option value={color.value} key={color.value}>
                    {color.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="progress-editor">
              {[
                ["scriptDone", "剧本完成"],
                ["assetsDone", "资产完成"],
                ["productionDone", "制作完成"],
                ["delivered", "交付集数"],
              ].map(([key, label]) => (
                <div className="number-card" key={key}>
                  <label htmlFor={key}>{label}</label>
                  <input
                    id={key}
                    type="number"
                    min="0"
                    max={draft.totalEpisodes}
                    value={draft[key as keyof Project] as number}
                    onChange={(event) =>
                      update(
                        key as keyof Project,
                        Math.max(
                          0,
                          Math.min(draft.totalEpisodes, Number(event.target.value)),
                        ) as never,
                      )
                    }
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="editor-actions">
            <button
              type="button"
              className="delete-button"
              disabled={!draft.id || projects.length <= 1}
              onClick={remove}
            >
              删除项目
            </button>
            <span className="save-note">{note}</span>
            <button
              type="button"
              className="save-button"
              disabled={saving || !draft.name.trim()}
              onClick={save}
            >
              {saving ? "保存中…" : "保存更新"}
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
