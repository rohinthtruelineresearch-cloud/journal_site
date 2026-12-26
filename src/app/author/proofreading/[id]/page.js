"use client";

import { useState, useEffect, useRef, useCallback, Suspense } from "react";
import Link from "next/link";
import { useRouter, useParams } from "next/navigation";
import AuthorHeader from "@/components/author/AuthorHeader";
import Loader from "@/components/Loader";
import {
  ProofStatusBadge,
  ProofSummary,
  TrackedChanges,
  computeChanges,
  changeCount,
  latestProof,
} from "@/components/Proofreading";

const API = process.env.NEXT_PUBLIC_API_URL;
const inputClass =
  "mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500";

const TOOLS = [
  ["bold", "B", "Bold", "font-bold"],
  ["italic", "I", "Italic", "italic"],
  ["underline", "U", "Underline", "underline"],
  ["superscript", "x²", "Superscript", ""],
  ["subscript", "x₂", "Subscript", ""],
  ["undo", "↶", "Undo", ""],
  ["redo", "↷", "Redo", ""],
];

// The whole paper as an editable page. Uncontrolled: the HTML is read from the element when needed.
function PaperEditor({ initialHtml, editorRef, onEdit }) {
  useEffect(() => {
    if (editorRef.current) editorRef.current.innerHTML = initialHtml || "";
    try {
      document.execCommand("defaultParagraphSeparator", false, "p");
    } catch {
      // older browsers: Enter may create <div>, which the comparison treats as a paragraph
    }
  }, [initialHtml, editorRef]);

  const run = (command) => {
    editorRef.current?.focus();
    document.execCommand(command, false, null);
    onEdit();
  };

  // Paste as plain text so formatting from other programs does not leak into the paper
  const handlePaste = (e) => {
    e.preventDefault();
    const text = e.clipboardData.getData("text/plain");
    document.execCommand("insertText", false, text);
    onEdit();
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-3 py-2">
        {TOOLS.map(([command, label, title, style]) => (
          <button
            key={command}
            type="button"
            title={title}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => run(command)}
            className={`min-w-8 rounded-md border border-slate-200 bg-white px-2 py-1 text-sm text-slate-700 hover:bg-slate-100 ${style}`}
          >
            {label}
          </button>
        ))}
        <span className="ml-auto text-xs text-slate-500">Click anywhere in the paper to correct it</span>
      </div>
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        spellCheck
        onInput={onEdit}
        onPaste={handlePaste}
        className="paper-html paper-editor px-6 py-6 md:px-10"
      />
    </div>
  );
}

