"use client";

import React, { useEffect, useState } from "react";
import type {
  AgentMatch,
  BelongingRecord,
  CategoryTag,
  PipelineEvent,
  ReportKind,
} from "@/server/models";
import IntakePanel from "./IntakePanel";
import MatchCard from "./MatchCard";

interface Snapshot {
  records: BelongingRecord[];
  matches: AgentMatch[];
  events: PipelineEvent[];
  engine: "gemini" | "heuristic";
}

export default function CommandCenter() {
  const [data, setData] = useState<Snapshot>({
    records: [],
    matches: [],
    events: [],
    engine: "heuristic",
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const callAgent = async (action: string, payload?: unknown) => {
    setBusy(true);
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, payload }),
      });
      const json = await res.json();
      if (res.ok) setData(json);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/api/agent", { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => {
        if (active) setData(json);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleIntake = async (payload: {
    kind: ReportKind;
    name: string;
    category: CategoryTag;
    details: string;
    zone: string;
    email: string;
    photoDataUrl?: string;
    hiddenProof?: string;
  }) => {
    await callAgent("submit", payload);
    await callAgent("scan");
  };

  const lostRecords = data.records.filter((r) => r.kind === "lost");
  const foundRecords = data.records.filter((r) => r.kind === "found");
  const findRecord = (id: string) => data.records.find((r) => r.id === id);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Bar */}
      <header className="border-b border-slate-800 bg-slate-900/60 px-6 py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="font-mono text-lg font-bold tracking-tight text-cyan-400">
              RECOVER//AI
            </span>
            <span className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
              {data.engine === "gemini" ? "GEMINI_MULTIMODAL" : "HEURISTIC_ENGINE"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => callAgent("scan")}
              className="rounded bg-cyan-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50"
            >
              {busy ? "Scanning..." : "Run Agent Scan"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => callAgent("reset")}
              className="rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
            >
              Reset
            </button>
          </div>
        </div>
      </header>

      {/* Split-Screen Workspace */}
      <div className="mx-auto grid max-w-7xl gap-6 px-6 py-6 lg:grid-cols-12">
        {/* Left Sidebar: Intake + Live Agent Event Stream */}
        <aside className="space-y-5 lg:col-span-4">
          <IntakePanel onSubmit={handleIntake} busy={busy} />

          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Agent Pipeline Log
            </h2>
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
              {data.events.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded border border-slate-800 bg-slate-950/80 p-2.5 text-xs"
                >
                  <span className="mr-2 font-mono text-[10px] font-bold text-cyan-400">
                    [{ev.stage}]
                  </span>
                  <span className="text-slate-300">{ev.text}</span>
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* Right Main Area: Matches + Lost/Found Columns */}
        <main className="space-y-6 lg:col-span-8">
          {loading ? (
            <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
              Initializing Agent Command Center...
            </div>
          ) : (
            <>
              {/* Active Matches */}
              <section>
                <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
                  Autonomous Matches ({data.matches.length})
                </h2>
                {data.matches.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-800 bg-slate-900/40 p-6 text-center text-xs text-slate-400">
                    No matches yet. Click <strong>Run Agent Scan</strong> to pair lost and found reports.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {data.matches.map((m) => {
                      const lost = findRecord(m.lostId);
                      const found = findRecord(m.foundId);
                      if (!lost || !found) return null;
                      return (
                        <MatchCard
                          key={m.id}
                          match={m}
                          lost={lost}
                          found={found}
                          claiming={busy}
                          onClaim={(matchId, answers) =>
                            callAgent("claim", { matchId, answers })
                          }
                        />
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Two-Column Lost vs Found Board */}
              <section className="grid gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
                  <h3 className="mb-3 font-mono text-xs font-bold uppercase text-rose-400">
                    Lost Reports ({lostRecords.length})
                  </h3>
                  <div className="space-y-2.5">
                    {lostRecords.map((r) => (
                      <div
                        key={r.id}
                        className="rounded border border-slate-800 bg-slate-950/80 p-3"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-mono text-slate-500">{r.id}</span>
                          <span className="uppercase text-slate-400">{r.state}</span>
                        </div>
                        <div className="mt-1 text-sm font-medium text-slate-100">
                          {r.name}
                        </div>
                        <p className="mt-1 text-xs text-slate-400">{r.details}</p>
                        <div className="mt-1.5 text-[11px] text-slate-500">{r.zone}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
                  <h3 className="mb-3 font-mono text-xs font-bold uppercase text-emerald-400">
                    Found Reports ({foundRecords.length})
                  </h3>
                  <div className="space-y-2.5">
                    {foundRecords.map((r) => (
                      <div
                        key={r.id}
                        className="rounded border border-slate-800 bg-slate-950/80 p-3"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-mono text-slate-500">{r.id}</span>
                          <span className="uppercase text-slate-400">{r.state}</span>
                        </div>
                        <div className="mt-1 text-sm font-medium text-slate-100">
                          {r.name}
                        </div>
                        <p className="mt-1 text-xs text-slate-400">{r.details}</p>
                        <div className="mt-1.5 text-[11px] text-slate-500">{r.zone}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
