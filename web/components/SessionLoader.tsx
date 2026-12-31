"use client";

export default function SessionLoader({
  label = "Verifying session",
  dark = false,
}: {
  label?: string;
  dark?: boolean;
}) {
  const ink = dark ? "#f3f7f8" : "#111318";
  const muted = dark ? "rgba(243, 247, 248, 0.58)" : "rgba(17, 19, 24, 0.52)";
  const track = dark ? "rgba(243, 247, 248, 0.14)" : "rgba(17, 19, 24, 0.1)";
  const bg = dark ? "#0c1216" : "#f4f5f7";

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center px-6 select-none"
      style={{ background: bg, color: ink }}
    >
      {/* Geometric precision mark */}
      <div className="relative flex h-20 w-20 items-center justify-center">
        {/* Outer dashed counter-rotating ring */}
        <svg
          aria-hidden="true"
          viewBox="0 0 80 80"
          className="session-loader-orbit-rev absolute inset-0 h-full w-full"
        >
          <circle
            cx="40"
            cy="40"
            r="36"
            fill="none"
            stroke={track}
            strokeWidth="1.25"
            strokeDasharray="4 6"
          />
        </svg>

        {/* Primary arc + orbiting node */}
        <svg
          aria-hidden="true"
          viewBox="0 0 80 80"
          className="session-loader-orbit absolute inset-0 h-full w-full"
        >
          <circle
            cx="40"
            cy="40"
            r="26"
            fill="none"
            stroke={track}
            strokeWidth="1.5"
          />
          <path
            d="M 40 14 A 26 26 0 0 1 66 40"
            fill="none"
            stroke={ink}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="40" cy="4" r="3" fill={ink} />
        </svg>

        {/* Breathing diamond core */}
        <span
          aria-hidden="true"
          className="session-loader-core block h-3.5 w-3.5 rounded-[3px]"
          style={{ background: ink }}
        />
      </div>

      {/* Label + scanning progress rail */}
      <p
        className="mt-6 text-[13px] font-semibold tracking-[0.06em] uppercase"
        style={{ color: ink }}
      >
        {label}
      </p>
      <div
        aria-hidden="true"
        className="mt-3 h-[2px] w-36 overflow-hidden rounded-full"
        style={{ background: track }}
      >
        <div
          className="session-loader-bar h-full w-1/2 rounded-full"
          style={{ background: ink }}
        />
      </div>
      <p className="mt-2.5 text-[11.5px]" style={{ color: muted }}>
        Securing your workspace
      </p>
    </div>
  );
}
