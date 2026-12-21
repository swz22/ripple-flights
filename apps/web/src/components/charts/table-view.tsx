import type React from "react";

interface TableViewProps {
  caption: string;
  columns: string[];
  rows: (string | number)[][];
}

/** Every chart's values as a plain table, for screen readers and anyone who prefers numbers. */
export function TableView({ caption, columns, rows }: TableViewProps) {
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-xs text-muted transition hover:text-foreground">
        Show as table
      </summary>
      <div className="mt-2 max-h-80 overflow-auto rounded-lg border border-current/10">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-background">
            <tr>
              {columns.map((c) => (
                <th key={c} scope="col" className="px-3 py-2 font-medium text-muted">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {rows.map((row) => (
              <tr key={String(row[0]) + String(row[1])} className="border-t border-current/5">
                {row.map((cell, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: cells are positional
                  <td key={i} className="px-3 py-1.5">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** A titled card around one chart. */
export function ChartCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-current/10 bg-white p-5 dark:bg-[#0c1220]">
      <h2 className="font-semibold tracking-tight">{title}</h2>
      {description && <p className="mt-1 text-sm leading-relaxed text-muted">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}
