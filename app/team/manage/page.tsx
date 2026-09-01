"use client";

import Link from "next/link";
import { useState } from "react";
import { TeamManager } from "../../manage/page";

export default function TeamManagePage() {
  const [password, setPassword] = useState("");
  const [verified, setVerified] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");

  async function unlock() {
    if (!password) return;
    setChecking(true);
    setError("");
    try {
      const response = await fetch("/api/team/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "验证失败");
      setVerified(true);
    } catch (unlockError) {
      setError(unlockError instanceof Error ? unlockError.message : "验证失败");
    }
    setChecking(false);
  }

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
        {verified ? (
          <>
            <p className="team-settings-intro">
              这里是独立的人员月度验收页面。填写的目标与实际完成量按全团队、跨项目汇总；也可以给人员勾选负责项目，首页会自动展示对应人员，不会改动项目总进度、分集状态或交付数据。
            </p>
            <TeamManager editorPassword={password} />
          </>
        ) : (
          <section className="team-password-gate">
            <span className="section-kicker">需要管理权限</span>
            <h2>输入编辑密码</h2>
            <p>验证通过后，才可以修改人员、月度目标与验收完成量。</p>
            <div>
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                placeholder="请输入编辑密码"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") unlock();
                }}
              />
              <button type="button" disabled={checking || !password} onClick={unlock}>
                {checking ? "验证中…" : "进入编辑"}
              </button>
            </div>
            {error ? <small>{error}</small> : null}
          </section>
        )}
      </div>
    </main>
  );
}
