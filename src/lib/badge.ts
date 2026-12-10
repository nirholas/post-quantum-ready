// Shields-style SVG badge for README embeds: "post-quantum | A+ 98".

const GRADE_COLORS: Record<string, string> = {
  "A+": "#0a7f53",
  A: "#14915f",
  "A-": "#3d9a4a",
  "B+": "#7a9a1f",
  B: "#a08a12",
  C: "#c26a12",
  D: "#c2410c",
  F: "#b42318",
};

const NEUTRAL = "#6b7280";

function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);
}

// Verdana 11px average advance is close to 6.6px per character for the strings badges use.
function textWidth(text: string): number {
  return Math.round(text.length * 6.6 + 10);
}

export function renderBadge(label: string, message: string, color: string): string {
  const lw = textWidth(label);
  const mw = textWidth(message);
  const w = lw + mw;
  const l = escapeXml(label);
  const m = escapeXml(message);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="20" role="img" aria-label="${l}: ${m}"><title>${l}: ${m}</title><linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient><clipPath id="r"><rect width="${w}" height="20" rx="3" fill="#fff"/></clipPath><g clip-path="url(#r)"><rect width="${lw}" height="20" fill="#555"/><rect x="${lw}" width="${mw}" height="20" fill="${color}"/><rect width="${w}" height="20" fill="url(#s)"/></g><g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11"><text x="${lw / 2}" y="14">${l}</text><text x="${lw + mw / 2}" y="14">${m}</text></g></svg>`;
}

export function gradeBadge(grade: string, score: number): string {
  return renderBadge("post-quantum", `${grade} ${score}`, GRADE_COLORS[grade] ?? NEUTRAL);
}

export function errorBadge(message: string): string {
  return renderBadge("post-quantum", message, NEUTRAL);
}
