"use client";

// Shared pieces for final proofreading on the full paper (HTML).
// The paper HTML always comes from the API, which sanitizes it before storing.

import { useState } from "react";
import { createPortal } from "react-dom";
import { changeCount, inlineDiffHtml } from "./proofDiff";

export { splitBlocks, computeChanges, changeCount, buildMergedHtml } from "./proofDiff";

const STATUS_STYLES = {
  awaiting_author: ["bg-sky-100 text-sky-800", "Waiting for author"],
  returned: ["bg-amber-100 text-amber-800", "Returned by author"],
  approved: ["bg-emerald-100 text-emerald-800", "Approved"],
  cancelled: ["bg-slate-100 text-slate-600", "Cancelled"],
  superseded: ["bg-violet-100 text-violet-800", "Sent for another round"],
};

export const latestProof = (article) =>
  article?.proofs?.length ? article.proofs[article.proofs.length - 1] : null;

export function ProofStatusBadge({ proof, className = "" }) {
  if (!proof) return null;
  const [style, label] = STATUS_STYLES[proof.status] || STATUS_STYLES.cancelled;
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${style} ${className}`}>
      {label}
    </span>
  );
}

// Renders pop-ups on <body>, above the site header. (Page content sits in a stacking
// layer below the header, so fixed overlays inside it would be covered.) Only use for
// content that appears after a click, never during the first server render.
export function BodyPortal({ children }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}

// Renders stored (server-sanitized) paper HTML
export function PaperHtml({ html, className = "" }) {
  return <div className={`paper-html ${className}`} dangerouslySetInnerHTML={{ __html: html || "" }} />;
}

// ---------- Tracked changes (logic in ./proofDiff.js) ----------

function ChangeView({ change, decision, onDecide, number }) {
  const inline = inlineDiffHtml(change);
  const ring =
    decision === "accept" ? "border-emerald-400 bg-emerald-50/40" :
    decision === "reject" ? "border-red-300 bg-red-50/40" :
    "border-amber-300 bg-amber-50/40";
  return (
    <div className={`my-3 rounded-xl border-2 p-3 ${onDecide ? ring : "border-amber-200 bg-amber-50/30"}`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-sans">
        <span className="text-xs font-semibold text-slate-600">
          Change {number}
          {!change.removed.length ? " · added" : !change.added.length ? " · deleted" : ""}
        </span>
        {onDecide && (
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => onDecide(change.id, "accept")}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${decision === "accept" ? "bg-emerald-600 text-white" : "border border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50"}`}
            >
              ✓ Accept
            </button>
            <button
              type="button"
              onClick={() => onDecide(change.id, "reject")}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${decision === "reject" ? "bg-red-600 text-white" : "border border-red-300 bg-white text-red-700 hover:bg-red-50"}`}
            >
              ✕ Reject
            </button>
          </div>
        )}
      </div>
      {inline ? (
        <div className="paper-html" dangerouslySetInnerHTML={{ __html: inline }} />
      ) : (
        <>
          {change.removed.map((b, i) => (
            <div key={`r${i}`} className="paper-html pd-block-del" dangerouslySetInnerHTML={{ __html: b }} />
          ))}
          {change.added.map((b, i) => (
            <div key={`a${i}`} className="paper-html pd-block-ins" dangerouslySetInnerHTML={{ __html: b }} />
          ))}
        </>
      )}
    </div>
  );
}

// Unchanged stretches longer than this are folded, keeping one block of context each side
const FOLD_AFTER = 3;

function SameView({ blocks, foldable, first, last }) {
  const [open, setOpen] = useState(false);
  if (!foldable || open || blocks.length <= FOLD_AFTER) {
    return <PaperHtml html={blocks.join("\n")} />;
  }
  const head = first ? [] : blocks.slice(0, 1);
  const tail = last ? [] : blocks.slice(-1);
  const hidden = blocks.length - head.length - tail.length;
  return (
    <>
      {head.length > 0 && <PaperHtml html={head.join("\n")} />}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="my-2 w-full rounded-lg border border-dashed border-slate-300 py-1.5 font-sans text-xs text-slate-500 hover:bg-slate-50"
      >
        Show {hidden} unchanged paragraph{hidden === 1 ? "" : "s"}
      </button>
      {tail.length > 0 && <PaperHtml html={tail.join("\n")} />}
    </>
  );
}

// Shows the paper with each change marked. Pass decisions/onDecide to let the editor
// accept or reject changes; leave them out for a read-only view.
export function TrackedChanges({ segments, decisions = {}, onDecide, foldUnchanged = true }) {
  if (!segments.length) return <p className="text-sm italic text-slate-500">The paper is empty.</p>;
  if (!changeCount(segments)) {
    return <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">No changes: the paper is the same as the version sent.</p>;
  }
  let number = 0;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      {segments.map((s, i) =>
        s.type === "same" ? (
          <SameView key={i} blocks={s.blocks} foldable={foldUnchanged} first={i === 0} last={i === segments.length - 1} />
        ) : (
          <ChangeView key={i} change={s} number={++number} decision={decisions[s.id]} onDecide={onDecide} />
        )
      )}
    </div>
  );
}

// Points from the editor with the author's replies (no paper HTML needed)
export function ProofSummary({ proof }) {
  return (
    <div className="space-y-2 rounded-xl border border-teal-200 bg-teal-50/40 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-teal-900">Proof round {proof.number}</span>
        <div className="flex items-center gap-2">
          <ProofStatusBadge proof={proof} />
          {proof.sentAt && <span className="text-xs text-slate-500">sent {new Date(proof.sentAt).toLocaleDateString()}</span>}
          {proof.returnedAt && <span className="text-xs text-slate-500">· returned {new Date(proof.returnedAt).toLocaleDateString()}</span>}
        </div>
      </div>
      {proof.message && <p className="whitespace-pre-wrap text-xs text-slate-700"><span className="font-semibold">Message:</span> {proof.message}</p>}
      {proof.items?.length > 0 && (
        <ol className="space-y-2">
          {proof.items.map((item, i) => (
            <li key={item._id || i} className="rounded-lg border border-slate-200 bg-white p-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-800">Point {i + 1}</span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase text-slate-500">{item.requestedBy || "editor"}</span>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-slate-700">{item.instruction}</p>
              {item.response && (
                <p className="mt-1 whitespace-pre-wrap rounded bg-slate-50 p-1.5 text-slate-800"><span className="font-semibold">Author:</span> {item.response}</p>
              )}
            </li>
          ))}
        </ol>
      )}
      {proof.authorNote && <p className="whitespace-pre-wrap text-xs text-slate-700"><span className="font-semibold">Author&apos;s note:</span> {proof.authorNote}</p>}
      {proof.status === "approved" && proof.acceptedChanges !== undefined && (
        <p className="text-xs text-slate-600">
          Editor accepted {proof.acceptedChanges} and rejected {proof.rejectedChanges ?? 0} change(s).
        </p>
      )}
    </div>
  );
}
