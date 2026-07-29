"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type {
  EpisodeStage,
  Project,
} from "../components/Dashboard";

type ProgressKey =
  | "scriptDone"
  | "assetsDone"
  | "productionDone"
  | "delivered";

const colors = [
  { label: "暮光珊瑚", value: "#d98276" },
  { label: "琥珀金", value: "#d2a45f" },
  { label: "月影蓝", value: "#718aa6" },
  { label: "雾松绿", value: "#749489" },
  { label: "绛紫", value: "#8f708d" },
  { label: "酒红", value: "#9b5e68" },
  { label: "夜樱", value: "#b77a91" },
  { label: "海湾青", value: "#5f8f92" },
  { label: "赤陶", value: "#b8785c" },
  { label: "银灰蓝", value: "#8594a6" },
  { label: "森林墨绿", value: "#5f776b" },
  { label: "暖砂", value: "#bd9670" },
];

const progressFields: Array<{ key: ProgressKey; label: string }> = [
  { key: "scriptDone", label: "剧本完成" },
  { key: "assetsDone", label: "资产完成" },
  { key: "productionDone", label: "制作完成" },
  { key: "delivered", label: "交付集数" },
];

const episodeStages: Array<{
  value: EpisodeStage;
  label: string;
}> = [
  { value: "planned", label: "待开始" },
  { value: "script", label: "剧本完成" },
  { value: "assets", label: "资产完成" },
  { value: "production", label: "制作完成" },
  { value: "delivered", label: "已交付" },
];

function defaultEpisodeStage(project: Project, episode: number): EpisodeStage {
  if (episode <= project.delivered) return "delivered";
  if (episode <= project.productionDone) return "production";
  if (episode <= project.assetsDone) return "assets";
  if (episode <= project.scriptDone) return "script";
  return "planned";
}

function stageLabel(stage: EpisodeStage) {
  return episodeStages.find((item) => item.value === stage)?.label ?? "待开始";
}

const emptyProject: Project = {
  id: "",
  name: "未命名项目",
  code: "项目 / 新建",
  tagline: "填写一句项目状态说明。",
  status: "前期筹备",
  totalEpisodes: 12,
  scriptDone: 0,
  assetsDone: 0,
  productionDone: 0,
  delivered: 0,
  accent: "#d98276",
  coverImage: "",
  updatedAt: new Date().toISOString(),
  sortOrder: 99,
};

