"use client";

// Admin dashboard panel: list published issues and edit each one's publication date,
// title, description and type. Optionally gives every published article in the issue
// the same published date (shown on article pages, in citations and to Google Scholar).
import { useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL;
const authHeader = () => ({ Authorization: `Bearer ${localStorage.getItem("token")}` });

const toDateInput = (value) => {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : "";
};
const formatDate = (value) => {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime())
    ? d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    : "No date";
};
// Titles like "Volume 1, Issue 1" only repeat the numbers
const isDefaultTitle = (issue) => !issue.title || issue.title === `Volume ${issue.volume}, Issue ${issue.issue}`;

export default function IssueManager({ articles = [], onSaved, notify }) {
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [editing, setEditing] = useState(null); // issue _id
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await fetch(`${API}/api/issues`, { credentials: "include" });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setIssues(Array.isArray(data) ? data : []);
    } catch {
      setLoadError("Could not load the issues. Please refresh the page.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const articlesIn = (issue) =>
    articles.filter(
      (a) =>
        a.status === "published" &&
        new RegExp(`^\\s*Vol\\s*${issue.volume}\\s*,\\s*Issue\\s*${issue.issue}\\s*$`, "i").test(a.issue || "")
    );

  const startEdit = (issue) => {
    setEditing(issue._id);
    setFormError("");
    setForm({
      publicationDate: toDateInput(issue.publicationDate),
      title: isDefaultTitle(issue) ? "" : issue.title,
      description: issue.description || "",
      type: issue.type || "regular",
      applyToArticles: true,
    });
  };

  const save = async (issue) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.publicationDate || "")) {
      setFormError("Choose the publication date.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      const res = await fetch(`${API}/api/issues/${issue._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...authHeader() },
        credentials: "include",
        body: JSON.stringify({
          publicationDate: form.publicationDate,
          title: form.title,
          description: form.description,
          type: form.type,
          applyToArticles: form.applyToArticles,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "The issue could not be saved.");

      setIssues((list) => list.map((i) => (i._id === issue._id ? data.issue : i)));
      setEditing(null);
      notify?.({
        type: "success",
        message: form.applyToArticles
          ? `Issue saved. Published date updated on ${data.articlesUpdated} article(s).`
          : "Issue saved.",
      });
      onSaved?.();
    } catch (err) {
      setFormError(err.message || "The issue could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
      <h2 className="text-xl font-bold text-slate-900">Issues</h2>
      <p className="mt-1 text-sm text-slate-500">
        Change an issue&apos;s publication date, title or description. You can also give the same date to every
        published article in the issue. Readers see it on article pages, and Google Scholar uses it.
      </p>

      {loading ? (
        <p className="mt-4 text-sm text-slate-500" role="status">Loading issues...</p>
      ) : loadError ? (
        <p className="mt-4 text-sm text-red-600" role="alert">{loadError}</p>
      ) : issues.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">No issues have been published yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200">
          {issues.map((issue) => {
            const inIssue = articlesIn(issue);
            const undated = inIssue.filter((a) => !a.publishedDate).length;
            const isOpen = editing === issue._id;
            return (
              <li key={issue._id} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900">
                      Volume {issue.volume}, Issue {issue.issue}
                      {!isDefaultTitle(issue) && <span className="font-normal text-slate-600">: {issue.title}</span>}
                      {issue.type === "special" && (
                        <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">Special</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      Published {formatDate(issue.publicationDate)} · {inIssue.length} article(s)
                      {undated > 0 && <span className="ml-1 font-semibold text-amber-700">· {undated} without a published date</span>}
                    </div>
                  </div>
                  {!isOpen && (
                    <button
                      type="button"
                      onClick={() => startEdit(issue)}
                      className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                    >
                      Edit issue
                    </button>
                  )}
                </div>

                {isOpen && (
                  <form
                    className="mt-4 grid gap-4 rounded-2xl bg-slate-50 p-4 md:grid-cols-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      save(issue);
                    }}
                  >
                    <label className="text-xs font-bold text-slate-700">
                      Publication date
                      <input
                        type="date"
                        required
                        value={form.publicationDate}
                        onChange={(e) => setForm({ ...form, publicationDate: e.target.value })}
                        className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                      />
                    </label>
                    <label className="text-xs font-bold text-slate-700">
                      Type
                      <select
                        value={form.type}
                        onChange={(e) => setForm({ ...form, type: e.target.value })}
                        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
                      >
                        <option value="regular">Regular issue</option>
                        <option value="special">Special issue</option>
                      </select>
                    </label>
                    <label className="text-xs font-bold text-slate-700 md:col-span-2">
                      Title <span className="font-normal text-slate-500">(optional, e.g. a special-issue theme)</span>
                      <input
                        type="text"
                        maxLength={200}
                        value={form.title}
                        placeholder={`Volume ${issue.volume}, Issue ${issue.issue}`}
                        onChange={(e) => setForm({ ...form, title: e.target.value })}
                        className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                      />
                    </label>
                    <label className="text-xs font-bold text-slate-700 md:col-span-2">
                      Description <span className="font-normal text-slate-500">(optional, shown on the issue page)</span>
                      <textarea
                        rows={3}
                        maxLength={5000}
                        value={form.description}
                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                        className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                      />
                    </label>
                    <label className="flex items-start gap-2 text-sm text-slate-700 md:col-span-2">
                      <input
                        type="checkbox"
                        checked={form.applyToArticles}
                        onChange={(e) => setForm({ ...form, applyToArticles: e.target.checked })}
                        className="mt-1"
                      />
                      <span>
                        Also set this as the published date of the {inIssue.length} published article(s) in this issue
                      </span>
                    </label>

                    {formError && <p className="text-sm text-red-600 md:col-span-2" role="alert">{formError}</p>}

                    <div className="flex gap-3 md:col-span-2">
                      <button
                        type="submit"
                        disabled={saving}
                        className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:opacity-60"
                      >
                        {saving ? "Saving..." : "Save issue"}
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setEditing(null)}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
