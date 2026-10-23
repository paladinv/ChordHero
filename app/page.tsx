"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  PRACTICE_STATE_EVENT,
  buildDailyPracticePlan,
  emptyPracticePlatformState,
  ensureDailyPracticePlan,
  readPracticePlatformState,
  updatePracticePlatformState,
  type PracticePlatformState
} from "../lib/practicePlatform";

const workspaces = [
  { href: "/practice", title: "Practice", detail: "Trainer and right-hand sessions" },
  { href: "/song-library", title: "Songs", detail: "Browse, learn, and arrange songs" },
  { href: "/library", title: "Chords", detail: "Explore shapes and practice voicings" },
  { href: "/tools", title: "Tools", detail: "Profiles, access, and your data" }
];

export default function HomePage() {
  const [state, setState] = useState<PracticePlatformState>(() => emptyPracticePlatformState());

  useEffect(() => {
    ensureDailyPracticePlan();
    const refresh = () => setState(readPracticePlatformState());
    refresh();
    window.addEventListener(PRACTICE_STATE_EVENT, refresh);
    return () => window.removeEventListener(PRACTICE_STATE_EVENT, refresh);
  }, []);

  const today = buildDailyPracticePlan(state);
  const done = today.tasks.filter((task) => task.completedAt).length;
  const nextTask = today.tasks.find((task) => !task.completedAt) ?? today.tasks[0];
  const lastSession = state.events.at(-1);

  const toggleTask = (taskId: string) => {
    updatePracticePlatformState((current) => ({
      ...current,
      plans: current.plans.map((plan) => plan.date !== today.date ? plan : {
        ...plan,
        tasks: plan.tasks.map((task) => task.id !== taskId ? task : {
          ...task,
          completedAt: task.completedAt ? undefined : new Date().toISOString()
        })
      })
    }));
  };

  return (
    <main className="page today-dashboard">
      <section className="today-intro">
        <div>
          <span className="eyebrow">CHORD HERO · PRACTICE STUDIO</span>
          <h1>Make today count.</h1>
          <p>A clear next step for your guitar practice, with the tools close at hand.</p>
        </div>
        <div className="today-progress" aria-label={`${done} of ${today.tasks.length} practice steps complete`}>
          <span className="label">TODAY&apos;S PLAN</span>
          <strong>{done}<span> / {today.tasks.length}</span></strong>
          <small>steps complete</small>
        </div>
      </section>

      <section className="today-main-grid" aria-label="Today's practice">
        <div className="today-next-step">
          <span className="label">{done === today.tasks.length ? "READY WHEN YOU ARE" : "YOUR NEXT STEP"}</span>
          <h2>{done === today.tasks.length ? "Keep the momentum going" : nextTask.title}</h2>
          <p>{done === today.tasks.length ? "Your plan is complete. Choose another focused session." : nextTask.reason}</p>
          <div className="today-next-actions">
            <Link className="btn primary" href={done === today.tasks.length ? "/trainer" : nextTask.href}>
              {done === today.tasks.length ? "Start another session" : "Resume practice"}
            </Link>
            {lastSession ? <span>Last session · {lastSession.title}</span> : <span>Short sessions, saved on this device</span>}
          </div>
        </div>
        <div className="today-plan-list">
          <div className="today-section-heading"><h2>Today&apos;s plan</h2><span>{today.tasks.reduce((sum, task) => sum + task.minutes, 0)} min</span></div>
          {today.tasks.map((task) => <div className={`today-plan-row ${task.completedAt ? "is-complete" : ""}`} key={task.id}>
            <label><input type="checkbox" checked={Boolean(task.completedAt)} onChange={() => toggleTask(task.id)} /><span><strong>{task.title}</strong><small>{task.minutes} min · {task.area === "rightHand" ? "Right hand" : task.area === "chords" ? "Chords" : "Songs"}</small></span></label>
            <Link href={task.href} aria-label={`Start ${task.title}`}>Start <span aria-hidden="true">→</span></Link>
          </div>)}
        </div>
      </section>

      <section className="today-workspaces" aria-labelledby="workspace-heading">
        <div className="today-section-heading"><div><span className="eyebrow">YOUR WORKSPACES</span><h2 id="workspace-heading">Pick up where you want</h2></div></div>
        <div className="workspace-link-grid">
          {workspaces.map((workspace) => <Link href={workspace.href} className="workspace-link" key={workspace.href}>
            <span><strong>{workspace.title}</strong><small>{workspace.detail}</small></span>
            <span className="workspace-link-arrow" aria-hidden="true">→</span>
          </Link>)}
        </div>
      </section>
    </main>
  );
}
