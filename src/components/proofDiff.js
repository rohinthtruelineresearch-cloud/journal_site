// Tracked-changes logic for proofreading: split paper HTML into blocks, compare two
// versions, and build the merged paper from the editor's accept/reject decisions.
// Plain functions (no React) so they can be tested outside the browser.
import { diffArrays, diffWords } from "diff";


const BLOCK_TAGS = new Set([
  "P", "H1", "H2", "H3", "H4", "H5", "H6", "TABLE", "UL", "OL", "BLOCKQUOTE", "PRE", "FIGURE", "HR", "DIV",
]);
const TEXT_TAGS = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE"]);

export const escapeHtml = (text) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const hasContent = (el) => el.textContent.trim() || el.querySelector?.("img, table, hr") || el.tagName === "HR";

// Splits paper HTML into top-level blocks (paragraphs, headings, tables, lists...), each
// re-serialized by the browser so that both versions being compared are formatted alike.
export function splitBlocks(html) {
  if (typeof window === "undefined" || !html) return [];
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const blocks = [];
  let loose = doc.createElement("p");
  // Loose text between blocks becomes a paragraph; the line breaks around it are not content
  const trimEdges = (el) => {
    const first = el.firstChild;
    if (first?.nodeType === 3) first.textContent = first.textContent.replace(/^\s+/, "");
    const last = el.lastChild;
    if (last?.nodeType === 3) last.textContent = last.textContent.replace(/\s+$/, "");
  };
  const flush = () => {
    if (hasContent(loose)) {
      trimEdges(loose);
      blocks.push(loose.outerHTML);
    }
    loose = doc.createElement("p");
  };
  for (const node of [...doc.body.childNodes]) {
    if (node.nodeType === 1 && BLOCK_TAGS.has(node.tagName)) {
      flush();
      if (!hasContent(node)) continue;
      if (node.tagName === "DIV") {
        // Editors sometimes wrap lines in <div>; treat them as paragraphs
        const p = doc.createElement("p");
        p.innerHTML = node.innerHTML;
        blocks.push(p.outerHTML);
      } else {
        blocks.push(node.outerHTML);
      }
    } else if (node.nodeType === 1 || node.nodeType === 3) {
      loose.appendChild(node.cloneNode(true));
    }
  }
  flush();
  return blocks;
}

// Compares two versions block by block. Returns segments:
//   { type: "same", blocks: [...] }  or  { type: "change", id, removed: [...], added: [...] }
export function computeChanges(beforeHtml, afterHtml) {
  const parts = diffArrays(splitBlocks(beforeHtml), splitBlocks(afterHtml));
  const segments = [];
  let id = 0;
  for (const part of parts) {
    const last = segments[segments.length - 1];
    if (!part.added && !part.removed) {
      segments.push({ type: "same", blocks: part.value });
    } else if (last && last.type === "change") {
      last[part.added ? "added" : "removed"].push(...part.value);
    } else {
      segments.push({ type: "change", id: id++, removed: part.removed ? [...part.value] : [], added: part.added ? [...part.value] : [] });
    }
  }
  return segments;
}

export const changeCount = (segments) => segments.filter((s) => s.type === "change").length;

// decisions: { [changeId]: "accept" | "reject" }; undecided changes are accepted
export function buildMergedHtml(segments, decisions = {}) {
  return segments
    .flatMap((s) => (s.type === "same" ? s.blocks : decisions[s.id] === "reject" ? s.removed : s.added))
    .join("\n");
}

export const parseBlock = (html) => {
  const el = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html").body.firstElementChild;
  return el;
};

// One edited paragraph shown as a word-level diff; null when the change is not a simple text edit
export function inlineDiffHtml(change) {
  if (change.removed.length !== 1 || change.added.length !== 1) return null;
  const before = parseBlock(change.removed[0]);
  const after = parseBlock(change.added[0]);
  if (!before || !after || before.tagName !== after.tagName || !TEXT_TAGS.has(before.tagName)) return null;
  if (before.querySelector("img, table") || after.querySelector("img, table")) return null;
  const tag = before.tagName.toLowerCase();
  const body = diffWords(before.textContent, after.textContent)
    .map((p) => {
      const text = escapeHtml(p.value);
      if (p.added) return `<ins class="pd-ins">${text}</ins>`;
      if (p.removed) return `<del class="pd-del">${text}</del>`;
      return text;
    })
    .join("");
  return `<${tag}>${body}</${tag}>`;
}
