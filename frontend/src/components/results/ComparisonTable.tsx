interface Table {
  headers: string[];
  rows: string[][];
}

export function ComparisonTable({ table }: { table: Table }) {
  return (
    <div className="overflow-x-auto rounded-xl2 border border-surface-border">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-surface-border bg-white/[0.02]">
            {table.headers.map((h) => (
              <th key={h} className="px-4 py-3 font-mono text-[11px] uppercase tracking-wide text-ink-faint">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => (
            <tr key={i} className="border-b border-surface-border/60 last:border-0 hover:bg-white/[0.02]">
              {row.map((cell, j) => (
                <td key={j} className={j === 0 ? "px-4 py-3 font-medium text-ink" : "px-4 py-3 text-ink-muted"}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
