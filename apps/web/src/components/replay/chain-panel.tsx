"use client";

import { useEffect, useRef, useState } from "react";
import { delayColor } from "@/lib/replay/colors";
import { type ChainDetail, type ChainLeg, delayOrigin, formatClock } from "@/lib/replay/model";

const rgb = (minutes: number) => {
  const [r, g, b] = delayColor(minutes);
  return `rgb(${r} ${g} ${b})`;
};

function lateLabel(minutes: number) {
  if (minutes <= 0) return "on time";
  return `${minutes} min late`;
}

interface ChainPanelProps {
  detail: ChainDetail;
  /** The airport this replay is about, e.g. "DFW". */
  replayAirport: string;
  timeZoneLabel: string;
  onClose: () => void;
  /** When opened from "Hit hardest": step to the next airport's biggest chain. */
  next?: { code: string; onNext: () => void };
  /** The "Hit hardest" airport that opened the panel; focus returns to its row on close. */
  returnFocusTo?: string;
}

export function ChainPanel({
  detail,
  replayAirport,
  timeZoneLabel,
  onClose,
  next,
  returnFocusTo,
}: ChainPanelProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Move focus into the panel when it opens, so keyboard and screen-reader users land on
  // it, and hand it back on close. A "Hit hardest" row that opened it is re-rendered while
  // the panel is open, so focus returns to the new row for the same airport.
  const panel = useRef<HTMLElement>(null);
  // Read during the first render: by the time effects run, the row that opened the panel
  // has already been removed and focus has fallen back to the page.
  const [opener] = useState(() =>
    typeof document !== "undefined" && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  // The latest opening airport, read when the panel closes ("Next" can change it).
  const returnTo = useRef(returnFocusTo);
  returnTo.current = returnFocusTo;
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    return () => {
      const code = returnTo.current ?? opener?.dataset.openChain;
      // A task, not an animation frame: the rows are already back, and a still page may not
      // draw another frame for a while.
      setTimeout(() => {
        // The phone, tablet and desktop lists all exist; only one is visible.
        const row = code
          ? [...document.querySelectorAll<HTMLElement>(`[data-open-chain="${code}"]`)].find(
              (r) => r.offsetParent !== null,
            )
          : undefined;
        (row ?? (opener?.isConnected ? opener : null))?.focus({ preventScroll: true });
      }, 0);
    };
  }, [opener]);

  // A soft fade at the bottom while there is more to scroll to.
  const [more, setMore] = useState(false);
  const checkMore = () => {
    const el = panel.current;
    if (el) setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 8);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measured when the chain changes
  useEffect(checkMore, [detail]);

  const isChain = detail.legs.length > 1;
  const first = detail.legs[0];
  const last = detail.legs[detail.legs.length - 1];
  // Any plane can be clicked, so some chains began elsewhere; say so instead of letting
  // them pass as part of this airport's story.
  const elsewhere = isChain && detail.sourceAirport !== replayAirport;

  return (
    <aside
      ref={panel}
      tabIndex={-1}
      data-chain-panel
      aria-label="Delay chain"
      onScroll={checkMore}
      // Phones: just above the timeline (its 115px plus a gap), so play and the slider
      // stay usable while reading; short enough to leave some map showing.
      className="absolute inset-x-3 bottom-32 z-10 max-h-[40dvh] overflow-y-auto rounded-2xl border border-white/10 bg-slate-950/90 p-5 shadow-2xl outline-none backdrop-blur-md sm:inset-x-auto sm:top-32 sm:right-6 sm:bottom-auto sm:max-h-[60vh] sm:w-96"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-sky-300/80">
            {elsewhere
              ? `Not part of ${replayAirport}'s ripple`
              : isChain
                ? "Delay chain"
                : "Flight"}
          </p>
          {/* Lead with the story; the tail number is a detail. */}
          <h2 className="mt-1 text-lg font-semibold tracking-tight">
            {isChain
              ? `Carried from ${detail.sourceAirport} to ${last.dest}`
              : `${first.airline} ${first.flightNumber}, ${first.origin} → ${first.dest}`}
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {detail.tail ? `Aircraft ${detail.tail}` : "Unknown aircraft"}
          </p>
          {!isChain && (
            <p className="mt-2 text-sm text-slate-400">
              This plane wasn't carrying {replayAirport}'s delay. The orange and red trails show the
              planes that were.
            </p>
          )}
          {isChain && (
            <p className="mt-2 text-sm text-slate-400">
              Delay began at {detail.sourceAirport}
              {elsewhere && (
                <>
                  , <span className="text-slate-100">not {replayAirport}</span>: one of the day's
                  other delays
                </>
              )}
              . Passed on <span className="text-slate-100">{detail.totalCarried} min</span> of delay
              across {detail.legs.length - 1} later{" "}
              {detail.legs.length === 2 ? "flight" : "flights"}.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="grid size-8 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-white/10 hover:text-slate-100"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <ol className="mt-4 space-y-3">
        {detail.legs.map((leg, i) => (
          <Leg key={leg.index} leg={leg} first={i === 0} isChain={isChain} />
        ))}
      </ol>

      <p className="mt-3 text-[11px] text-slate-400">All times {timeZoneLabel}.</p>

      {isChain && detail.after && detail.after.carried === 0 && (
        <p className="mt-3 border-t border-white/10 pt-3 text-xs text-slate-400">
          The chain ends here. The plane's next flight, {detail.after.origin} → {detail.after.dest},{" "}
          {detail.after.depDelay > 0
            ? `left ${lateLabel(detail.after.depDelay)} for new reasons: none of this delay carried on.`
            : "left on time: spare time on the ground soaked up the delay."}
        </p>
      )}

      {next && (
        <button
          type="button"
          onClick={next.onNext}
          className="mt-4 flex w-full items-center justify-between rounded-xl bg-white/[0.06] px-3 py-2.5 text-left text-sm text-slate-200 transition hover:bg-white/10"
        >
          <span>Next: the biggest chain through {next.code}</span>
          <span aria-hidden="true">→</span>
        </button>
      )}

      {more && (
        <div
          aria-hidden="true"
          className="pointer-events-none sticky -bottom-5 -mx-5 -mb-5 h-10 bg-gradient-to-t from-slate-950 to-transparent"
        />
      )}
    </aside>
  );
}

function Leg({ leg, first, isChain }: { leg: ChainLeg; first: boolean; isChain: boolean }) {
  const origin = first && isChain ? delayOrigin(leg) : null;
  return (
    <li className="relative rounded-xl bg-white/[0.04] p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-medium">
          {leg.origin} <span className="text-slate-400">→</span> {leg.dest}
        </p>
        <p className="text-xs text-slate-400">
          {leg.airline} {leg.flightNumber} · {formatClock(leg.schedDep)}
        </p>
      </div>
      <p className="mt-1 text-sm" style={{ color: rgb(leg.depDelay) }}>
        Left {lateLabel(leg.depDelay)}
      </p>
      {origin && origin.minutes > 0 && (
        // Where the chain's delay was born, so "Delay began at ORD" above makes sense even
        // when this first flight came from somewhere else.
        <p className="mt-1 flex items-center gap-2 text-xs leading-relaxed text-sky-200">
          <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-sky-300" />
          {origin.at === "landing"
            ? `Delay began here: ${origin.minutes} min lost in the air before landing at ${leg.dest}.`
            : `Delay began here: ${origin.minutes} min of new delay leaving ${leg.origin}.`}
        </p>
      )}
      {!first && leg.inbound > 0 && (
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          Plane arrived {leg.inbound} min late
          {leg.absorbed > 0 && <>, {leg.absorbed} absorbed on the ground</>}, {leg.carried} passed
          on{leg.newDelay > 0 && <>, plus {leg.newDelay} min new delay here</>}.
        </p>
      )}
    </li>
  );
}
