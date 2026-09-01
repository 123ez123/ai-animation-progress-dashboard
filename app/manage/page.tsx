"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type {
  EpisodeStage,
  Project,
} from "../components/Dashboard";

type ProgressKey =
  | "scriptDone"
  | "assetsDone"
  | "productionDone"
  | "delivered";

type ReorderDirection = "up" | "down" | "top" | "bottom";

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
  { value: "unmade", label: "未制作" },
  { value: "producing", label: "制作中" },
  { value: "revision", label: "返修中" },
  { value: "completed", label: "制作完成" },
  { value: "delivered", label: "已交付" },
];

function defaultEpisodeStage(): EpisodeStage {
  return "unmade";
}

function stageLabel(stage: EpisodeStage) {
  return episodeStages.find((item) => item.value === stage)?.label ?? "未制作";
}

function assigneeInitials(name: string) {
  return Array.from(name.trim()).slice(0, 2).join("");
}

function assigneeHue(name: string) {
  return Array.from(name).reduce(
    (total, character) => total + (character.codePointAt(0) ?? 0),
    0,
  ) % 360;
}

function chinaDate() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function productionDays(startedAt: string, endedAt: string) {
  if (!startedAt) return 0;
  const toUtc = (value: string) => {
    const [year, month, day] = value.split("-").map(Number);
    return Date.UTC(year, month - 1, day);
  };
  const start = toUtc(startedAt);
  const end = toUtc(endedAt || chinaDate());
  let days = 0;
  for (let cursor = start; cursor <= end; cursor += 86_400_000) {
    const weekday = new Date(cursor).getUTCDay();
    if (weekday !== 0 && weekday !== 6) days += 1;
  }
  return days;
}

type TeamMember = {
  id: string;
  name: string;
  role: "制作" | "资产" | "剪辑";
  target: number;
  actual: number;
  projectIds: string[];
};

type TeamProject = { id: string; name: string };