function ProofWorkspace({ article, proof, onReturned }) {
  const editorRef = useRef(null);
  const [initialHtml] = useState(proof.authorHtml || proof.sourceHtml || "");
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState(proof.draftSavedAt || null);
  const [responses, setResponses] = useState(() => Object.fromEntries(proof.items.map((i) => [i._id, i.response || ""])));
  const [authorNote, setAuthorNote] = useState("");
  const [preview, setPreview] = useState(null); // tracked-changes segments while reviewing own changes
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const currentHtml = () => editorRef.current?.innerHTML || "";
  const markDirty = useCallback(() => setDirty(true), []);

  // Warn before leaving with unsaved edits
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const send = async (path, method, fields) => {
    const formData = new FormData();
    for (const [k, v] of Object.entries(fields)) formData.append(k, v);
    const res = await fetch(`${API}/api/articles/${article._id}/${path}`, {
      method,
      headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      body: formData,
      credentials: "include",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Something went wrong");
    return data;
  };

  const saveDraft = async () => {
    setError("");
    setBusy("draft");
    try {
      const data = await send("proof/draft", "PUT", { html: currentHtml() });
      setSavedAt(data.draftSavedAt);
      setDirty(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  };

  const togglePreview = () => {
    setPreview((p) => (p ? null : computeChanges(proof.sourceHtml, currentHtml())));
  };

  const handleReturn = async () => {
    setError("");
    const missing = proof.items.findIndex((i) => !responses[i._id]?.trim());
    if (missing !== -1) return setError(`Please reply to point ${missing + 1}.`);
    const changes = changeCount(computeChanges(proof.sourceHtml, currentHtml()));
    const question = changes
      ? `Return the paper to the editor with ${changes} change(s)? You will not be able to edit it after sending.`
      : "You have not changed the paper. Return it to the editor as correct?";
    if (!confirm(question)) return;

    setBusy("return");
    try {
      const data = await send("proof", "PUT", {
        html: currentHtml(),
        responses: JSON.stringify(responses),
        authorNote,
      });
      setDirty(false);
      onReturned(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border-2 border-teal-200 bg-teal-50/40 p-5 text-sm text-slate-700">
        <h2 className="text-base font-bold text-slate-900">How to proofread</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Read the whole paper below and correct mistakes directly in the text (spelling, numbers, names, references).</li>
          <li>Every change you make is shown to the editor as a tracked change, who will accept or reject it.</li>
          <li>Use <strong>Save draft</strong> to continue later. When you are finished, click <strong>Return to editor</strong>.</li>
        </ul>
      </section>

      {proof.items.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-bold text-slate-900">Points from the editor</h2>
          <p className="mt-1 text-sm text-slate-600">Reply to each point: say what you corrected, or why no change is needed.</p>
          <ol className="mt-4 space-y-4">
            {proof.items.map((item, idx) => (
              <li key={item._id} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">Point {idx + 1}</span>
                  <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-500">
                    Requested by {item.requestedBy === "reviewer" ? "reviewer" : "editor"}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{item.instruction}</p>
                <label className="mt-3 block text-xs font-medium text-slate-600">
                  Your reply <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={2}
                  value={responses[item._id]}
                  onChange={(e) => setResponses((r) => ({ ...r, [item._id]: e.target.value }))}
                  className={inputClass}
                  maxLength={5000}
                />
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">Full paper</h2>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            {dirty ? <span className="text-amber-700">Unsaved changes</span> : savedAt && <span>Draft saved {new Date(savedAt).toLocaleString()}</span>}
            <button type="button" onClick={togglePreview} className="rounded-full border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-700 hover:bg-slate-50">
              {preview ? "Back to editing" : "Show my changes"}
            </button>
          </div>
        </div>
        {preview && <TrackedChanges segments={preview} />}
        <div className={preview ? "hidden" : ""}>
          <PaperEditor initialHtml={initialHtml} editorRef={editorRef} onEdit={markDirty} />
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <label className="block text-sm font-medium text-slate-700">Note to the editor (optional)</label>
        <textarea rows={3} value={authorNote} onChange={(e) => setAuthorNote(e.target.value)} className={inputClass} maxLength={5000} />
      </section>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <div className="sticky bottom-0 flex flex-wrap justify-end gap-3 border-t border-slate-200 bg-slate-50/95 py-3 backdrop-blur">
        <button
          type="button"
          onClick={saveDraft}
          disabled={!!busy}
          className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          {busy === "draft" ? "Saving…" : "Save draft"}
        </button>
        <button
          type="button"
          onClick={handleReturn}
          disabled={!!busy}
          className="rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-500 disabled:opacity-60"
        >
          {busy === "return" ? "Sending…" : "Return to editor"}
        </button>
      </div>
    </div>
  );
}

// A finished round: points, replies and (on request) the author's changes
function PastRound({ proof }) {
  const [segments, setSegments] = useState(null);
  const canCompare = proof.sourceHtml && proof.authorHtml && proof.status !== "awaiting_author";
  return (
    <div className="space-y-2">
      <ProofSummary proof={proof} />
      {canCompare && (
        <button
          type="button"
          onClick={() => setSegments((s) => (s ? null : computeChanges(proof.sourceHtml, proof.authorHtml)))}
          className="text-xs font-semibold text-teal-700 hover:underline"
        >
          {segments ? "Hide my changes" : "Show my changes in this round"}
        </button>
      )}
      {segments && <TrackedChanges segments={segments} />}
    </div>
  );
}

function ProofreadingContent() {
  const [article, setArticle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [justReturned, setJustReturned] = useState(false);
  const [user, setUser] = useState(null);
  const router = useRouter();
  const { id } = useParams();

  useEffect(() => {
    try {
      setUser(JSON.parse(localStorage.getItem("user")));
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    const fetchArticle = async () => {
      try {
        const res = await fetch(`${API}/api/articles/${id}`, {
          headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        });
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        if (!res.ok) throw new Error("Failed to load the paper");
        setArticle(await res.json());
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchArticle();
  }, [id, router]);

  if (loading) return <div className="flex h-screen items-center justify-center text-slate-500">Loading proof...</div>;
  if (error) return <div className="p-8 text-center text-red-600">Error: {error}</div>;
  if (!article) return <div className="p-8 text-center text-slate-500">Paper not found</div>;

  const proof = latestProof(article);
  const open = article.status === "proofreading" && proof?.status === "awaiting_author";
  const pastRounds = (article.proofs || []).filter((p) => !(open && p === proof)).reverse();

  return (
    <div className="min-h-screen bg-slate-50">
      <AuthorHeader user={user} />
      <main className="mx-auto max-w-5xl space-y-6 p-6 md:p-8">
        <Link href="/author" className="text-sm text-slate-500 hover:text-slate-700">
          ← Back to Dashboard
        </Link>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="text-xs font-mono text-slate-500">{article.manuscriptId}</div>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Final proofreading</h1>
          <p className="mt-1 text-sm text-slate-700">{article.title}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            {proof && <span className="font-semibold text-slate-700">Proof round {proof.number}</span>}
            <ProofStatusBadge proof={proof} />
            {open && proof.dueDate && (
              <span className="text-slate-500">Please reply by {new Date(proof.dueDate).toLocaleDateString()}</span>
            )}
          </div>
          {open && proof.message && (
            <p className="mt-4 whitespace-pre-wrap rounded-lg border border-teal-100 bg-teal-50 p-3 text-sm text-teal-900">{proof.message}</p>
          )}
        </div>

        {justReturned && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            Your corrections were sent. The editorial office has been notified and will review your changes.
          </div>
        )}

        {open ? (
          <ProofWorkspace
            article={article}
            proof={proof}
            onReturned={(updated) => {
              setArticle(updated);
              setJustReturned(true);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        ) : (
          !justReturned && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
              {proof
                ? "There is no proof waiting for you right now. Your proofreading rounds are listed below."
                : "No proofreading has been requested for this paper."}
            </div>
          )
        )}

        {pastRounds.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-900">Proofreading history</h2>
            {pastRounds.map((p) => <PastRound key={p.number} proof={p} />)}
          </div>
        )}
      </main>
    </div>
  );
}

export default function ProofreadingPage() {
  return (
    <Suspense fallback={<Loader />}>
      <ProofreadingContent />
    </Suspense>
  );
}
