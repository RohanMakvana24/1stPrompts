"use client";

export function SkeletonBlock({
  className = "",
  width,
  height,
}: {
  className?: string;
  width?: string | number;
  height?: string | number;
}) {
  return (
    <span
      aria-hidden="true"
      className={`cb-skel ${className}`}
      style={{
        width: typeof width === "number" ? `${width}px` : width,
        height: typeof height === "number" ? `${height}px` : height,
      }}
    />
  );
}

export function AdminStatsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <section
      className="metrics mb-5"
      aria-busy="true"
      aria-label="Loading statistics"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="cb-tile cb-skel-tile">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <SkeletonBlock width="58%" height={13} />
              <SkeletonBlock width="34%" height={28} />
              <SkeletonBlock width="70%" height={12} />
            </div>
            <SkeletonBlock
              width={28}
              height={28}
              className="shrink-0 rounded-full"
            />
          </div>
        </div>
      ))}
    </section>
  );
}

export function AdminTableSkeleton({
  columns,
  rows = 6,
  showCheckbox = false,
  showActions = true,
  label = "Loading table",
}: {
  columns: string[];
  rows?: number;
  showCheckbox?: boolean;
  showActions?: boolean;
  label?: string;
}) {
  return (
    <div aria-busy="true" aria-label={label}>
      <table>
        <thead>
          <tr>
            {showCheckbox && (
              <th aria-hidden="true">
                <SkeletonBlock width={16} height={16} className="rounded" />
              </th>
            )}
            {columns.map((col) => (
              <th key={col}>{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, rowIdx) => (
            <tr key={rowIdx}>
              {showCheckbox && (
                <td>
                  <SkeletonBlock width={16} height={16} className="rounded" />
                </td>
              )}
              {columns.map((col, colIdx) => {
                const isFirst = colIdx === 0;
                const isLast = showActions && colIdx === columns.length - 1;
                if (isFirst) {
                  return (
                    <td key={col}>
                      <div className="inline-flex items-center gap-2">
                        <SkeletonBlock
                          width={24}
                          height={24}
                          className="shrink-0 rounded-md"
                        />
                        <div className="flex flex-col gap-1.5">
                          <SkeletonBlock
                            width={rowIdx % 2 === 0 ? 118 : 96}
                            height={13}
                          />
                          <SkeletonBlock width={58} height={10} />
                        </div>
                      </div>
                    </td>
                  );
                }
                if (isLast) {
                  return (
                    <td key={col}>
                      <SkeletonBlock
                        width={28}
                        height={28}
                        className="rounded-lg"
                      />
                    </td>
                  );
                }
                const width =
                  colIdx === 1
                    ? 88
                    : col === "Status"
                      ? 58
                      : col === "Prompts" || col === "Sort"
                        ? 24
                        : col === "Created"
                          ? 122
                          : 54;
                return (
                  <td key={col}>
                    <SkeletonBlock
                      width={width}
                      height={col === "Status" ? 22 : 13}
                      className={col === "Status" ? "rounded-full" : ""}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AdminGridSkeleton({
  cards = 6,
  label = "Loading cards",
}: {
  cards?: number;
  label?: string;
}) {
  return (
    <div
      className="cb-skel-grid"
      aria-busy="true"
      aria-label={label}
    >
      {Array.from({ length: cards }).map((_, i) => (
        <div key={i} className="cb-skel-card">
          <SkeletonBlock width="100%" height={120} className="rounded-xl" />
          <SkeletonBlock width="62%" height={18} />
          <SkeletonBlock width="40%" height={12} />
          <div className="mt-2 flex items-center justify-between gap-2">
            <SkeletonBlock width="30%" height={12} />
            <SkeletonBlock width="24%" height={22} className="rounded-full" />
          </div>
          <div className="mt-auto flex gap-2 border-t border-[var(--cb-line)] pt-3">
            <SkeletonBlock width={64} height={28} className="rounded-full" />
            <SkeletonBlock width={54} height={28} className="rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
