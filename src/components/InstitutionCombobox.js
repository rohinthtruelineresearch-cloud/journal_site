"use client";

import { useEffect, useId, useRef, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL;
const normalize = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Searchable college / university / affiliation field.
 * Pick a saved name from the list, or type a new one and save it for everyone.
 * The typed text is always kept as the value, so the form works even if the list
 * cannot be loaded.
 *
 *   value, onChange(name)  controlled text value
 *   type                   "college" | "university" | "affiliation" | "other"
 *   placeholder, required, className, ariaLabel
 */
export default function InstitutionCombobox({
  value = "",
  onChange,
  type = "affiliation",
  placeholder = "Search or add an institution",
  required = false,
  className = "",
  ariaLabel,
}) {
  const listId = useId();
  const wrapperRef = useRef(null);
  const requestRef = useRef(0);
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const query = value.trim();
  const exactMatch = options.some((o) => normalize(o.name) === normalize(query));
  const canAdd = query.length >= 2 && !exactMatch && !loading;
  // The "add" row comes after the saved names
  const rowCount = options.length + (canAdd ? 1 : 0);

  // Search as the user types (debounced; only the latest answer is used)
  useEffect(() => {
    if (!open) return undefined;
    const id = ++requestRef.current;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ q: query, limit: "20", type });
        const res = await fetch(`${API}/api/institutions?${params}`);
        const data = res.ok ? await res.json() : [];
        if (id === requestRef.current) setOptions(Array.isArray(data) ? data : []);
      } catch {
        if (id === requestRef.current) setOptions([]);
      } finally {
        if (id === requestRef.current) setLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query, type, open]);

  // Close when clicking elsewhere
  useEffect(() => {
    const onDown = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const choose = (name) => {
    onChange?.(name);
    setOpen(false);
    setActive(-1);
    setMessage("");
  };

  const addNew = async () => {
    const name = query.replace(/\s+/g, " ");
    if (name.length < 2 || saving) return;
    setSaving(true);
    setMessage("");
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${API}/api/institutions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: "include",
        body: JSON.stringify({ name, type }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.name) {
        setOptions((prev) => [data, ...prev.filter((o) => o._id !== data._id)]);
        choose(data.name);
        setMessage(`Saved "${data.name}"`);
      } else {
        // Keep the typed name in the form even if it could not be saved to the list
        choose(name);
        setMessage(data.message || "Kept as typed (could not save it to the list)");
      }
    } catch {
      choose(name);
      setMessage("Kept as typed (could not save it to the list)");
    } finally {
      setSaving(false);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (rowCount ? (i + 1) % rowCount : -1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (rowCount ? (i <= 0 ? rowCount - 1 : i - 1) : -1));
    } else if (e.key === "Enter") {
      if (!open) return;
      e.preventDefault();
      if (active >= 0 && active < options.length) choose(options[active].name);
      else if (active === options.length && canAdd) addNew();
      else setOpen(false);
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  const optionId = (i) => `${listId}-opt-${i}`;

  return (
    <div ref={wrapperRef} className={`relative ${className}`}>
      <input
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        aria-label={ariaLabel || placeholder}
        aria-required={required || undefined}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        maxLength={200}
        onChange={(e) => {
          onChange?.(e.target.value);
          setOpen(true);
          setActive(-1);
          setMessage("");
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
      />
      {message && <p className="mt-1 text-xs text-emerald-700" role="status">{message}</p>}

      {open && (rowCount > 0 || loading) && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg animate-slide-down"
        >
          {loading && options.length === 0 && (
            <li className="px-4 py-2 text-slate-500" aria-live="polite">Searching...</li>
          )}
          {options.map((o, i) => (
            <li
              key={o._id}
              id={optionId(i)}
              role="option"
              aria-selected={active === i}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(o.name)}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center justify-between gap-2 px-4 py-2 ${
                active === i ? "bg-emerald-50 text-emerald-900" : "text-slate-800"
              }`}
            >
              <span className="truncate">{o.name}</span>
              <span className="flex shrink-0 items-center gap-1 text-[10px] uppercase tracking-wide text-slate-500">
                {o.type !== "other" && o.type}
                {o.verified && <span className="text-emerald-700" title="Verified by the editors">✓</span>}
              </span>
            </li>
          ))}
          {canAdd && (
            <li
              id={optionId(options.length)}
              role="option"
              aria-selected={active === options.length}
              onMouseDown={(e) => e.preventDefault()}
              onClick={addNew}
              onMouseEnter={() => setActive(options.length)}
              className={`cursor-pointer border-t border-slate-100 px-4 py-2 font-medium ${
                active === options.length ? "bg-emerald-50 text-emerald-900" : "text-emerald-700"
              }`}
            >
              {saving ? "Saving..." : <>+ Add and save &ldquo;{query}&rdquo;</>}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
