"use client";

import type { ECElementEvent } from "echarts/core";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef } from "react";
import { EChart } from "@/components/charts/echart";
import { TableView } from "@/components/charts/table-view";
import { number, percent } from "@/components/charts/theme";
import { useChartTheme } from "@/components/charts/use-chart-theme";
import type { ReplayDayInfo } from "@/lib/replay/types";
import { useNarrow } from "./use-narrow";

interface DelayCalendarProps {
  days: { date: string; flights: number; late_share: number }[];
  replays: ReplayDayInfo[];
  /** The takeaway, read out to screen readers with the chart's name. */
  finding?: string;
}

const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

/** Every day, shaded by the share of flights that arrived 15+ min late. Replay days are ringed. */
export function DelayCalendar({ days, replays, finding }: DelayCalendarProps) {
  const theme = useChartTheme();
  const narrow = useNarrow();
  const router = useRouter();
  const replayByDate = useMemo(() => new Map(replays.map((r) => [r.date, r])), [replays]);
  const max = Math.ceil(Math.max(...days.map((d) => d.late_share)) * 10) / 10;
  const first = days[0].date;
  const last = days[days.length - 1].date;

  const option = useMemo(
    () => ({
      animation: false,
      tooltip: {
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.textPrimary, fontSize: 12 },
        formatter: (p: { data: { value: [string, number, number] } }) => {
          const [date, share, flights] = p.data.value;
          const replay = replayByDate.get(date);
          return (
            `<b>${longDate(date)}</b><br/>${percent(share)} of ${number(flights)} flights arrived late` +
            (replay ? `<br/><i>Click to watch the ${replay.airport} replay</i>` : "")
          );
        },
      },
      visualMap: {
        min: 0,
        max,
        dimension: 1,
        orient: "horizontal",
        left: "center",
        bottom: 0,
        itemWidth: 10,
        itemHeight: 160,
        text: [`${percent(max)} late`, "0%"],
        // The label shown on the key while hovering a cell; without it ECharts rounds the
        // raw share (0.55) to a whole number and shows "1".
        formatter: (value: unknown) => percent(Number(value)),
        textStyle: { color: theme.textSecondary, fontSize: 11 },
        inRange: { color: theme.sequential },
      },
      calendar: {
        range: [first, last],
        orient: narrow ? "vertical" : "horizontal",
        top: narrow ? 36 : 28,
        left: narrow ? 36 : 40,
        right: narrow ? 8 : 8,
        bottom: 56,
        cellSize: ["auto", "auto"],
        itemStyle: { color: theme.surface, borderColor: theme.surface, borderWidth: 2 },
        // Thin month dividers, so it's clear where each month starts.
        splitLine: {
          show: true,
          lineStyle: { color: theme.textPrimary, opacity: 0.55, width: 1.5 },
        },
        dayLabel: {
          firstDay: 1,
          nameMap: ["S", "M", "T", "W", "T", "F", "S"],
          color: theme.textSecondary,
          fontSize: 10,
        },
        monthLabel: { color: theme.textSecondary, fontSize: 11 },
        yearLabel: { show: false },
      },
      series: [
        {
          type: "heatmap",
          coordinateSystem: "calendar",
          data: days.map((d) => ({
            value: [d.date, d.late_share, d.flights],
            ...(replayByDate.has(d.date)
              ? {
                  itemStyle: { borderColor: theme.textPrimary, borderWidth: 2, borderRadius: 3 },
                  cursor: "pointer",
                }
              : {}),
          })),
          itemStyle: { borderRadius: 2 },
        },
      ],
    }),
    [days, first, last, max, narrow, replayByDate, theme],
  );

  // On touch screens a tap shows the day's numbers first; a second tap on the same day
  // opens its replay, so reading a value never takes the visitor off the page.
  const lastTap = useRef<string | null>(null);
  const onClick = useCallback(
    (p: ECElementEvent) => {
      const date = (p.data as { value: [string] } | undefined)?.value?.[0];
      if (!date || !replayByDate.has(date)) return;
      const touch = window.matchMedia("(pointer: coarse)").matches;
      if (touch && lastTap.current !== date) {
        lastTap.current = date;
        return;
      }
      router.push(`/replay/${date}`);
    },
    [replayByDate, router],
  );

  return (
    <>
      <EChart
        option={option}
        height={narrow ? 1040 : 320}
        label={`Calendar of each day, showing how many flights arrived late.${finding ? ` ${finding}` : ""}`}
        onClick={onClick}
      />
      <TableView
        caption="Share of US flights arriving 15+ minutes late, by day"
        columns={["Date", "Flights", "Arrived late"]}
        rows={days.map((d) => [longDate(d.date), number(d.flights), percent(d.late_share, 1)])}
      />
    </>
  );
}
