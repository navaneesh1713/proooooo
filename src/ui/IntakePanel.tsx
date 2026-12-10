"use client";

import React, { useState } from "react";
import type { CategoryTag, ReportKind } from "@/server/models";

const CATEGORIES: CategoryTag[] = [
  "ID / Badge",
  "Electronics",
  "Wallet / Bag",
  "Keys / Access",
  "Books / Docs",
  "Personal",
];

interface IntakePanelProps {
  onSubmit: (payload: {
    kind: ReportKind;
    name: string;
    category: CategoryTag;
    details: string;
    zone: string;
    email: string;
    photoDataUrl?: string;
    hiddenProof?: string;
  }) => Promise<void>;
  busy: boolean;
}

export default function IntakePanel({ onSubmit, busy }: IntakePanelProps) {
  const [kind, setKind] = useState<ReportKind>("lost");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<CategoryTag>("Electronics");
  const [details, setDetails] = useState("");
  const [zone, setZone] = useState("");
  const [email, setEmail] = useState("");
  const [hiddenProof, setHiddenProof] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>();

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setPhotoDataUrl(undefined);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setPhotoDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit({
      kind,
      name,
      category,
      details,
      zone,
      email,
      photoDataUrl,
      hiddenProof: kind === "found" ? hiddenProof : undefined,
    });
    setName("");
    setDetails("");
    setZone("");
    setEmail("");
    setHiddenProof("");
    setPhotoDataUrl(undefined);
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      className="rounded-lg border border-slate-800 bg-slate-900/70 p-4"
    >
      <h2 className="text-sm font-semibold uppercase tracking-wider text-cyan-400">
        New Intake Report
      </h2>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {(["lost", "found"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            className={`rounded py-1.5 text-xs font-semibold uppercase transition ${
              kind === k
                ? k === "lost"
                  ? "bg-rose-600 text-white"
                  : "bg-emerald-600 text-white"
                : "bg-slate-800 text-slate-400 hover:bg-slate-700"
            }`}
          >
            {k} Item
          </button>
        ))}
      </div>

      <div className="mt-3 space-y-2.5">
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Item name (e.g. AirPods Pro)"
          className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
        />

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as CategoryTag)}
          className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <input
          type="text"
          required
          value={zone}
          onChange={(e) => setZone(e.target.value)}
          placeholder="Location / Zone (e.g. Gate 4)"
          className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
        />

        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Contact email"
          className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
        />

        <textarea
          required
          rows={2}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Description (color, brand, marks)..."
          className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
        />

        {kind === "found" && (
          <input
            type="text"
            value={hiddenProof}
            onChange={(e) => setHiddenProof(e.target.value)}
            placeholder="Private proof (hidden from claimant)"
            className="w-full rounded border border-amber-700/60 bg-slate-950 px-3 py-1.5 text-xs text-amber-200 placeholder-slate-500 focus:border-amber-500 focus:outline-none"
          />
        )}

        <div>
          <label className="block text-[11px] text-slate-400">
            Attach Photo (optional)
          </label>
          <input
            type="file"
            accept="image/*"
            onChange={handleFile}
            className="mt-1 w-full text-[11px] text-slate-400"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={busy}
        className="mt-3 w-full rounded bg-cyan-600 py-2 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50"
      >
        {busy ? "Processing..." : "Log Report & Scan"}
      </button>
    </form>
  );
}
