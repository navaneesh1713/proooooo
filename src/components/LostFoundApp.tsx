"use client";

import React, { useCallback, useEffect, useState } from "react";
import type {
  ItemCategory,
  ItemType,
  MatchCandidate,
  NotificationLog,
  ReportItem,
} from "@/lib/types";

type PublicItem = Omit<ReportItem, "secretDetail"> & {
  hasSecretDetail?: boolean;
};

type TabKey = "matches" | "report" | "browse" | "notifications";

const CATEGORIES: ItemCategory[] = [
  "ID Card",
  "Electronics",
  "Wallet",
  "Book",
  "Accessory",
  "Other",
];

function formatTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function LostFoundApp() {
  const [activeTab, setActiveTab] = useState<TabKey>("matches");
  const [items, setItems] = useState<PublicItem[]>([]);
  const [matches, setMatches] = useState<MatchCandidate[]>([]);
  const [notifications, setNotifications] = useState<NotificationLog[]>([]);
  const [aiMode, setAiMode] = useState<"gemini" | "heuristic">("heuristic");
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [runningMatch, setRunningMatch] = useState(false);

  // Report form state
  const [type, setType] = useState<ItemType>("lost");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ItemCategory>("Electronics");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [timestamp, setTimestamp] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [secretDetail, setSecretDetail] = useState("");
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  // Browse filter
  const [browseFilter, setBrowseFilter] = useState<"all" | "lost" | "found">(
    "all"
  );

  // Verification answers keyed by matchId
  const [answersByMatch, setAnswersByMatch] = useState<
    Record<string, string[]>
  >({});
  const [verifyingMatchId, setVerifyingMatchId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/items", { cache: "no-store" });
      const data = await res.json();
      setItems(data.items || []);
      setMatches(data.matches || []);
      setNotifications(data.notifications || []);
      setAiMode(data.aiMode || "heuristic");
    } catch {
      setStatusMessage("Failed to load data from backend.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/items", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setTimestamp((prev) => prev || new Date().toISOString().slice(0, 16));
        setItems(data.items || []);
        setMatches(data.matches || []);
        setNotifications(data.notifications || []);
        setAiMode(data.aiMode || "heuristic");
      })
      .catch(() => {
        if (active) setStatusMessage("Failed to load data from backend.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setImageDataUrl(undefined);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusMessage(null);

    try {
      const res = await fetch("/api/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          title,
          category,
          description,
          location,
          timestamp,
          contactEmail,
          secretDetail: type === "found" ? secretDetail : undefined,
          imageDataUrl,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setStatusMessage(data.error || "Could not submit report.");
        return;
      }

      // Reset form
      setTitle("");
      setDescription("");
      setLocation("");
      setContactEmail("");
      setSecretDetail("");
      setImageDataUrl(undefined);

      // Automatically trigger Matching Agent after new report
      await fetch("/api/match", { method: "POST" });
      await loadData();
      setStatusMessage(
        `${type === "lost" ? "Lost" : "Found"} report submitted and analyzed by the AI agent.`
      );
      setActiveTab("matches");
    } catch {
      setStatusMessage("Network error while submitting report.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunMatching = async () => {
    setRunningMatch(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/match", { method: "POST" });
      const data = await res.json();
      await loadData();
      setStatusMessage(
        data.newMatchesCount > 0
          ? `Matching Agent found ${data.newMatchesCount} new potential match(es).`
          : "Matching Agent finished. No new pairs above threshold."
      );
      setActiveTab("matches");
    } catch {
      setStatusMessage("Error running matching agent.");
    } finally {
      setRunningMatch(false);
    }
  };

  const handleVerify = async (match: MatchCandidate) => {
    setVerifyingMatchId(match.id);
    setStatusMessage(null);
    const answers =
      answersByMatch[match.id] ||
      match.verificationQuestions.map(() => "");

    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId: match.id, answers }),
      });
      const data = await res.json();
      await loadData();
      setStatusMessage(
        data.verified
          ? `Ownership verified! Recovery code: ${data.match?.recoveryCode}`
          : `Verification failed: ${data.explanation}`
      );
    } catch {
      setStatusMessage("Error during verification.");
    } finally {
      setVerifyingMatchId(null);
    }
  };

  const handleResetDemo = async () => {
    await fetch("/api/reset", { method: "POST" });
    setAnswersByMatch({});
    await loadData();
    setStatusMessage("Demo data reset to initial state.");
  };

  const findItem = (id: string) => items.find((i) => i.id === id);

  const filteredItems = items.filter((i) =>
    browseFilter === "all" ? true : i.type === browseFilter
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-neutral-200 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
              Lost &amp; Found AI
            </h1>
            <span
              className={`rounded border px-2 py-0.5 text-xs font-medium ${
                aiMode === "gemini"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-neutral-300 bg-neutral-100 text-neutral-700"
              }`}
            >
              {aiMode === "gemini" ? "Gemini AI Active" : "Heuristic AI Mode"}
            </span>
          </div>
          <p className="mt-1 text-sm text-neutral-600">
            Autonomous matching, ownership verification, and recovery workflow.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRunMatching}
            disabled={runningMatch}
            className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            {runningMatch ? "Running Agent..." : "Run AI Matching Agent"}
          </button>
          <button
            type="button"
            onClick={handleResetDemo}
            className="rounded border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-100"
          >
            Reset Demo
          </button>
        </div>
      </header>

      {/* Agentic Workflow Summary */}
      <div className="mt-5 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        {[
          { step: "1. Intake Agent", desc: "Analyzes text, image & tags" },
          { step: "2. Matching Agent", desc: "Scores lost vs found pairs" },
          { step: "3. Verification Agent", desc: "Asks & checks ownership Qs" },
          { step: "4. Recovery Handoff", desc: "Notifies & issues claim code" },
        ].map((s) => (
          <div
            key={s.step}
            className="rounded border border-neutral-200 bg-white p-2.5"
          >
            <div className="font-semibold text-neutral-900">{s.step}</div>
            <div className="mt-0.5 text-neutral-500">{s.desc}</div>
          </div>
        ))}
      </div>

      {/* Status Banner */}
      {statusMessage && (
        <div className="mt-4 flex items-center justify-between rounded border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-800">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="ml-4 text-xs text-neutral-500 hover:text-neutral-900"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <nav className="mt-6 flex flex-wrap gap-2 border-b border-neutral-200 pb-3">
        {(
          [
            { key: "matches", label: `AI Matches (${matches.length})` },
            { key: "report", label: "+ Report Lost / Found" },
            { key: "browse", label: `All Reports (${items.length})` },
            {
              key: "notifications",
              label: `Notifications (${notifications.length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`rounded px-3 py-1.5 text-sm font-medium ${
              activeTab === tab.key
                ? "bg-neutral-900 text-white"
                : "bg-white text-neutral-700 border border-neutral-200 hover:bg-neutral-100"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* Main Content */}
      <main className="mt-6">
        {loading ? (
          <div className="rounded border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
            Loading Lost &amp; Found records...
          </div>
        ) : (
          <>
            {/* TAB 1: AI MATCHES & VERIFICATION */}
            {activeTab === "matches" && (
              <div className="space-y-4">
                {matches.length === 0 ? (
                  <div className="rounded border border-neutral-200 bg-white p-8 text-center">
                    <p className="text-sm text-neutral-600">
                      No matches computed yet. Click{" "}
                      <strong>Run AI Matching Agent</strong> above to scan the{" "}
                      {items.length} active reports.
                    </p>
                  </div>
                ) : (
                  matches.map((match) => {
                    const lost = findItem(match.lostItemId);
                    const found = findItem(match.foundItemId);
                    if (!lost || !found) return null;

                    const answers =
                      answersByMatch[match.id] ||
                      match.verificationQuestions.map(() => "");

                    return (
                      <div
                        key={match.id}
                        className="rounded border border-neutral-200 bg-white p-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-3">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-neutral-900 px-2.5 py-0.5 text-xs font-semibold text-white">
                              {match.score}% Match
                            </span>
                            <span className="text-xs text-neutral-500">
                              {match.matchedSignals.join(" • ")}
                            </span>
                          </div>
                          <span
                            className={`rounded border px-2 py-0.5 text-xs font-medium ${
                              match.verificationStatus === "verified"
                                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                : match.verificationStatus === "rejected"
                                ? "border-red-300 bg-red-50 text-red-800"
                                : "border-amber-300 bg-amber-50 text-amber-800"
                            }`}
                          >
                            {match.verificationStatus === "verified"
                              ? "Verified & Recovered"
                              : match.verificationStatus === "rejected"
                              ? "Needs Better Proof"
                              : "Awaiting Verification"}
                          </span>
                        </div>

                        <p className="mt-3 text-sm text-neutral-700">
                          <strong>AI Reasoning:</strong> {match.reasoning}
                        </p>

                        {/* Side-by-side comparison */}
                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                          <div className="rounded border border-neutral-200 bg-neutral-50 p-3">
                            <div className="text-xs font-semibold uppercase text-red-700">
                              Lost Report
                            </div>
                            <div className="mt-1 font-medium text-neutral-900">
                              {lost.title}
                            </div>
                            <p className="mt-1 text-xs text-neutral-600">
                              {lost.description}
                            </p>
                            <div className="mt-2 text-xs text-neutral-500">
                              Location: {lost.location} •{" "}
                              {formatTime(lost.timestamp)}
                            </div>
                            {lost.imageDataUrl && (
                              <img
                                src={lost.imageDataUrl}
                                alt={lost.title}
                                className="mt-2 h-24 w-24 rounded border border-neutral-200 object-cover"
                              />
                            )}
                          </div>

                          <div className="rounded border border-neutral-200 bg-neutral-50 p-3">
                            <div className="text-xs font-semibold uppercase text-emerald-700">
                              Found Report
                            </div>
                            <div className="mt-1 font-medium text-neutral-900">
                              {found.title}
                            </div>
                            <p className="mt-1 text-xs text-neutral-600">
                              {found.description}
                            </p>
                            <div className="mt-2 text-xs text-neutral-500">
                              Location: {found.location} •{" "}
                              {formatTime(found.timestamp)}
                            </div>
                            {found.imageDataUrl && (
                              <img
                                src={found.imageDataUrl}
                                alt={found.title}
                                className="mt-2 h-24 w-24 rounded border border-neutral-200 object-cover"
                              />
                            )}
                          </div>
                        </div>

                        {/* Verification / Recovery Section */}
                        {match.verificationStatus === "verified" ? (
                          <div className="mt-4 rounded border border-emerald-300 bg-emerald-50 p-3.5 text-sm text-emerald-900">
                            <div className="font-semibold">
                              Ownership Verified — Recovery Code:{" "}
                              <span className="font-mono">
                                {match.recoveryCode}
                              </span>
                            </div>
                            <p className="mt-1 text-xs">
                              {match.verificationExplanation}
                            </p>
                            <p className="mt-1 text-xs">
                              Coordinate pickup at{" "}
                              <strong>{found.location}</strong> or email{" "}
                              <strong>{found.contactEmail}</strong>.
                            </p>
                          </div>
                        ) : (
                          <div className="mt-4 rounded border border-neutral-200 bg-neutral-50 p-3.5">
                            <div className="text-xs font-semibold uppercase text-neutral-700">
                              Ownership Verification Questions
                            </div>
                            {match.verificationExplanation && (
                              <p className="mt-1 text-xs text-red-700">
                                {match.verificationExplanation}
                              </p>
                            )}
                            <div className="mt-3 space-y-3">
                              {match.verificationQuestions.map((q, idx) => (
                                <div key={idx}>
                                  <label className="block text-xs font-medium text-neutral-800">
                                    {idx + 1}. {q}
                                  </label>
                                  <input
                                    type="text"
                                    value={answers[idx] || ""}
                                    onChange={(e) => {
                                      const next = [...answers];
                                      next[idx] = e.target.value;
                                      setAnswersByMatch((prev) => ({
                                        ...prev,
                                        [match.id]: next,
                                      }));
                                    }}
                                    placeholder="Type your answer..."
                                    className="mt-1 w-full rounded border border-neutral-300 bg-white px-3 py-1.5 text-sm focus:border-neutral-900 focus:outline-none"
                                  />
                                </div>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleVerify(match)}
                              disabled={verifyingMatchId === match.id}
                              className="mt-3 rounded bg-neutral-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
                            >
                              {verifyingMatchId === match.id
                                ? "Verifying..."
                                : "Verify Ownership"}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* TAB 2: REPORT LOST / FOUND */}
            {activeTab === "report" && (
              <form
                onSubmit={handleSubmitReport}
                className="rounded border border-neutral-200 bg-white p-6"
              >
                <h2 className="text-lg font-semibold text-neutral-900">
                  Submit a Lost or Found Report
                </h2>
                <p className="mt-1 text-xs text-neutral-500">
                  Our Intake Agent will analyze your description &amp; image and
                  automatically check for matches.
                </p>

                <div className="mt-4 flex gap-3">
                  {(["lost", "found"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setType(t)}
                      className={`rounded border px-4 py-1.5 text-sm font-medium capitalize ${
                        type === t
                          ? "border-neutral-900 bg-neutral-900 text-white"
                          : "border-neutral-300 bg-white text-neutral-700"
                      }`}
                    >
                      I {t === "lost" ? "Lost" : "Found"} Something
                    </button>
                  ))}
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      Item Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Black Sony Headphones"
                      className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      Category *
                    </label>
                    <select
                      value={category}
                      onChange={(e) =>
                        setCategory(e.target.value as ItemCategory)
                      }
                      className="mt-1 w-full rounded border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      Location *
                    </label>
                    <input
                      type="text"
                      required
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g. Main Library, 2nd Floor"
                      className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      Date &amp; Time *
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={timestamp}
                      onChange={(e) => setTimestamp(e.target.value)}
                      className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      Contact Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="you@university.edu"
                      className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-700">
                      Item Photo (optional)
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageChange}
                      className="mt-1 w-full text-xs text-neutral-600"
                    />
                  </div>
                </div>

                <div className="mt-4">
                  <label className="block text-xs font-medium text-neutral-700">
                    Description *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Color, brand, distinguishing marks, case, etc."
                    className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
                  />
                </div>

                {type === "found" && (
                  <div className="mt-4">
                    <label className="block text-xs font-medium text-neutral-700">
                      Private Verification Detail (hidden from public, used by
                      AI to verify owner)
                    </label>
                    <input
                      type="text"
                      value={secretDetail}
                      onChange={(e) => setSecretDetail(e.target.value)}
                      placeholder="e.g. Name on card, sticker inside case, lockscreen photo"
                      className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
                    />
                  </div>
                )}

                {imageDataUrl && (
                  <div className="mt-4">
                    <img
                      src={imageDataUrl}
                      alt="Preview"
                      className="h-24 w-24 rounded border border-neutral-200 object-cover"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-5 rounded bg-neutral-900 px-5 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
                >
                  {submitting
                    ? "Analyzing & Submitting..."
                    : "Submit & Run AI Match"}
                </button>
              </form>
            )}

            {/* TAB 3: BROWSE ALL REPORTS */}
            {activeTab === "browse" && (
              <div>
                <div className="mb-4 flex gap-2">
                  {(["all", "lost", "found"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setBrowseFilter(f)}
                      className={`rounded border px-3 py-1 text-xs font-medium capitalize ${
                        browseFilter === f
                          ? "border-neutral-900 bg-neutral-900 text-white"
                          : "border-neutral-300 bg-white text-neutral-700"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {filteredItems.map((item) => (
                    <div
                      key={item.id}
                      className="rounded border border-neutral-200 bg-white p-4"
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`rounded px-2 py-0.5 text-xs font-semibold uppercase ${
                            item.type === "lost"
                              ? "bg-red-50 text-red-700"
                              : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {item.type}
                        </span>
                        <span className="text-xs text-neutral-500">
                          {item.category} • {item.status}
                        </span>
                      </div>
                      <h3 className="mt-2 font-semibold text-neutral-900">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs text-neutral-600">
                        {item.description}
                      </p>
                      <div className="mt-2 text-xs text-neutral-500">
                        {item.location} • {formatTime(item.timestamp)}
                      </div>
                      {item.aiTags.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {item.aiTags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] text-neutral-600"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                      {item.imageDataUrl && (
                        <img
                          src={item.imageDataUrl}
                          alt={item.title}
                          className="mt-3 h-24 w-24 rounded border border-neutral-200 object-cover"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 4: NOTIFICATIONS */}
            {activeTab === "notifications" && (
              <div className="space-y-2.5">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className="rounded border border-neutral-200 bg-white p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-neutral-900">
                        {n.subject}
                      </span>
                      <span className="text-xs text-neutral-500">
                        {formatTime(n.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-neutral-700">{n.message}</p>
                    <div className="mt-1.5 text-[11px] text-neutral-500">
                      To: {n.recipientEmail}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
