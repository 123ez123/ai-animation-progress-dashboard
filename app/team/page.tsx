"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type TeamMember = {
  id: string;
  name: string;
  role: "制作" | "资产" | "平类" | "剪辑";
  target: number;
  actual: number;
};

export default function TeamPage() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const response = await fetch(`/api/team?month=${month}`, { cache: "no-store" });
    if (!response.ok) throw new Error("读取人员进度失败");
    const data = (await response.json()) as { members: TeamMember[] };
    setMembers(data.members);
    setLoading(false);
  }, [month]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      load().catch(() => setLoading(false));
    }, 0);
    const interval = window.setInterval(() => {
      load().catch(() => undefined);
    }, 3000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, [load]);

  return (
    <main className="manage-shell team-settings-shell">
      <div className="manage-wrap">
        <header className="manage-header">
          <div>
            <span className="manage-kicker">全团队 · 月度进度</span>
            <h1>制作人员进度</h1>
          </div>
          <div className="team-page-links">
            <Link href="/team/manage" className="back-link">管理人员填写 ↗</Link>
            <Link href="/" className="back-link">返回进度面板 ↗</Link>
          </div>
        </header>
        <section className="team-overview">
          <div className="team-overview-head">
            <div>
              <span className="section-kicker">跨项目工作量汇总</span>
              <h2>月度验收进度</h2>
            </div>
            <label className="team-month-picker">
              统计月份
              <input type="month" value={month} onChange={(event) => { setLoading(true); setMonth(event.target.value); }} />
            </label>
          </div>
          {loading ? <p className="team-progress-empty">正在同步人员进度…</p> : null}
          {!loading && members.length === 0 ? <p className="team-progress-empty">还没有人员数据，请由管理人员先填写名单和月度目标。</p> : null}
          <div className="team-overview-list">
            {members.map((member) => {
              const percent = member.target > 0 ? Math.min(100, Math.round((member.actual / member.target) * 100)) : 0;
              const unit = member.role === "资产" || member.role === "平类" ? "张" : "分钟";
              return (
                <article className={`team-overview-row ${member.role === "制作" ? "is-production" : member.role === "资产" ? "is-assets" : member.role === "平类" ? "is-graphics" : "is-editing"}`} key={member.id}>
                  <div className="team-progress-row-head">
                    <strong>{member.name}</strong>
                    <span className="team-role">{member.role}</span>
                    <b>{member.actual} / {member.target} {unit}</b>
                  </div>
                  <div className="team-progress-track"><i style={{ width: `${percent}%` }} /></div>
                  <small>本月完成 {percent}%</small>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