export function TeamManager({ editorPassword }: { editorPassword: string }) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [teamProjects, setTeamProjects] = useState<TeamProject[]>([]);
  const [name, setName] = useState("");
  const [role, setRole] = useState<TeamMember["role"]>("制作");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error" | "">("");
  const [savingMemberId, setSavingMemberId] = useState("");
  const [savedMemberId, setSavedMemberId] = useState("");

  function showMessage(text: string, tone: "success" | "error") {
    setMessage(text);
    setMessageTone(tone);
  }

  const load = useCallback(async () => {
    const response = await fetch(`/api/team?month=${month}`, { cache: "no-store" });
    if (!response.ok) throw new Error("读取制作人员失败");
    const data = (await response.json()) as { members: TeamMember[] };
    setMembers(data.members);
  }, [month]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      load().catch(() => setMembers([]));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    fetch("/api/projects", { cache: "no-store" })
      .then((response) => response.json() as Promise<{ projects: TeamProject[] }>)
      .then((data) => setTeamProjects(data.projects ?? []))
      .catch(() => setTeamProjects([]));
  }, []);

  function toggleMemberProject(memberId: string, projectId: string) {
    setMembers((current) => current.map((member) => {
      if (member.id !== memberId) return member;
      const selected = member.projectIds.includes(projectId);
      return {
        ...member,
        projectIds: selected
          ? member.projectIds.filter((id) => id !== projectId)
          : [...member.projectIds, projectId],
      };
    }));
  }

  async function addMember() {
    if (!name.trim()) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/team", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-team-editor-password": editorPassword,
        },
        body: JSON.stringify({ name: name.trim(), role }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "添加人员失败");
      setName("");
      await load();
      window.dispatchEvent(new Event("team-roster-updated"));
      showMessage("人员已添加", "success");
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "添加人员失败", "error");
    }
    setBusy(false);
  }

  async function saveMember(member: TeamMember) {
    setBusy(true);
    setSavingMemberId(member.id);
    setSavedMemberId("");
    setMessage("");
    try {
      const response = await fetch("/api/team", {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          "x-team-editor-password": editorPassword,
        },
        body: JSON.stringify({
          month,
          memberId: member.id,
          name: member.name,
          role: member.role,
          target: member.target,
          actual: member.actual,
          projectIds: member.projectIds,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "保存人员进度失败");
      await load();
      window.dispatchEvent(new Event("team-roster-updated"));
      setSavedMemberId(member.id);
      showMessage(`已保存：${member.name} · ${month}`, "success");
      window.setTimeout(() => {
        setSavedMemberId((current) => current === member.id ? "" : current);
      }, 1800);
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "保存人员进度失败", "error");
    }
    setSavingMemberId("");
    setBusy(false);
  }

  async function removeMember(member: TeamMember) {
    if (!window.confirm(`确定移除 ${member.name} 吗？历史月度数据也会一并删除。`)) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/team?id=${encodeURIComponent(member.id)}`, {
        method: "DELETE",
        headers: { "x-team-editor-password": editorPassword },
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "移除人员失败");
      await load();
      window.dispatchEvent(new Event("team-roster-updated"));
      showMessage(`已移除：${member.name}`, "success");
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "移除人员失败", "error");
    }
    setBusy(false);
  }

  return (
    <section className="team-manager">
      <div className="team-manager-heading">
        <div>
          <span className="section-kicker">人员与月度目标</span>
          <h2>制作人员名单</h2>
        </div>
        <div className="team-manager-heading-actions">
          {message ? <p className={`team-manager-message ${messageTone}`} role="status">{message}</p> : null}
          <label>
            统计月份
            <input type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
          </label>
        </div>
      </div>
      <div className="team-add-row">
        <input placeholder="输入姓名" value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") addMember(); }} />
        <select value={role} onChange={(event) => setRole(event.target.value as TeamMember["role"])}>
          <option value="制作">制作（分钟）</option>
          <option value="资产">资产（张数）</option>
          <option value="剪辑">剪辑（分钟）</option>
        </select>
        <button type="button" onClick={addMember} disabled={busy || !name.trim()}>添加人员</button>
      </div>
      <div className="team-manager-list">
        {members.map((member) => (
          <div className="team-manager-row" key={member.id}>
            <label className="team-member-name">
              姓名
              <input
                value={member.name}
                maxLength={30}
                onChange={(event) =>
                  setMembers((current) => current.map((item) =>
                    item.id === member.id ? { ...item, name: event.target.value } : item,
                  ))
                }
              />
            </label>
            <label className="team-member-role">
              类型
              <select
                value={member.role}
                onChange={(event) =>
                  setMembers((current) => current.map((item) =>
                    item.id === member.id
                      ? { ...item, role: event.target.value as TeamMember["role"] }
                      : item,
                  ))
                }
              >
                <option value="制作">制作（分钟）</option>
                <option value="资产">资产（张数）</option>
                <option value="剪辑">剪辑（分钟）</option>
              </select>
            </label>
            <label>目标<input type="number" min="0" step="0.5" value={member.target} onChange={(event) => setMembers((current) => current.map((item) => item.id === member.id ? { ...item, target: Number(event.target.value) } : item))} /></label>
            <label>实际<input type="number" min="0" step="0.5" value={member.actual} onChange={(event) => setMembers((current) => current.map((item) => item.id === member.id ? { ...item, actual: Number(event.target.value) } : item))} /></label>
            <button type="button" className={`team-save-button ${savedMemberId === member.id ? "is-saved" : ""}`} disabled={busy} onClick={() => saveMember(member)}>
              {savingMemberId === member.id ? "保存中…" : savedMemberId === member.id ? "已保存 ✓" : "保存"}
            </button>
            <button type="button" className="team-remove-button" disabled={busy} onClick={() => removeMember(member)}>移除</button>
            <div className="team-member-projects">
              <span>负责项目</span>
              {teamProjects.length ? teamProjects.map((project) => (
                <button
                  type="button"
                  key={project.id}
                  className={member.projectIds.includes(project.id) ? "active" : ""}
                  disabled={busy}
                  onClick={() => toggleMemberProject(member.id, project.id)}
                >
                  {project.name}
                </button>
              )) : <small>暂无可选择项目</small>}
            </div>
          </div>
        ))}
        {members.length === 0 ? <p className="team-manager-empty">还没有人员，请先添加名单。</p> : null}
      </div>
    </section>
  );
}

const emptyProject: Project = {
  id: "",
  name: "未命名项目",
  code: "项目 / 新建",
  tagline: "填写一句项目状态说明。",
  projectLeads: "",
  status: "前期筹备",
  totalEpisodes: 12,
  scriptDone: 0,
  assetsDone: 0,
  productionDone: 0,
  delivered: 0,
  accent: "#d98276",
  coverImage: "",
  visibleOnHome: true,
  updatedAt: new Date().toISOString(),
  sortOrder: 99,
};

export default function ManagePage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState<Project>(emptyProject);
  const [saving, setSaving] = useState(false);
  const [savingEpisode, setSavingEpisode] = useState(false);
  const [sorting, setSorting] = useState(false);
  const [selectedEpisode, setSelectedEpisode] = useState(1);
  const [assigneeInput, setAssigneeInput] = useState("");
  const [productionStartedInput, setProductionStartedInput] = useState("");
  const [productionEndedInput, setProductionEndedInput] = useState("");
  const [rosterNames, setRosterNames] = useState<string[]>([]);
  const [note, setNote] = useState("");

  async function refresh(preferredId?: string) {
    const response = await fetch("/api/projects", { cache: "no-store" });
    const data = (await response.json()) as { projects: Project[] };
    setProjects(data.projects);
    const nextId =
      preferredId && data.projects.some((item) => item.id === preferredId)
        ? preferredId
        : (data.projects[0]?.id ?? "");
    const nextProject = data.projects.find((item) => item.id === nextId);
    setSelectedId(nextId);
    setDraft(nextProject ?? emptyProject);
    setAssigneeInput(
      nextProject?.episodeAssignees?.[selectedEpisode - 1]?.trim() ?? "",
    );
    setProductionStartedInput(
      nextProject?.episodeProductionStartedAt?.[selectedEpisode - 1] ?? "",
    );
    setProductionEndedInput(
      nextProject?.episodeProductionEndedAt?.[selectedEpisode - 1] ?? "",
    );
    if (nextId) {
      window.history.replaceState(
        null,
        "",
        `/manage?project=${encodeURIComponent(nextId)}`,
      );
    }
  }

  useEffect(() => {
    const requestedId = new URLSearchParams(window.location.search).get(
      "project",
    );
    const initialLoad = window.setTimeout(
      () => refresh(requestedId ?? undefined),
      0,
    );
    return () => window.clearTimeout(initialLoad);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const refreshRoster = () => {
      fetch("/api/team", { cache: "no-store" })
        .then((response) => response.json() as Promise<{ members: Array<{ name: string }> }>)
        .then((data) => setRosterNames(data.members.map((member) => member.name)))
        .catch(() => setRosterNames([]));
    };
    const timer = window.setTimeout(refreshRoster, 0);
    window.addEventListener("team-roster-updated", refreshRoster);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("team-roster-updated", refreshRoster);
    };
  }, []);

  function selectProject(project: Project) {
    setSelectedId(project.id);
    setDraft(project);
    setSelectedEpisode(1);
    setAssigneeInput(project.episodeAssignees?.[0]?.trim() ?? "");
    setProductionStartedInput(project.episodeProductionStartedAt?.[0] ?? "");
    setProductionEndedInput(project.episodeProductionEndedAt?.[0] ?? "");
    window.history.replaceState(
      null,
      "",
      `/manage?project=${encodeURIComponent(project.id)}`,
    );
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

  async function saveEpisodeAssignee() {
    if (!draft.id) {
      setNote("新项目请先保存，再设置负责人");
      return;
    }
    setSavingEpisode(true);
    setNote(`正在保存第 ${selectedEpisode} 集负责人…`);
    try {
      const response = await fetch("/api/episodes", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectId: draft.id,
          episodeNumber: selectedEpisode,
          assignee: assigneeInput.trim(),
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "负责人保存失败");
      await refresh(draft.id);
      setNote(
        assigneeInput.trim()
          ? `第 ${selectedEpisode} 集负责人已设为“${assigneeInput.trim()}”`
          : `第 ${selectedEpisode} 集负责人已清除`,
      );
    } catch (error) {
      setNote(error instanceof Error ? error.message : "负责人保存失败");
    }
    setSavingEpisode(false);
  }

  async function saveEpisodeDates() {
    if (!draft.id) {
      setNote("新项目请先保存，再设置制作日期");
      return;
    }
    setSavingEpisode(true);
    setNote(`正在保存第 ${selectedEpisode} 集制作日期…`);
    try {
      const response = await fetch("/api/episodes", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectId: draft.id,
          episodeNumber: selectedEpisode,
          productionStartedAt: productionStartedInput,
          productionEndedAt: productionEndedInput,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "制作日期保存失败");
      await refresh(draft.id);
      setNote(
        productionStartedInput
          ? `第 ${selectedEpisode} 集制作日期已保存`
          : `第 ${selectedEpisode} 集制作日期已清除`,
      );
    } catch (error) {
      setNote(error instanceof Error ? error.message : "制作日期保存失败");
    }
    setSavingEpisode(false);
  }

  async function reorderProject(direction: ReorderDirection) {
    if (!draft.id) return;
    setSorting(true);
    setNote("正在调整项目顺序…");
    try {
      const response = await fetch("/api/projects/reorder", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ projectId: draft.id, direction }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "项目排序失败");
      await refresh(draft.id);
      setNote(`“${draft.name}”的显示顺序已更新`);
    } catch (error) {
      setNote(error instanceof Error ? error.message : "项目排序失败");
    }
    setSorting(false);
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
      setNote(`第 ${selectedEpisode} 集已恢复为默认“未制作”`);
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

  const selectedProjectIndex = projects.findIndex(
    (project) => project.id === draft.id,
  );
  const knownAssignees = Array.from(
    new Set([
      ...projects
        .flatMap((project) => project.episodeAssignees ?? [])
        .map((name) => name.trim())
        .filter(Boolean),
      ...rosterNames,
    ]),
  ).sort((a, b) => a.localeCompare(b, "zh-CN"));
  const selectedProductionDays = productionDays(
    productionStartedInput,
    productionEndedInput,
  );

  return (
    <main className="manage-shell">
      <div className="manage-wrap">
        <header className="manage-header">
          <div>
            <span className="manage-kicker">动画项目 · 数据管理</span>
            <h1>项目数据管理</h1>
          </div>
          <div className="team-page-links">
            <Link href="/team/manage" className="back-link">
              人员进度设置 ↗
            </Link>
            <Link
              href={selectedId ? `/?project=${encodeURIComponent(selectedId)}` : "/"}
              className="back-link"
            >
              查看进度面板 ↗
            </Link>
          </div>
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

        <div className="project-order-bar">
          <div>
            <span>项目排序</span>
            <b>{draft.id ? draft.name : "请先选择项目"}</b>
          </div>
          <div className="project-order-actions">
            <button
              type="button"
              disabled={sorting || selectedProjectIndex <= 0}
              onClick={() => reorderProject("top")}
            >
              置顶
            </button>
            <button
              type="button"
              disabled={sorting || selectedProjectIndex <= 0}
              onClick={() => reorderProject("up")}
            >
              前移
            </button>
            <button
              type="button"
              disabled={
                sorting ||
                selectedProjectIndex < 0 ||
                selectedProjectIndex >= projects.length - 1
              }
              onClick={() => reorderProject("down")}
            >
              后移
            </button>
            <button
              type="button"
              disabled={
                sorting ||
                selectedProjectIndex < 0 ||
                selectedProjectIndex >= projects.length - 1
              }
              onClick={() => reorderProject("bottom")}
            >
              置底
            </button>
          </div>
        </div>

        <section className="editor">
          <div className="editor-tip">
            <span>正在编辑：{draft.name}</span>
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
              <label htmlFor="project-leads">项目负责人</label>
              <input
                id="project-leads"
                maxLength={240}
                placeholder="例如：张三、李四、王五"
                value={draft.projectLeads}
                onChange={(event) => update("projectLeads", event.target.value)}
              />
              <small className="field-help">
                多人请用顿号、逗号或空格分隔，前台会完整显示在片名下方。
              </small>
            </div>
            <div className="field full">
              <label className="project-visibility" htmlFor="visible-on-home">
                <input
                  id="visible-on-home"
                  type="checkbox"
                  checked={draft.visibleOnHome}
                  onChange={(event) => update("visibleOnHome", event.target.checked)}
                />
                <span>在首页显示此项目</span>
              </label>
              <small className="field-help">关闭后项目仅在后台保留，首页项目列表不再显示。</small>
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
                    defaultEpisodeStage();
                  const assignee =
                    draft.episodeAssignees?.[index]?.trim() ?? "";
                  const productionStartedAt =
                    draft.episodeProductionStartedAt?.[index] ?? "";
                  const productionEndedAt =
                    draft.episodeProductionEndedAt?.[index] ?? "";
                  return (
                    <button
                      type="button"
                      key={episode}
                      className={`episode-edit-cell ${stage} ${
                        draft.episodeOverrides?.includes(episode)
                          ? "overridden"
                          : ""
                      } ${assignee ? "has-assignee" : ""} ${
                        selectedEpisode === episode ? "selected" : ""
                      }`}
                      title={
                        `${
                          draft.episodeOverrides?.includes(episode)
                            ? "该集已单独设置状态"
                            : "该集为默认“未制作”"
                        }${assignee ? ` · 负责人：${assignee}` : ""}${
                          productionStartedAt
                            ? ` · 已制作 ${productionDays(
                                productionStartedAt,
                                productionEndedAt,
                              )} 天`
                            : ""
                        }`
                      }
                      aria-pressed={selectedEpisode === episode}
                      onClick={() => {
                        setSelectedEpisode(episode);
                        setAssigneeInput(assignee);
                        setProductionStartedInput(productionStartedAt);
                        setProductionEndedInput(productionEndedAt);
                      }}
                    >
                      <b>第 {String(episode).padStart(2, "0")} 集</b>
                      <span>{stageLabel(stage)}</span>
                      {assignee ? (
                        <i
                          className="episode-assignee"
                          aria-label={`负责人：${assignee}`}
                          style={
                            {
                              "--assignee-hue": assigneeHue(assignee),
                            } as React.CSSProperties
                          }
                        >
                          {assigneeInitials(assignee)}
                        </i>
                      ) : null}
                    </button>
                  );
                })}
              </div>
              <div className="episode-status-panel">
                <strong>第 {String(selectedEpisode).padStart(2, "0")} 集</strong>
                <span className="episode-override-note">
                  {draft.episodeOverrides?.includes(selectedEpisode)
                    ? "已单独设置"
                    : "当前为默认状态"}
                </span>
                <div className="episode-status-options">
                  {episodeStages.map((stage) => {
                    const currentStage =
                      draft.episodeProgress?.[selectedEpisode - 1] ??
                      defaultEpisodeStage();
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
                  恢复默认未制作
                </button>
                <div className="episode-production-control">
                  <div className="episode-production-summary">
                    <span>制作周期</span>
                    <strong>
                      {productionStartedInput
                        ? productionEndedInput
                          ? `共制作 ${selectedProductionDays} 天`
                          : `制作第 ${selectedProductionDays} 天`
                        : "尚未开始计时"}
                    </strong>
                    <small>返修时间继续累计</small>
                  </div>
                  <label>
                    开始日期
                    <input
                      type="date"
                      value={productionStartedInput}
                      onChange={(event) =>
                        setProductionStartedInput(event.target.value)
                      }
                    />
                  </label>
                  <label>
                    结束日期
                    <input
                      type="date"
                      min={productionStartedInput || undefined}
                      value={productionEndedInput}
                      onChange={(event) =>
                        setProductionEndedInput(event.target.value)
                      }
                    />
                  </label>
                  <button
                    type="button"
                    disabled={savingEpisode || !draft.id}
                    onClick={saveEpisodeDates}
                  >
                    保存日期
                  </button>
                </div>
                <div className="episode-assignee-control">
                  <label htmlFor="episode-assignee">负责人</label>
                  <select
                    id="episode-assignee"
                    value={assigneeInput}
                    onChange={(event) => setAssigneeInput(event.target.value)}
                  >
                    <option value="">未指定负责人</option>
                    {knownAssignees.map((name) => (
                      <option value={name} key={name}>{name}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={savingEpisode || !draft.id}
                    onClick={saveEpisodeAssignee}
                  >
                    保存负责人
                  </button>
                </div>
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
              {saving ? "保存中…" : `保存“${draft.name}”修改`}
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
