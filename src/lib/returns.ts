export function daysUntilReturn(deadline: string, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return null;
  const end = new Date(deadline);
  if (!Number.isFinite(end.getTime()) || end.toISOString().slice(0, 10) !== deadline) return null;
  const today = new Date(now.getTime() + 330 * 60000).toISOString().slice(0, 10);
  return (end.getTime() - Date.parse(today)) / 86400000;
}

export function printedReturnDate(evidence: string, documentText: string) {
  const normalize = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
  if (!normalize(documentText).includes(normalize(evidence))) return null;
  const match = normalize(evidence).match(/\breturns? (?:by|before|until|deadline|last date|valid till|till)\s*:?\s*(\d{4}[-/]\d{2}[-/]\d{2}|\d{2}[-/]\d{2}[-/]\d{4})\b/);
  if (!match || match[0].includes("before")) return null;
  const parts = match[1].split(/[-/]/);
  const deadline = (parts[0].length === 4 ? parts : parts.reverse()).join("-");
  return daysUntilReturn(deadline) === null ? null : deadline;
}