export default function ManagePage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState<Project>(emptyProject);
  const [saving, setSaving] = useState(false);
  const [savingEpisode, setSavingEpisode] = useState(false);
  const [selectedEpisode, setSelectedEpisode] = useState(1);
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
    setSelectedEpisode(1);
    setNote("");
  }

  function update<K extends keyof Project>(key: K, value: Project[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setNote("");
  }

  async function chooseCover(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setNote("请选择图片文件");
      return;
    }

    setNote("正在处理封面…");
    try {
      const source = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("图片读取失败"));
        reader.readAsDataURL(file);
      });
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error("图片格式无法识别"));
        element.src = source;
      });
      const maxWidth = 960;
      const maxHeight = 540;
      const scale = Math.min(1, maxWidth / image.width, maxHeight / image.height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("图片处理失败");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const coverImage = canvas.toDataURL("image/jpeg", 0.82);
      update("coverImage", coverImage);
      setNote("封面已就绪，请点击底部保存");
    } catch (error) {
      setNote(error instanceof Error ? error.message : "图片处理失败");
    }
  }

  async function persist(project: Project) {
    const response = await fetch("/api/projects", {
      method: project.id ? "PUT" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(project),
    });
    const data = (await response.json()) as { project?: Project; error?: string };
    if (!response.ok || !data.project) {
      throw new Error(data.error ?? "保存失败");
    }
    return data.project;
  }

  async function save() {
    setSaving(true);
    setNote("");
    try {
      const saved = await persist(draft);
      await refresh(saved.id);
      setNote("已保存，前台将在 3 秒内同步");
    } catch (error) {
      setNote(error instanceof Error ? error.message : "保存失败");
    }
    setSaving(false);
  }

  async function adjustProgress(key: ProgressKey, delta: number) {
    const value = Math.max(
      0,
      Math.min(draft.totalEpisodes, draft[key] + delta),
    );
    const next = { ...draft, [key]: value };
    setDraft(next);
    setNote(draft.id ? "自动保存中…" : "新项目请先保存");

    if (!draft.id) return;

    setSaving(true);
    try {
      const saved = await persist(next);
      setDraft(saved);
      setProjects((current) =>
        current.map((project) => (project.id === saved.id ? saved : project)),
      );
      setNote(`${progressFields.find((field) => field.key === key)?.label}已更新`);
    } catch (error) {
      setDraft(draft);
      setNote(error instanceof Error ? error.message : "保存失败");
    }
    setSaving(false);
  }

  async function saveEpisodeStage(stage: EpisodeStage) {
    if (!draft.id) {
      setNote("新项目请先保存，再设置分集状态");
      return;
    }
    setSavingEpisode(true);
    setNote(`正在保存第 ${selectedEpisode} 集状态…`);
    try {
      const response = await fetch("/api/episodes", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectId: draft.id,
          episodeNumber: selectedEpisode,
          stage,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "分集状态保存失败");
      await refresh(draft.id);
      setNote(`第 ${selectedEpisode} 集已设为“${stageLabel(stage)}”`);
    } catch (error) {
      setNote(error instanceof Error ? error.message : "分集状态保存失败");
    }
    setSavingEpisode(false);
  }

  async function resetEpisodeStage() {
    if (!draft.id) return;
    setSavingEpisode(true);
    setNote(`正在恢复第 ${selectedEpisode} 集…`);
    try {
      const query = new URLSearchParams({
        projectId: draft.id,
        episodeNumber: String(selectedEpisode),
      });
      const response = await fetch(`/api/episodes?${query}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "恢复失败");
      await refresh(draft.id);
      setNote(`第 ${selectedEpisode} 集已恢复为按上方数字自动判断`);
    } catch (error) {
      setNote(error instanceof Error ? error.message : "恢复失败");
    }
    setSavingEpisode(false);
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
            <span className="manage-kicker">动画项目 · 数据管理</span>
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
              setSelectedEpisode(1);
              setNote("");
            }}
          >
            ＋ 新项目
          </button>
        </nav>

        <section className="editor">
          <div className="editor-tip">
            <span>快捷更新</span>
            点击数字两侧的 − / ＋ 会立即保存，文字内容修改后请点击底部保存。
          </div>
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
            <div className="field full">
              <label htmlFor="cover">项目封面</label>
              <div className="cover-editor">
                <div className={`cover-preview ${draft.coverImage ? "has-image" : ""}`}>
                  {draft.coverImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={draft.coverImage} alt="项目封面预览" />
                  ) : (
                    <span>尚未上传封面</span>
                  )}
                </div>
                <div className="cover-controls">
                  <label className="cover-upload" htmlFor="cover">
                    选择封面图片
                  </label>
                  <input
                    id="cover"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(event) => chooseCover(event.target.files?.[0])}
                  />
                  {draft.coverImage ? (
                    <button
                      type="button"
                      className="cover-remove"
                      onClick={() => update("coverImage", "")}
                    >
                      移除封面
                    </button>
                  ) : null}
                  <p>建议使用 16:9 横图，图片会自动压缩，不影响原文件。</p>
                </div>
              </div>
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
                onChange={(event) => {
                  const total = Math.max(1, Number(event.target.value));
                  update("totalEpisodes", total);
                  setSelectedEpisode((current) => Math.min(current, total));
                }}
              />
            </div>
            <div className="field full">
              <label>项目主题色</label>
              <div className="color-options" role="radiogroup" aria-label="项目主题色">
                {colors.map((color) => (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={draft.accent === color.value}
                    className={`color-option ${draft.accent === color.value ? "active" : ""}`}
                    key={color.value}
                    onClick={() => update("accent", color.value)}
                    style={{ "--swatch": color.value } as React.CSSProperties}
                  >
                    <i aria-hidden="true" />
                    <span>{color.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="progress-editor">
              {progressFields.map(({ key, label }) => (
                <div className="number-card" key={key}>
                  <label htmlFor={key}>{label}</label>
                  <div className="number-stepper">
                    <button
                      type="button"
                      aria-label={`${label}减一`}
                      disabled={saving || draft[key] <= 0}
                      onClick={() => adjustProgress(key, -1)}
                    >
                      −
                    </button>
                    <input
                      id={key}
                      type="number"
                      min="0"
                      max={draft.totalEpisodes}
                      value={draft[key]}
                      onChange={(event) =>
                        update(
                          key,
                          Math.max(
                            0,
                            Math.min(
                              draft.totalEpisodes,
                              Number(event.target.value),
                            ),
                          ),
                        )
                      }
                    />
                    <button
                      type="button"
                      aria-label={`${label}加一`}
                      disabled={saving || draft[key] >= draft.totalEpisodes}
                      onClick={() => adjustProgress(key, 1)}
                    >
                      ＋
                    </button>
                  </div>
                  <span className="number-total">/ {draft.totalEpisodes} 集</span>
                </div>
              ))}
            </div>

            <div className="episode-progress-editor">
              <div className="episode-editor-header">
                <div>
                  <span>逐集状态调整</span>
                  <h2>选择需要单独修改的集数</h2>
                </div>
                <p>只保存你主动调整的单集，不会改动上方已经录入的四阶段数字。</p>
              </div>
              <div className="episode-edit-grid">
                {Array.from({ length: draft.totalEpisodes }, (_, index) => {
                  const episode = index + 1;
                  const stage =
                    draft.episodeProgress?.[index] ??
                    defaultEpisodeStage(draft, episode);
                  return (
                    <button
                      type="button"
                      key={episode}
                      className={`episode-edit-cell ${stage} ${
                        draft.episodeOverrides?.includes(episode)
                          ? "overridden"
                          : ""
                      } ${
                        selectedEpisode === episode ? "selected" : ""
                      }`}
                      title={
                        draft.episodeOverrides?.includes(episode)
                          ? "该集已单独设置状态"
                          : "该集按上方数字自动判断"
                      }
                      aria-pressed={selectedEpisode === episode}
                      onClick={() => setSelectedEpisode(episode)}
                    >
                      <b>第 {String(episode).padStart(2, "0")} 集</b>
                      <span>{stageLabel(stage)}</span>
                    </button>
                  );
                })}
              </div>
              <div className="episode-status-panel">
                <strong>第 {String(selectedEpisode).padStart(2, "0")} 集</strong>
                <span className="episode-override-note">
                  {draft.episodeOverrides?.includes(selectedEpisode)
                    ? "已单独设置"
                    : "当前为自动判断"}
                </span>
                <div className="episode-status-options">
                  {episodeStages.map((stage) => {
                    const currentStage =
                      draft.episodeProgress?.[selectedEpisode - 1] ??
                      defaultEpisodeStage(draft, selectedEpisode);
                    return (
                      <button
                        type="button"
                        key={stage.value}
                        className={`${stage.value} ${
                          currentStage === stage.value ? "active" : ""
                        }`}
                        disabled={savingEpisode || !draft.id}
                        onClick={() => saveEpisodeStage(stage.value)}
                      >
                        {stage.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className="episode-reset"
                  disabled={savingEpisode || !draft.id}
                  onClick={resetEpisodeStage}
                >
                  恢复自动判断
                </button>
              </div>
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
              {saving ? "保存中…" : "保存全部修改"}
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
