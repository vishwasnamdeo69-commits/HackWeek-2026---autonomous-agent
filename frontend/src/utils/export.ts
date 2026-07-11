import { TaskResult } from "../types";
import { formatDuration } from "./time";

function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 48) || "browserpilot-task"
  );
}

export function buildMarkdownReport(prompt: string, result: TaskResult, durationMs?: number): string {
  const lines: string[] = [];
  lines.push(`# BrowserPilot AI — Execution Report`);
  lines.push("");
  lines.push(`**Task:** ${prompt}`);
  lines.push(`**Duration:** ${formatDuration(durationMs)}`);
  lines.push("");
  lines.push(`## Summary`);
  lines.push(result.summary);
  lines.push("");

  if (result.comparisonTable) {
    lines.push(`## Comparison`);
    lines.push(`| ${result.comparisonTable.headers.join(" | ")} |`);
    lines.push(`| ${result.comparisonTable.headers.map(() => "---").join(" | ")} |`);
    for (const row of result.comparisonTable.rows) lines.push(`| ${row.join(" | ")} |`);
    lines.push("");
  }

  if (result.extracted.length) {
    lines.push(`## Extracted data`);
    for (const item of result.extracted) {
      lines.push(`- **${item.label}:** ${item.value} _(source: ${item.sourceUrl})_`);
    }
    lines.push("");
  }

  if (result.visitedUrls.length) {
    lines.push(`## Visited URLs`);
    for (const url of result.visitedUrls) lines.push(`- ${url}`);
  }

  return lines.join("\n");
}

export function buildTextReport(prompt: string, result: TaskResult, durationMs?: number): string {
  const lines: string[] = [
    "BROWSERPILOT AI — EXECUTION REPORT",
    "=".repeat(35),
    `Task: ${prompt}`,
    `Duration: ${formatDuration(durationMs)}`,
    "",
    "SUMMARY",
    "-".repeat(7),
    result.summary,
    "",
  ];

  if (result.extracted.length) {
    lines.push("EXTRACTED DATA", "-".repeat(14));
    result.extracted.forEach((item) => lines.push(`${item.label}: ${item.value} (${item.sourceUrl})`));
    lines.push("");
  }

  if (result.visitedUrls.length) {
    lines.push("VISITED URLS", "-".repeat(12));
    result.visitedUrls.forEach((url) => lines.push(url));
  }

  return lines.join("\n");
}

export function exportReport(format: "md" | "json" | "txt", prompt: string, result: TaskResult, durationMs?: number) {
  const slug = slugify(prompt);
  if (format === "md") {
    download(`${slug}.md`, buildMarkdownReport(prompt, result, durationMs), "text/markdown");
  } else if (format === "json") {
    download(`${slug}.json`, JSON.stringify({ prompt, durationMs, ...result }, null, 2), "application/json");
  } else {
    download(`${slug}.txt`, buildTextReport(prompt, result, durationMs), "text/plain");
  }
}
