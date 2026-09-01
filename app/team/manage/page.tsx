"use client";

import Link from "next/link";
import { TeamManager } from "../../manage/page";

export default function TeamManagePage() {
  return (
    <main className="manage-shell team-settings-shell">
      <div className="manage-wrap">
        <header className="manage-header">
          <div>
            <span className="manage-kicker">管理人员 · 验收填写</span>
            <h1>制作人员进度设置</h1>
          </div>
          <div className="team-page-links">
            <Link href="/team" className="back-link">查看人员进度 ↗</Link>
            <Link href="/" className="back-link">返回进度面板 ↗</Link>
          </div>
        </header>
        <p className="team-settings-intro">
          这里是独立的人员月度验收页面。填写的目标与实际完成量按全团队、跨项目汇总，不会改动项目总进度、分集状态或交付数据。
        </p>
        <TeamManager />
      </div>
    </main>
  );
}
