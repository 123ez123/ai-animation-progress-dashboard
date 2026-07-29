"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

export type Project = {
  id: string;
  name: string;
  code: string;
  tagline: string;
  status: string;
  totalEpisodes: number;
  scriptDone: number;
  assetsDone: number;
  productionDone: number;
  delivered: number;
  accent: string;
  updatedAt: string;
  sortOrder: number;
};

function clampProgress(value: number, total: number) {
  if (!total) return 0;
  return Math.max(0, Math.min(100, Math.round((value / total) * 100)));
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

export default function Dashboard() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState("");

  async function loadProjects(silent = false) {
    try {
      const response = await fetch("/api/projects", { cache: "no-store" });
      if (!response.ok) throw new Error("读取项目数据失败");
      const data = (await response.json()) as { projects: Project[] };
      setProjects(data.projects);
      setSelectedId((current) =>
        data.projects.some((project) => project.id === current)
          ? current
          : (data.projects[0]?.id ?? ""),
      );
      setError("");
    } catch (loadError) {
      if (!silent) {
        setError(loadError instanceof Error ? loadError.message : "加载失败");
      }
    }
  }

  useEffect(() => {
    const initialLoad = window.setTimeout(() => loadProjects(), 0);
    const timer = window.setInterval(() => loadProjects(true), 8000);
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

  const project = useMemo(
    () => projects.find((item) => item.id === selectedId) ?? projects[0],
    [projects, selectedId],
  );

  if (error) return <main className="error-state">{error}</main>;
  if (!project) return <main className="loading-state">正在载入制作进度…</main>;

  const overall = clampProgress(project.delivered, project.totalEpisodes);
  const stages = [
    { name: "剧本", value: project.scriptDone },
    { name: "资产", value: project.assetsDone },
    { name: "制作", value: project.productionDone },
    { name: "交付", value: project.delivered },
  ];

  return (
    <main
      className="dashboard-shell"
      style={{ "--accent": project.accent } as React.CSSProperties}
    >
      <header className="topbar">
        <div className="brand">
          <i className="brand-mark" aria-hidden="true" />
          <div>
            <b>FRAMEFLOW</b>
            <span>AI PRODUCTION</span>
          </div>
        </div>
        <div className="live-indicator">
          <i className="live-dot" />
          LIVE DATA
        </div>
      </header>

      <div className="content">
        <nav className="project-nav" aria-label="切换项目">
          {projects.map((item) => (
            <button
              className={`project-pill ${item.id === project.id ? "active" : ""}`}
              key={item.id}
              onClick={() => setSelectedId(item.id)}
              type="button"
            >
              {item.name}
            </button>
          ))}
        </nav>

        <section className="hero-grid" key={project.id}>
          <div>
            <div className="eyebrow">
              {project.status}
              <span className="project-code">{project.code}</span>
            </div>
            <h1 className="project-title">{project.name}</h1>
            <p className="project-tagline">{project.tagline}</p>

            <div className="hero-score">
              <div className="score-number">
                <AnimatedNumber value={overall} />
              </div>
              <div className="score-meta">
                <strong>% OVERALL</strong>
                <span>按已交付集数计算</span>
              </div>
            </div>
          </div>

          <div className="stages">
            {stages.map((stage, index) => {
              const percent = clampProgress(stage.value, project.totalEpisodes);
              return (
                <div className="stage-row" key={stage.name}>
                  <div className="stage-head">
                    <span className="stage-index">0{index + 1}</span>
                    <span className="stage-name">{stage.name}</span>
                    <span className="stage-count">
                      <b>{stage.value}</b> / {project.totalEpisodes} 集
                    </span>
                  </div>
                  <div className="track">
                    <div className="track-fill" style={{ width: `${percent}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="bottom-strip">
          <div className="stat">
            <span className="stat-label">CURRENT DELIVERY</span>
            <span className="stat-value">
              已交付 {project.delivered} 集 · 计划 {project.totalEpisodes} 集
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">IN PRODUCTION</span>
            <span className="stat-value">
              {Math.max(0, project.productionDone - project.delivered)} 集待交付
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">LAST UPDATE</span>
            <span className="stat-value">{formatUpdatedAt(project.updatedAt)}</span>
          </div>
        </section>

        <footer className="footer">
          <span>DATA REFRESHES EVERY 8 SECONDS</span>
          <Link href="/manage" className="manage-link">
            更新数据 →
          </Link>
        </footer>
      </div>
    </main>
  );
}
