"use client";

import { useEffect, useMemo, useState } from "react";
import type { Project } from "./Dashboard";

type ScheduleEvent = {
  id: string;
  projectId: string | null;
  title: string;
  notes: string;
  startAt: string;
  reminderAt: string | null;
  status: "待开始" | "进行中" | "已完成";
  notifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type EventDraft = {
  id: string;
  projectId: string;
  title: string;
  notes: string;
  date: string;
  time: string;
  reminderMinutes: string;
  status: "待开始" | "进行中" | "已完成";
};

const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function dateKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function timeValue(date: Date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function defaultDraft(date = new Date()): EventDraft {
  const rounded = new Date(date);
  rounded.setHours(Math.max(9, rounded.getHours() + 1), 0, 0, 0);
  return {
    id: "",
    projectId: "",
    title: "",
    notes: "",
    date: dateKey(rounded),
    time: timeValue(rounded),
    reminderMinutes: "60",
    status: "待开始",
  };
}

function eventToDraft(event: ScheduleEvent): EventDraft {
  const start = new Date(event.startAt);
  let reminderMinutes = "-1";
  if (event.reminderAt) {
    reminderMinutes = String(
      Math.max(
        0,
        Math.round(
          (start.getTime() - new Date(event.reminderAt).getTime()) / 60000,
        ),
      ),
    );
  }
  return {
    id: event.id,
    projectId: event.projectId ?? "",
    title: event.title,
    notes: event.notes,
    date: dateKey(start),
    time: timeValue(start),
    reminderMinutes,
    status: event.status,
  };
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

function formatFullTime(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

export default function ScheduleCalendar({
  projects,
}: {
  projects: Project[];
}) {
  const [events, setEvents] = useState<ScheduleEvent[]>([]);
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [draft, setDraft] = useState<EventDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [currentTime, setCurrentTime] = useState(() => Date.now());

  async function loadEvents() {
    const response = await fetch("/api/schedule", { cache: "no-store" });
    const data = (await response.json()) as {
      events?: ScheduleEvent[];
      error?: string;
    };
    if (response.ok && data.events) {
      setEvents(data.events);
      setCurrentTime(Date.now());
    }
  }

  useEffect(() => {
    const initialLoad = window.setTimeout(() => loadEvents(), 0);
    const timer = window.setInterval(loadEvents, 10000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!draft) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDraft(null);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [draft]);

  const calendarDays = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const start = new Date(first);
    start.setDate(first.getDate() - first.getDay());
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return date;
    });
  }, [month]);

  const eventsByDay = useMemo(() => {
    const grouped = new Map<string, ScheduleEvent[]>();
    for (const event of events) {
      const key = dateKey(new Date(event.startAt));
      const list = grouped.get(key) ?? [];
      list.push(event);
      grouped.set(key, list);
    }
    return grouped;
  }, [events]);

  const today = dateKey(new Date());
  const todayEvents = eventsByDay.get(today) ?? [];
  const overdue = events.filter(
    (event) =>
      event.status !== "已完成" &&
      new Date(event.startAt).getTime() < currentTime,
  ).length;

  function projectFor(id: string | null) {
    return projects.find((project) => project.id === id);
  }

  function openNew(date: Date) {
    const next = new Date(date);
    next.setHours(10, 0, 0, 0);
    const nextDraft = defaultDraft(next);
    nextDraft.projectId = projects[0]?.id ?? "";
    setDraft(nextDraft);
    setMessage("");
  }

  async function saveEvent() {
    if (!draft?.title.trim()) {
      setMessage("请填写计划内容");
      return;
    }
    const start = new Date(`${draft.date}T${draft.time}:00`);
    const minutes = Number(draft.reminderMinutes);
    const reminderAt =
      minutes < 0
        ? null
        : new Date(start.getTime() - minutes * 60000).toISOString();
    setSaving(true);
    setMessage("");
    const response = await fetch("/api/schedule", {
      method: draft.id ? "PUT" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id: draft.id || undefined,
        projectId: draft.projectId || null,
        title: draft.title,
        notes: draft.notes,
        startAt: start.toISOString(),
        reminderAt,
        status: draft.status,
      }),
    });
    const data = (await response.json()) as {
      event?: ScheduleEvent;
      error?: string;
    };
    if (!response.ok || !data.event) {
      setMessage(data.error ?? "保存失败");
    } else {
      await loadEvents();
      setDraft(null);
    }
    setSaving(false);
  }

  async function deleteEvent() {
    if (!draft?.id) return;
    setSaving(true);
    await fetch(`/api/schedule?id=${encodeURIComponent(draft.id)}`, {
      method: "DELETE",
    });
    await loadEvents();
    setDraft(null);
    setSaving(false);
  }

  return (
    <section className="schedule-section">
      <header className="schedule-header">
        <div>
          <span className="section-kicker">项目推进计划</span>
          <h2>制作日历</h2>
          <p>
            今日 {todayEvents.length} 项计划
            {overdue > 0 ? ` · ${overdue} 项已逾期` : " · 暂无逾期"}
          </p>
        </div>
        <div className="calendar-actions">
          <button
            type="button"
            onClick={() =>
              setMonth(
                new Date(month.getFullYear(), month.getMonth() - 1, 1),
              )
            }
            aria-label="上个月"
          >
            ‹
          </button>
          <button
            type="button"
            className="month-label"
            onClick={() =>
              setMonth(
                new Date(new Date().getFullYear(), new Date().getMonth(), 1),
              )
            }
          >
            {month.getFullYear()} 年 {month.getMonth() + 1} 月
          </button>
          <button
            type="button"
            onClick={() =>
              setMonth(
                new Date(month.getFullYear(), month.getMonth() + 1, 1),
              )
            }
            aria-label="下个月"
          >
            ›
          </button>
          <button
            type="button"
            className="new-schedule-button"
            onClick={() => openNew(new Date())}
          >
            ＋ 新建计划
          </button>
        </div>
      </header>

      <div className="calendar-weekdays">
        {weekdays.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>

      <div className="calendar-grid">
        {calendarDays.map((date) => {
          const key = dateKey(date);
          const dayEvents = eventsByDay.get(key) ?? [];
          const outside = date.getMonth() !== month.getMonth();
          return (
            <div
              className={`calendar-day ${outside ? "outside" : ""} ${
                key === today ? "today" : ""
              }`}
              key={key}
            >
              <button
                type="button"
                className="day-add-button"
                onClick={() => openNew(date)}
                aria-label={`在 ${date.getMonth() + 1} 月 ${date.getDate()} 日添加计划`}
              >
                <span className="day-number">{date.getDate()}</span>
              </button>
              <div className="day-events">
                {dayEvents.slice(0, 3).map((event) => {
                  const project = projectFor(event.projectId);
                  return (
                    <button
                      type="button"
                      className={`calendar-event ${
                        event.status === "已完成" ? "completed" : ""
                      }`}
                      key={event.id}
                      style={
                        {
                          "--event-color": project?.accent ?? "#c49a6c",
                        } as React.CSSProperties
                      }
                      onClick={() => {
                        setDraft(eventToDraft(event));
                        setMessage("");
                      }}
                      title={`${formatFullTime(event.startAt)} · ${event.title}`}
                    >
                      <i />
                      <small>{formatTime(event.startAt)}</small>
                      {event.title}
                    </button>
                  );
                })}
                {dayEvents.length > 3 && (
                  <span className="more-events">
                    另有 {dayEvents.length - 3} 项
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <footer className="calendar-legend">
        {projects.map((project) => (
          <span key={project.id}>
            <i style={{ background: project.accent }} />
            {project.name}
          </span>
        ))}
        <em>点击日期即可添加计划</em>
      </footer>

      {draft && (
        <div
          className="schedule-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.currentTarget === event.target) setDraft(null);
          }}
        >
          <div
            className="schedule-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="schedule-modal-title"
          >
            <div className="schedule-modal-header">
              <div>
                <span>{draft.id ? "编辑推进计划" : "新建推进计划"}</span>
                <h3 id="schedule-modal-title">
                  {draft.id ? draft.title : "安排新的制作节点"}
                </h3>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setDraft(null)}
                aria-label="关闭"
              >
                ×
              </button>
            </div>

            <div className="schedule-form">
              <label className="schedule-field full">
                <span>计划内容</span>
                <input
                  autoFocus
                  value={draft.title}
                  placeholder="例如：完成第十集交付"
                  onChange={(event) =>
                    setDraft({ ...draft, title: event.target.value })
                  }
                />
              </label>
              <label className="schedule-field">
                <span>所属项目</span>
                <select
                  value={draft.projectId}
                  onChange={(event) =>
                    setDraft({ ...draft, projectId: event.target.value })
                  }
                >
                  <option value="">不指定项目</option>
                  {projects.map((project) => (
                    <option value={project.id} key={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="schedule-field">
                <span>推进状态</span>
                <select
                  value={draft.status}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      status: event.target.value as EventDraft["status"],
                    })
                  }
                >
                  <option value="待开始">待开始</option>
                  <option value="进行中">进行中</option>
                  <option value="已完成">已完成</option>
                </select>
              </label>
              <label className="schedule-field">
                <span>日期</span>
                <input
                  type="date"
                  value={draft.date}
                  onChange={(event) =>
                    setDraft({ ...draft, date: event.target.value })
                  }
                />
              </label>
              <label className="schedule-field">
                <span>时间</span>
                <input
                  type="time"
                  value={draft.time}
                  onChange={(event) =>
                    setDraft({ ...draft, time: event.target.value })
                  }
                />
              </label>
              <label className="schedule-field full">
                <span>提醒时间</span>
                <select
                  value={draft.reminderMinutes}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      reminderMinutes: event.target.value,
                    })
                  }
                >
                  <option value="-1">不提醒</option>
                  <option value="0">日程开始时</option>
                  <option value="15">提前 15 分钟</option>
                  <option value="60">提前 1 小时</option>
                  <option value="1440">提前 1 天</option>
                </select>
              </label>
              <label className="schedule-field full">
                <span>备注</span>
                <textarea
                  value={draft.notes}
                  placeholder="补充交付要求、检查事项或其他说明"
                  onChange={(event) =>
                    setDraft({ ...draft, notes: event.target.value })
                  }
                />
              </label>
            </div>

            <div className="schedule-modal-actions">
              {draft.id ? (
                <button
                  type="button"
                  className="schedule-delete"
                  disabled={saving}
                  onClick={deleteEvent}
                >
                  删除计划
                </button>
              ) : (
                <span />
              )}
              <span className="schedule-message">{message}</span>
              <button
                type="button"
                className="schedule-save"
                disabled={saving}
                onClick={saveEvent}
              >
                {saving ? "保存中…" : "保存计划"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
