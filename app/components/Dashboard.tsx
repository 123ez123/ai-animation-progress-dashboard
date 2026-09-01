"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import ScheduleCalendar from "./ScheduleCalendar";

export type EpisodeStage =
  | "unmade"
  | "producing"
  | "revision"
  | "completed"
  | "delivered";

export type Project = {
  id: string;
  name: string;
  code: string;
  tagline: string;
  projectLeads: string;
  status: string;
  totalEpisodes: number;
  scriptDone: number;
  assetsDone: number;
  productionDone: number;
  delivered: number;
  accent: string;
  coverImage: string;
  visibleOnHome: boolean;
  episodeProgress?: EpisodeStage[];
  episodeOverrides?: number[];
  episodeAssignees?: string[];
  episodeProductionStartedAt?: string[];
  episodeProductionEndedAt?: string[];
  updatedAt: string;
  sortOrder: number;
};

type TeamMember = {
  id: string;
  name: string;
  role: "制作" | "资产" | "剪辑";
  projectIds: string[];
};

type StageKey = "scriptDone" | "assetsDone" | "productionDone" | "delivered";

function clampProgress(value: number, total: number) {
  if (!total) return 0;
  return Math.max(0, Math.min(100, Math.round((value / total) * 100)));
}

function weightedProgress(project: Project) {
  const total = project.totalEpisodes;
  return Math.round(
    clampProgress(project.scriptDone, total) * 0.15 +
      clampProgress(project.assetsDone, total) * 0.25 +
      clampProgress(project.productionDone, total) * 0.45 +
      clampProgress(project.delivered, total) * 0.15,
  );
}

function milestone(project: Project) {
  if (project.delivered >= project.totalEpisodes) {
    return "全部集数已经交付，项目顺利完成";
  }
  if (project.delivered === 0) {
    return project.productionDone > 0
      ? `${project.productionDone} 集已完成制作，等待首集交付`
      : "首集交付尚未开始";
  }

  const targets = [25, 50, 75, 100];
  const nextPercent =
    targets.find(
      (target) =>
        project.delivered <
        Math.max(1, Math.ceil((project.totalEpisodes * target) / 100)),
    ) ?? 100;
  const nextCount = Math.max(
    1,
    Math.ceil((project.totalEpisodes * nextPercent) / 100),
  );
  const remaining = Math.max(0, nextCount - project.delivered);
  return `已交付 ${project.delivered} 集，距离 ${nextPercent}% 节点还差 ${remaining} 集`;
}

function episodeState(project: Project, episode: number) {
  const explicitStage = project.episodeProgress?.[episode - 1];
  if (explicitStage) return explicitStage;
  return "unmade";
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

function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let frame = 0;
    const started = performance.now();
    const from = display;
    const run = (now: number) => {
      const t = Math.min(1, (now - started) / 650);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(from + (value - from) * eased));
      if (t < 1) frame = requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return display;
}

