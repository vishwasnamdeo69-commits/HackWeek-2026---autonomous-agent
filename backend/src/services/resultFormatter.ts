import { ExtractedItem, TaskResult } from "../types";

export interface FormatInput {
  summary: string;
  extracted: ExtractedItem[];
  visitedUrls: string[];
  comparisonRows: string[][];
  screenshots: string[];
}

export function formatResult(input: FormatInput): TaskResult {
  const result: TaskResult = {
    summary: input.summary,
    extracted: input.extracted,
    visitedUrls: [...new Set(input.visitedUrls)],
    screenshots: input.screenshots,
  };

  if (input.comparisonRows.length > 1) {
    result.comparisonTable = {
      headers: ["Site", "Item", "Price"],
      rows: input.comparisonRows,
    };
  }

  return result;
}

/** Renders a TaskResult as a portable markdown execution report. */
export function toMarkdownReport(prompt: string, result: TaskResult, durationMs: number): string {
  const lines: string[] = [];
  lines.push(`# BrowserPilot AI — Execution Report`);
  lines.push("");
  lines.push(`**Task:** ${prompt}`);
  lines.push(`**Duration:** ${(durationMs / 1000).toFixed(1)}s`);
  lines.push("");
  lines.push(`## Summary`);
  lines.push(result.summary);
  lines.push("");

  if (result.comparisonTable) {
    lines.push(`## Comparison`);
    lines.push(`| ${result.comparisonTable.headers.join(" | ")} |`);
    lines.push(`| ${result.comparisonTable.headers.map(() => "---").join(" | ")} |`);
    for (const row of result.comparisonTable.rows) {
      lines.push(`| ${row.join(" | ")} |`);
    }
    lines.push("");
  }

  if (result.extracted.length) {
    lines.push(`## Extracted Data`);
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
