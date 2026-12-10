"use client";

import React, { useState } from "react";
import type { AgentMatch, BelongingRecord } from "@/server/models";

interface MatchCardProps {
  match: AgentMatch;
  lost: BelongingRecord;
  found: BelongingRecord;
  onClaim: (matchId: string, answers: string[]) => Promise<void>;
  claiming: boolean;
}

export default function MatchCard({
  match,
  lost,
  found,
  onClaim,
  claiming,
}: MatchCardProps) {
  const [answers, setAnswers] = useState<string[]>(() =>
    match.challengeQuestions.map(() => "")
  );

  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="rounded bg-cyan-500/20 px-2 py-0.5 font-mono text-xs font-bold text-cyan-300">
            {match.confidence}% MATCH
          </span>
          <span className="text-xs text-slate-400">
            {match.signals.join(" • ")}
          </span>
        </div>
        <span
          className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold uppercase ${
            match.status === "approved"
              ? "bg-emerald-500/20 text-emerald-300"
              : match.status === "declined"
              ? "bg-rose-500/20 text-rose-300"
              : "bg-amber-500/20 text-amber-300"
          }`}
        >
          {match.status.replace("_", " ")}
        </span>
      </div>

      <p className="mt-2.5 text-xs text-slate-300">{match.summary}</p>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded border border-rose-900/50 bg-slate-950/80 p-2.5">
          <div className="font-mono text-[10px] font-bold uppercase text-rose-400">
            LOST • {lost.id}
          </div>
          <div className="mt-0.5 text-sm font-semibold text-slate-100">
            {lost.name}
          </div>
          <p className="mt-1 text-xs text-slate-400">{lost.details}</p>
          <div className="mt-1.5 text-[11px] text-slate-500">{lost.zone}</div>
        </div>

        <div className="rounded border border-emerald-900/50 bg-slate-950/80 p-2.5">
          <div className="font-mono text-[10px] font-bold uppercase text-emerald-400">
            FOUND • {found.id}
          </div>
          <div className="mt-0.5 text-sm font-semibold text-slate-100">
            {found.name}
          </div>
          <p className="mt-1 text-xs text-slate-400">{found.details}</p>
          <div className="mt-1.5 text-[11px] text-slate-500">{found.zone}</div>
        </div>
      </div>

      {match.status === "approved" ? (
        <div className="mt-3 rounded border border-emerald-700/60 bg-emerald-950/40 p-3 text-xs text-emerald-200">
          <div className="font-semibold">
            Claim Approved — Token:{" "}
            <span className="font-mono text-emerald-300">
              {match.handoffToken}
            </span>
          </div>
          <p className="mt-1 text-emerald-300/80">{match.verdictNote}</p>
          <p className="mt-1">
            Pickup at <strong>{found.zone}</strong> ({found.email}).
          </p>
        </div>
      ) : (
        <div className="mt-3 rounded border border-slate-800 bg-slate-950/70 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Ownership Challenge
          </div>
          {match.verdictNote && (
            <p className="mt-1 text-xs text-rose-400">{match.verdictNote}</p>
          )}
          <div className="mt-2 space-y-2">
            {match.challengeQuestions.map((q, i) => (
              <div key={i}>
                <label className="block text-xs text-slate-300">
                  {i + 1}. {q}
                </label>
                <input
                  type="text"
                  value={answers[i] || ""}
                  onChange={(e) => {
                    const next = [...answers];
                    next[i] = e.target.value;
                    setAnswers(next);
                  }}
                  placeholder="Enter verification answer..."
                  className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
                />
              </div>
            ))}
          </div>
          <button
            type="button"
            disabled={claiming}
            onClick={() => onClaim(match.id, answers)}
            className="mt-2.5 rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {claiming ? "Verifying..." : "Submit Ownership Proof"}
          </button>
        </div>
      )}
    </div>
  );
}