function formatUpdatedAt(value: string) {
  const date = new Date(value);
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function displayStatus(status: string) {
  const labels: Record<string, string> = {
    "IN PRODUCTION": "制作进行中",
    "ASSET BUILD": "资产制作中",
    "SCRIPT DEVELOPMENT": "剧本开发中",
    "PRE-PRODUCTION": "前期筹备",
  };
  return labels[status] ?? status;
}

export default function Dashboard() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState("");

  async function loadProjects(silent = false) {
    try {
      const [response, teamResponse] = await Promise.all([
        fetch("/api/projects", { cache: "no-store" }),
        fetch("/api/team", { cache: "no-store" }),
      ]);
      if (!response.ok) throw new Error("读取项目数据失败");
      const data = (await response.json()) as { projects: Project[] };
      if (teamResponse.ok) {
        const teamData = (await teamResponse.json()) as { members: TeamMember[] };
        setTeamMembers(teamData.members);
      } else {
        setTeamMembers([]);
      }
      setProjects(data.projects);
      const visibleProjects = data.projects.filter((project) => project.visibleOnHome);
      setSelectedId((current) => {
        if (visibleProjects.some((project) => project.id === current)) {
          return current;
        }
        const requestedId = new URLSearchParams(window.location.search).get(
          "project",
        );
        return visibleProjects.some((project) => project.id === requestedId)
          ? String(requestedId)
          : (visibleProjects[0]?.id ?? "");
      });
      setError("");
    } catch (loadError) {
      if (!silent) {
        setError(loadError instanceof Error ? loadError.message : "加载失败");
      }
    }
  }

  useEffect(() => {
    const initialLoad = window.setTimeout(() => loadProjects(), 0);
    const timer = window.setInterval(() => loadProjects(true), 3000);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") loadProjects(true);
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  const visibleProjects = useMemo(
    () => projects.filter((item) => item.visibleOnHome),
    [projects],
  );
  const project = useMemo(
    () => visibleProjects.find((item) => item.id === selectedId) ?? visibleProjects[0],
    [visibleProjects, selectedId],
  );

  if (error) return <main className="error-state">{error}</main>;
  if (!project) return <main className="loading-state">{projects.length ? "暂时没有显示中的项目" : "正在载入制作进度…"}</main>;

  const overall = weightedProgress(project);
  const deliveryProgress = clampProgress(
    project.delivered,
    project.totalEpisodes,
  );
  const stages: Array<{ name: string; value: number; key: StageKey }> = [
    { name: "剧本", value: project.scriptDone, key: "scriptDone" },
    { name: "资产", value: project.assetsDone, key: "assetsDone" },
    { name: "制作", value: project.productionDone, key: "productionDone" },
    { name: "交付", value: project.delivered, key: "delivered" },
  ];
  const visualNumber = project.code.split("/").at(-1)?.trim() || "01";
  const projectTeamMembers = teamMembers.filter((member) =>
    member.projectIds.includes(project.id),
  );

  return (
    <main
      className="dashboard-shell"
      style={{ "--accent": project.accent } as React.CSSProperties}
    >
      {project.coverImage ? (
        <div
          className="project-backdrop"
          key={`backdrop-${project.id}-${project.updatedAt}`}
          aria-hidden="true"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={project.coverImage} alt="" />
        </div>
      ) : null}
      <i className="update-scan" key={project.updatedAt} aria-hidden="true" />
      <header className="topbar">
        <div className="brand">
          <i className="brand-mark" aria-hidden="true" />
          <div>
            <b>AIGC制作进度台</b>
            <span>动画项目进度</span>
          </div>
        </div>
        <div className="live-indicator">
          <i className="live-dot" />
          实时更新
        </div>
      </header>

      <div className="content">
        <nav className="project-nav" aria-label="切换项目">
          {visibleProjects.map((item) => (
            <button
              className={`project-pill ${item.id === project.id ? "active" : ""}`}
              key={item.id}
              onClick={() => setSelectedId(item.id)}
              type="button"
            >
              {item.name}
            </button>
          ))}
          <Link href="/team" className="team-progress-trigger">
            制作人员进度
          </Link>
        </nav>

        <section
          className="hero-grid"
          key={`${project.id}-${project.updatedAt}`}
        >
          <div>
            <div className="eyebrow">
              {displayStatus(project.status)}
              <span className="project-code">项目编号 {visualNumber}</span>
            </div>
            <h1 className="project-title">{project.name}</h1>
            <p className="project-tagline">{project.tagline}</p>
            {projectTeamMembers.length > 0 ? (
              <div className="project-team">
                <span>制作人员：</span>
                {projectTeamMembers.map((member) => (
                  <i className={`project-team-member is-${member.role}`} key={member.id}>
                    <b>{member.name}</b>
                    <small>{member.role}</small>
                  </i>
                ))}
              </div>
            ) : null}

            <div className="hero-lower score-only">
              <div className="hero-score">
                <div className="score-number">
                  <AnimatedNumber value={overall} />
                  <span className="score-percent">%</span>
                </div>
                <div className="score-meta">
                  <strong>制作总进度</strong>
                  <span>四阶段加权制作进度</span>
                </div>
              </div>
            </div>
          </div>

          <div className="stages">
            {stages.map((stage, index) => {
              const percent = clampProgress(stage.value, project.totalEpisodes);
              return (
                <div className="stage-row" key={stage.key}>
                  <div className="stage-head">
                    <span className="stage-index">0{index + 1}</span>
                    <span className="stage-name">{stage.name}</span>
                    <span className="stage-count">
                      <b>{stage.value}</b> / {project.totalEpisodes} 集
                    </span>
                  </div>
                  <div className="track" title={`${percent}%`}>
                    <div
                      className="track-fill"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="episode-section">
          <div className="episode-header">
            <div>
              <span className="section-kicker">分集制作状态</span>
              <h2>集数生产矩阵</h2>
            </div>
            <p>{milestone(project)}</p>
          </div>
          <div className="episode-grid">
            {Array.from({ length: project.totalEpisodes }, (_, index) => {
              const episode = index + 1;
              const state = episodeState(project, episode);
              const assignee = project.episodeAssignees?.[index]?.trim() ?? "";
              const stateLabel =
                state === "delivered"
                  ? "已交付"
                  : state === "completed"
                    ? "制作完成"
                    : state === "revision"
                      ? "返修中"
                      : state === "producing"
                        ? "制作中"
                        : "未制作";
              return (
                <div
                  className={`episode-cell ${state}`}
                  key={episode}
                  style={{ animationDelay: `${Math.min(index * 28, 560)}ms` }}
                  title={`第 ${episode} 集 · ${stateLabel}${
                    assignee ? ` · 负责人：${assignee}` : ""
                  }`}
                >
                  <b>第 {String(episode).padStart(2, "0")} 集</b>
                  <span>{stateLabel}</span>
                  {assignee ? (
                    <i
                      className="episode-assignee"
                      title={`负责人：${assignee}`}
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
                </div>
              );
            })}
          </div>
          <div className="episode-legend">
            <span className="legend-unmade">未制作</span>
            <span className="legend-producing">制作中</span>
            <span className="legend-revision">返修中</span>
            <span className="legend-completed">制作完成</span>
            <span className="legend-delivered">已交付</span>
          </div>
        </section>

        <section className="bottom-strip">
          <div className="stat">
            <span className="stat-label">当前交付</span>
            <span className="stat-value">
              已交付 {project.delivered} 集 · 计划 {project.totalEpisodes} 集
              <small>{deliveryProgress}%</small>
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">等待交付</span>
            <span className="stat-value">
              {Math.max(0, project.productionDone - project.delivered)} 集待交付
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">最近更新</span>
            <span className="stat-value">{formatUpdatedAt(project.updatedAt)}</span>
          </div>
        </section>

        <ScheduleCalendar projects={projects} />

        <footer className="footer">
          <span>数据每 3 秒自动同步</span>
          <Link
            href={`/manage?project=${encodeURIComponent(project.id)}`}
            className="manage-link"
          >
            更新数据 →
          </Link>
        </footer>
      </div>
    </main>
  );
}
