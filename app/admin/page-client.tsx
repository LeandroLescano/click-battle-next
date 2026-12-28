"use client";

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  ChartDataset,
  Point,
  Filler,
  ScriptableContext,
  ChartOptions,
  BarElement,
  ArcElement
} from "chart.js";
import {usePathname, useRouter, useSearchParams} from "next/navigation";
import React, {useMemo} from "react";
import {Bar, Line, Doughnut} from "react-chartjs-2";

import {
  formatDateInput,
  formatRoomDate,
  previousPeriod,
  recentPeriod,
  resolveRoomPeriod,
  type RoomPeriod
} from "lib/game/adminDateRange";
import {summarizeRooms} from "lib/game/adminRoomStats";
import {DEFAULT_GAME_MODE, getGameModeLabelKey} from "lib/game/gameModes";
import {getRoomGameModeBreakdown} from "lib/game/roomGameModes";
import {recordedCount} from "lib/game/roomHistory";

import {handjetFont} from "../fonts";

import {MetricIcon, MetricSymbol} from "./MetricIcon";
import {useRoomAnalytics} from "./useRoomAnalytics";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Filler,
  Title,
  Tooltip,
  Legend
);

const gradientFilter = (
  context: ScriptableContext<"line"> | ScriptableContext<"bar">,
  color: string
) => {
  if (!context.chart.chartArea) return;

  const {
    ctx,
    chartArea: {top, bottom}
  } = context.chart;
  const gradientBg = ctx.createLinearGradient(0, top, 0, bottom);
  gradientBg.addColorStop(0, color);
  gradientBg.addColorStop(1, "rgba(0,0,0,0)");
  return gradientBg;
};

const chartFont = {family: handjetFont.style.fontFamily, size: 17};
const chartTextColor = "rgba(200, 214, 250, 0.9)";
const chartGridColor = "rgba(200, 214, 250, 0.14)";

// Chart.js already coalesces responsive events. A delayed resize can still
// call update() on a destroyed chart after a date or viewport change.
const commonLineOpts = (): ChartOptions<"line"> => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      position: "bottom",
      labels: {
        boxHeight: 8,
        boxWidth: 8,
        usePointStyle: true,
        color: chartTextColor,
        font: chartFont
      }
    },
    tooltip: {
      bodyFont: chartFont,
      titleFont: chartFont,
      footerFont: chartFont,
      backgroundColor: "rgba(25, 25, 25, 0.92)",
      borderColor: "rgba(200, 214, 250, 0.35)",
      borderWidth: 1,
      titleColor: chartTextColor,
      bodyColor: chartTextColor
    }
  },
  interaction: {
    intersect: false,
    mode: "index"
  },
  scales: {
    x: {
      offset: true,
      grid: {color: chartGridColor},
      ticks: {color: chartTextColor, font: chartFont}
    },
    y: {
      beginAtZero: true,
      grid: {color: chartGridColor},
      ticks: {color: chartTextColor, font: chartFont, precision: 0}
    }
  }
});

const commonBarOpts = (wholeNumbers = false): ChartOptions<"bar"> => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      position: "bottom",
      labels: {
        boxHeight: 8,
        boxWidth: 8,
        color: chartTextColor,
        font: chartFont
      }
    },
    tooltip: {
      bodyFont: chartFont,
      titleFont: chartFont,
      footerFont: chartFont,
      backgroundColor: "rgba(25, 25, 25, 0.92)",
      borderColor: "rgba(200, 214, 250, 0.35)",
      borderWidth: 1,
      titleColor: chartTextColor,
      bodyColor: chartTextColor
    }
  },
  interaction: {
    intersect: false,
    mode: "index"
  },
  scales: {
    x: {
      grid: {display: false},
      ticks: {color: chartTextColor, font: chartFont}
    },
    y: {
      beginAtZero: true,
      grid: {color: chartGridColor},
      ticks: {
        color: chartTextColor,
        font: chartFont,
        precision: wholeNumbers ? 0 : undefined
      }
    }
  }
});

const commonHorizontalBarOpts = (): ChartOptions<"bar"> => ({
  ...commonBarOpts(),
  indexAxis: "y",
  plugins: {
    ...commonBarOpts().plugins,
    legend: {
      display: false
    }
  }
});

const commonDoughnutOpts = (): ChartOptions<"doughnut"> => ({
  cutout: "62%",
  maintainAspectRatio: false,
  responsive: true,
  plugins: {
    legend: {
      position: "bottom",
      labels: {
        boxHeight: 8,
        boxWidth: 8,
        color: chartTextColor,
        font: chartFont
      }
    },
    tooltip: {
      bodyFont: chartFont,
      titleFont: chartFont,
      footerFont: chartFont,
      backgroundColor: "rgba(25, 25, 25, 0.92)",
      borderColor: "rgba(200, 214, 250, 0.35)",
      borderWidth: 1,
      titleColor: chartTextColor,
      bodyColor: chartTextColor
    }
  },
  interaction: {
    intersect: false,
    mode: "index"
  }
});

const getModeLabel = (mode?: string) =>
  getGameModeLabelKey(
    mode === "reaction" || mode === "classic-speed" ? mode : DEFAULT_GAME_MODE
  );

type StatCardProps = {
  helper: string;
  icon: MetricSymbol;
  label: string;
  tone: "blue" | "green" | "pink" | "violet";
  value: number | string;
};

type ChartValues = {
  labels: string[];
  datasets: {label?: string; data: (number | Point | null)[]}[];
};

function DataTable({data, title}: {data: ChartValues; title: string}) {
  const [open, setOpen] = React.useState(false);
  const id = React.useId();

  return (
    <div className="mt-3">
      <button
        type="button"
        className="min-h-11 rounded-md border border-primary-200/60 px-3 py-2 text-base font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((previous) => !previous)}
      >
        {open ? "Hide data" : "Show data"}
        <span className="sr-only"> for {title}</span>
      </button>
      {open && (
        <div
          id={id}
          tabIndex={0}
          role="region"
          aria-label={`${title} values`}
          className="mt-2 max-h-72 overflow-auto rounded-md border border-primary-300/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <table
            className="w-full text-right font-handjet text-base tabular-nums text-white"
            aria-label={title}
          >
            <thead className="sticky top-0 bg-[#252843]">
              <tr>
                <th scope="col" className="p-2 text-left">
                  Category
                </th>
                {data.datasets.map(({label}) => (
                  <th key={label} scope="col" className="p-2">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.labels.map((label, index) => (
                <tr key={label} className="odd:bg-white/10">
                  <th scope="row" className="p-2 text-left">
                    {label}
                  </th>
                  {data.datasets.map((series) => {
                    const point = series.data[index];
                    const value = typeof point === "number" ? point : point?.y;
                    return (
                      <td key={series.label} className="p-2">
                        {value != null && Number.isFinite(value)
                          ? formatMetric(value)
                          : "—"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

type ChartPanelProps = {
  children: React.ReactElement<{data?: ChartValues; "aria-label"?: string}>;
  className?: string;
  helper: string;
  icon?: MetricSymbol;
  tall?: boolean;
  title: string;
};

const toneStyles: Record<StatCardProps["tone"], string> = {
  blue: "from-primary-100 to-primary-200 text-primary-700 dark:from-primary-700 dark:to-primary-600 dark:text-primary-100",
  green:
    "from-emerald-100 to-emerald-200 text-emerald-900 dark:from-emerald-950 dark:to-emerald-900 dark:text-emerald-100",
  pink: "from-pink-100 to-pink-200 text-pink-900 dark:from-pink-950 dark:to-pink-900 dark:text-pink-100",
  violet:
    "from-violet-100 to-violet-200 text-violet-900 dark:from-violet-950 dark:to-violet-900 dark:text-violet-100"
};

const attendancePanelClass =
  "space-y-2 rounded-lg border border-primary-300/60 bg-primary-100/80 p-4 dark:bg-primary-700/70";
const chartPanelClass =
  "rounded-lg border border-primary-300/40 bg-primary-700/90 p-4 shadow-sm backdrop-blur-[1px] dark:border-primary-300/25 dark:bg-primary-700/80";

const formatMetric = (value: number) =>
  new Intl.NumberFormat("en", {maximumFractionDigits: 1}).format(value);

const formatRate = (value: number | null) =>
  value == null ? "—" : formatMetric(value * 100) + "%";

const hasChartValues = (data: {datasets: {data: unknown[]}[]}) =>
  data.datasets.some((dataset) =>
    dataset.data.some((value) => typeof value === "number" && value > 0)
  );

const AdminClientPage = ({uid}: {uid: string}) => {
  const router = useRouter();
  const params = useSearchParams();
  const pathname = usePathname();
  const today = formatDateInput(new Date());
  const {period, invalid} = useMemo(
    () =>
      resolveRoomPeriod(
        params.get("start"),
        params.get("end"),
        params.get("range") === "all",
        new Date(today + "T12:00:00")
      ),
    [params, today]
  );
  const previous = previousPeriod(period);
  const filterSummary = period
    ? period.start + " to " + period.end
    : "All saved rooms";
  const {rooms, pending, failed, retry, liveCount, preferences} =
    useRoomAnalytics(uid, period);
  const designPreferences = preferences ?? [];
  const summary = useMemo(() => summarizeRooms(rooms, period), [rooms, period]);
  const allGames = rooms.flatMap((room) => room.gamesPlayed);
  const classicGames = allGames.filter(
    (game) => (game.gameMode ?? DEFAULT_GAME_MODE) === "classic-speed"
  );
  const reactionGames = allGames.filter((game) => game.gameMode === "reaction");
  const reactionGamesWithFastest = reactionGames.filter(
    (game) =>
      typeof game.fastestReactionMs === "number" &&
      Number.isFinite(game.fastestReactionMs) &&
      game.fastestReactionMs >= 0
  );
  const avgFastestReactionMs =
    reactionGamesWithFastest.length > 0
      ? reactionGamesWithFastest.reduce(
          (acc, game) => acc + (game.fastestReactionMs ?? 0),
          0
        ) / reactionGamesWithFastest.length
      : 0;
  const falseStartTotal = reactionGames.reduce(
    (acc, game) => acc + (game.falseStarts ?? 0),
    0
  );
  const roomsAndPlayersData = useMemo(() => {
    const labels = summary.daily.map((d) => d.label);
    const datasets: ChartDataset<"line", (number | Point | null)[]>[] = [];
    const playedGames = summary.daily.map((d) => d.games);
    const roomsCreated = summary.daily.map((d) => d.rooms);
    const commonOpts = {
      fill: true,
      tension: 0.3
    };

    datasets.push({
      label: "Saved rooms",
      data: roomsCreated,
      borderColor: "#90cafa",
      pointStyle: "circle",
      backgroundColor: (ctx) =>
        gradientFilter(ctx, "rgba(120, 180, 255, 0.25)"),
      ...commonOpts
    });
    datasets.push({
      label: "Games played",
      data: playedGames,
      borderColor: "#ffb1de",
      pointStyle: "rectRot",
      backgroundColor: (ctx) => gradientFilter(ctx, "rgba(255,177,222,0.18)"),
      ...commonOpts
    });
    datasets.push({
      label: "Rooms with a rematch",
      data: summary.daily.map((d) => d.repeating),
      borderColor: "#ffda84",
      pointStyle: "triangle",
      fill: false,
      borderDash: [10],
      borderWidth: 1
    });

    return {labels, datasets};
  }, [summary]);
  // Two one-day series with the same count would hide each other.
  const singleDay = useMemo(() => {
    if (roomsAndPlayersData.labels.length !== 1) return null;
    return {
      labels: roomsAndPlayersData.labels,
      datasets: roomsAndPlayersData.datasets.map(
        ({data, label, borderColor}) => ({
          label,
          data,
          backgroundColor:
            typeof borderColor === "string" ? borderColor : chartTextColor
        })
      )
    };
  }, [roomsAndPlayersData]);

  const playersPerGameData = useMemo(() => {
    const labels = summary.daily.map((d) => d.label);
    const datasets: ChartDataset<"bar", (number | Point | null)[]>[] = [];
    datasets.push({
      label: "Avg players per game",
      data: summary.daily.map((d) => d.playerAverage),
      borderColor: "rgb(0, 255, 187)",
      borderWidth: 1,
      backgroundColor: (ctx) => gradientFilter(ctx, "rgba(0, 255, 187,0.5)")
    });

    return {labels, datasets};
  }, [summary]);

  const gamesData = useMemo(() => {
    const datasets: ChartDataset<"bar", (number | Point | null)[]>[] = [];
    const labels = classicGames.map((_, index) => `G${index + 1}`);
    const clicks = [];
    const numberOfUsers = [];
    const timers = [];

    for (const game of classicGames) {
      clicks.push(game.timer > 0 ? game.maxClicks / game.timer : null);
      numberOfUsers.push(recordedCount(game.numberOfUsers));
      timers.push(game.timer > 0 ? game.timer : null);
    }

    datasets.push({
      label: `Number of users`,
      data: numberOfUsers,
      backgroundColor: "#ffb1de"
    });
    datasets.push({
      label: "Best CPS",
      data: clicks,
      backgroundColor: "#7afae0"
    });
    datasets.push({
      label: "Duration (s)",
      data: timers,
      backgroundColor: "#9fc3ff"
    });

    return {labels, datasets};
  }, [classicGames]);

  const reactionOutcomesData = useMemo(() => {
    const validReactions = reactionGames.reduce(
      (acc, game) => acc + (game.validReactions ?? 0),
      0
    );
    const falseStarts = reactionGames.reduce(
      (acc, game) => acc + (game.falseStarts ?? 0),
      0
    );
    const noReactions = reactionGames.reduce(
      (acc, game) => acc + (game.noReactions ?? 0),
      0
    );

    return {
      labels: ["Valid", "False start", "No reaction"],
      datasets: [
        {
          label: "Players",
          data: [validReactions, falseStarts, noReactions],
          backgroundColor: [
            "rgba(0, 255, 187, 0.35)",
            "rgba(255, 99, 132, 0.35)",
            "rgba(200, 214, 250, 0.22)"
          ],
          borderColor: [
            "rgb(0, 255, 187)",
            "rgb(255, 99, 132)",
            "rgba(200, 214, 250, 0.75)"
          ],
          borderWidth: 1
        }
      ]
    };
  }, [reactionGames]);

  const reactionInputData = useMemo(() => {
    const clickInputs = reactionGames.reduce(
      (acc, game) => acc + (game.clickInputs ?? 0),
      0
    );
    const tapInputs = reactionGames.reduce(
      (acc, game) => acc + (game.tapInputs ?? 0),
      0
    );
    const keyInputs = reactionGames.reduce(
      (acc, game) => acc + (game.keyInputs ?? 0),
      0
    );

    return {
      labels: ["Click", "Tap", "Key"],
      datasets: [
        {
          label: "Inputs",
          data: [clickInputs, tapInputs, keyInputs],
          backgroundColor: [
            "rgba(89, 67, 255, 0.35)",
            "rgba(0, 255, 187, 0.35)",
            "rgba(255, 214, 10, 0.35)"
          ],
          borderColor: [
            "rgb(89, 67, 255)",
            "rgb(0, 255, 187)",
            "rgb(255, 214, 10)"
          ],
          borderWidth: 1
        }
      ]
    };
  }, [reactionGames]);

  const roomCapacityData = useMemo(() => {
    const {capacities} = summary;
    return {
      labels: Object.keys(capacities).map((size) =>
        size === "1" ? "1 player" : size + " players"
      ),
      datasets: [
        {
          label: "Rooms",
          data: Object.values(capacities),
          backgroundColor: "rgba(200, 214, 250, 0.3)",
          borderColor: "rgba(200, 214, 250, 0.8)",
          borderWidth: 1
        }
      ]
    };
  }, [summary]);

  const gamesByModeData = useMemo(() => {
    const counts = rooms
      .flatMap((room) =>
        room.gamesPlayed.map((game) => game.gameMode ?? room.gameMode)
      )
      .reduce<Record<string, number>>((acc, mode) => {
        const normalizedMode = getModeLabel(mode);
        acc[normalizedMode] = (acc[normalizedMode] ?? 0) + 1;
        return acc;
      }, {});

    return {
      labels: Object.keys(counts),
      datasets: [
        {
          label: "Games",
          data: Object.values(counts),
          backgroundColor: [
            "rgba(89, 67, 255, 0.35)",
            "rgba(0, 255, 187, 0.35)"
          ],
          borderColor: ["rgb(89, 67, 255)", "rgb(0, 255, 187)"],
          borderWidth: 1
        }
      ]
    };
  }, [rooms]);

  const designPreferencesData = useMemo(() => {
    const datasets: ChartDataset<"doughnut", (number | Point | null)[]>[] = [];
    const labels = ["Yes", "No"];

    const data = designPreferences.reduce(
      (acc, dp) => {
        acc[dp.likesNewDesign ? 0 : 1] += 1;
        return acc;
      },
      [0, 0]
    );

    datasets.push({
      label: "Votes",
      data,
      backgroundColor: ["rgba(54, 162, 235, 0.2)", "rgba(255, 99, 132, 0.2)"],
      borderColor: ["rgba(54, 162, 235, 1)", "rgba(255, 99, 132, 1)"],
      borderWidth: 1
    });

    return {labels, datasets};
  }, [designPreferences]);

  const replaceSearch = (search: URLSearchParams) => {
    const queryString = search.toString();
    router.replace(queryString ? `${pathname}?${queryString}` : pathname);
  };

  const applyPeriod = (next: RoomPeriod) => {
    const search = new URLSearchParams(params);
    search.delete("range");
    search.set("start", next.start);
    search.set("end", next.end);
    replaceSearch(search);
  };
  const handleChangeDate = (value: string, field: "start" | "end") => {
    if (!value) {
      const search = new URLSearchParams(params);
      search.delete(field);
      replaceSearch(search);
      return;
    }
    const range = {...(period ?? recentPeriod(7)), [field]: value};
    if (range.start > range.end)
      range[field === "start" ? "end" : "start"] = value;
    applyPeriod(range);
  };
  const handleAllTime = () => {
    const search = new URLSearchParams(params);
    search.delete("start");
    search.delete("end");
    search.set("range", "all");
    replaceSearch(search);
  };

  return (
    <main className="admin-grid-background min-h-dvh overflow-y-auto p-3 text-primary-700 dark:text-primary-100 md:p-6">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
        <section className="rounded-lg border border-primary-300/40 bg-primary-100/85 p-4 shadow-sm backdrop-blur-[1px] dark:border-primary-300/25 dark:bg-primary-700/65 md:p-5">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase text-primary-400 dark:text-primary-200">
                Admin
              </p>
              <h1 className="mt-1 text-3xl font-bold leading-none md:text-5xl">
                Room analytics
              </h1>
              <p className="mt-2 text-base text-primary-500/80 dark:text-primary-100/70 md:text-xl">
                Only rooms with a recorded creation date are shown, grouped by
                day in your local time. Rooms closed in the first 30 seconds
                without a game may be missing. Durations require a recorded
                exit.
              </p>
            </div>

            <div className="flex w-full flex-col gap-3 xl:max-w-2xl">
              <div className="grid gap-3 md:grid-cols-2">
                <label className="flex flex-col gap-1 text-xs font-bold uppercase text-primary-500 dark:text-primary-100">
                  From
                  <input
                    type="date"
                    className="h-11 rounded-md border border-primary-300 bg-primary-50 px-3 text-base text-primary-700 outline-none transition focus:border-primary-500 focus:ring-2 focus:ring-primary-300/40 dark:bg-primary-700 dark:text-primary-100"
                    value={period?.start ?? ""}
                    onChange={(e) => handleChangeDate(e.target.value, "start")}
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-bold uppercase text-primary-500 dark:text-primary-100">
                  To
                  <input
                    type="date"
                    className="h-11 rounded-md border border-primary-300 bg-primary-50 px-3 text-base text-primary-700 outline-none transition focus:border-primary-500 focus:ring-2 focus:ring-primary-300/40 dark:bg-primary-700 dark:text-primary-100"
                    value={period?.end ?? ""}
                    onChange={(e) => handleChangeDate(e.target.value, "end")}
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {[1, 7, 28, 30].map((days) => (
                  <button
                    className="rounded-md border border-primary-300 px-3 py-2 text-sm font-bold uppercase text-primary-500 transition hover:bg-primary-200 focus:outline-none focus:ring-2 focus:ring-primary-300/40 dark:text-primary-100 dark:hover:bg-primary-600"
                    key={days}
                    onClick={() => applyPeriod(recentPeriod(days))}
                    type="button"
                  >
                    {days === 1 ? "Today" : `${days} days`}
                  </button>
                ))}
                <button
                  className="rounded-md border border-primary-300 px-3 py-2 text-sm font-bold uppercase text-primary-500 transition hover:bg-primary-200 focus:outline-none focus:ring-2 focus:ring-primary-300/40 dark:text-primary-100 dark:hover:bg-primary-600"
                  onClick={handleAllTime}
                  type="button"
                >
                  All history
                </button>
                {previous && (
                  <button
                    className="rounded-md border border-primary-300 px-3 py-2 text-sm font-bold uppercase text-primary-600 hover:bg-primary-200 dark:text-primary-100 dark:hover:bg-primary-600"
                    type="button"
                    onClick={() => applyPeriod(previous)}
                  >
                    Previous period
                  </button>
                )}
                <span className="ml-auto text-sm font-bold text-primary-500/70 dark:text-primary-100/60">
                  {filterSummary}
                </span>
              </div>
            </div>
          </div>
        </section>

        {invalid && (
          <p role="alert">Invalid dates. Showing the last seven days.</p>
        )}
        {pending ? (
          <p role="status">Loading room history…</p>
        ) : failed ? (
          <div
            className="flex flex-wrap gap-3 rounded-md border border-red-500/50 bg-red-100 px-4 py-3 font-semibold text-red-900 dark:bg-red-950/70 dark:text-red-100"
            role="alert"
          >
            Could not load room history.{" "}
            <button
              type="button"
              className="font-bold underline"
              onClick={retry}
            >
              Try again
            </button>
          </div>
        ) : (
          <>
            <section
              aria-label="Room metrics"
              className="grid gap-3 md:grid-cols-2 xl:grid-cols-3"
            >
              <StatCard
                helper={
                  liveCount === null
                    ? "Live count unavailable"
                    : "All active rooms right now"
                }
                icon="open"
                label="Current rooms"
                tone="blue"
                value={liveCount ?? (liveCount === null ? "—" : "…")}
              />
              <StatCard
                helper={
                  summary.rooms - summary.playing + " without a completed game"
                }
                icon="closed"
                label="Saved rooms"
                tone="green"
                value={summary.rooms}
              />
              <StatCard
                helper={
                  summary.rooms
                    ? formatMetric(summary.games / summary.rooms) +
                      " per saved room"
                    : "No saved rooms"
                }
                icon="game"
                label="Completed games"
                tone="pink"
                value={summary.games}
              />
              <StatCard
                helper={
                  summary.playing +
                  " of " +
                  summary.rooms +
                  " saved rooms finished a game"
                }
                icon="game"
                label="First game completed"
                tone="green"
                value={formatRate(summary.playRate)}
              />
              <StatCard
                helper={
                  summary.repeating +
                  " of " +
                  summary.playing +
                  " playing rooms finished another game"
                }
                icon="chart"
                label="Rematch rate"
                tone="blue"
                value={formatRate(summary.repeatRate)}
              />
              <StatCard
                helper={
                  summary.exits +
                  " exits measured, " +
                  (summary.rooms - summary.exits) +
                  " unconfirmed"
                }
                icon="closed"
                label="Avg closed duration"
                tone="violet"
                value={
                  summary.avgMinutes == null
                    ? "—"
                    : formatMetric(summary.avgMinutes) + " min"
                }
              />
              <StatCard
                helper={
                  summary.counted +
                  " of " +
                  summary.games +
                  " games with recorded counts"
                }
                icon="chart"
                label="Players per game"
                tone="violet"
                value={
                  summary.playerAverage == null
                    ? "—"
                    : formatMetric(summary.playerAverage)
                }
              />
              <StatCard
                helper={
                  reactionGamesWithFastest.length +
                  " of " +
                  reactionGames.length +
                  " reaction games with times"
                }
                icon="bolt"
                label="Avg fastest reaction"
                tone="blue"
                value={
                  reactionGamesWithFastest.length > 0
                    ? formatMetric(avgFastestReactionMs) + " ms"
                    : "—"
                }
              />
              <StatCard
                helper="Recorded early inputs in Reaction Battle"
                icon="game"
                label="False starts"
                tone="green"
                value={falseStartTotal}
              />
            </section>

            <div className="grid gap-4 lg:grid-cols-2">
              <section
                aria-labelledby="unfinished-title"
                className={attendancePanelClass}
              >
                <h2 id="unfinished-title" className="text-2xl font-bold">
                  Rooms without a completed game
                </h2>
                {!summary.rooms ? (
                  <p>No saved rooms in this period.</p>
                ) : summary.rooms === summary.playing ? (
                  <p>Every saved room finished a game.</p>
                ) : (
                  <>
                    <p className="text-xl font-semibold">
                      {summary.rooms - summary.playing} of {summary.rooms} saved
                      rooms
                    </p>
                    <dl className="space-y-1 text-lg">
                      <div className="flex justify-between gap-3">
                        <dt>Only the host recorded</dt>
                        <dd className="font-bold">
                          {summary.unfinished.hostOnly}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt>Opponent recorded</dt>
                        <dd className="font-bold">
                          {summary.unfinished.withOpponent}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt>Attendance unknown</dt>
                        <dd className="font-bold">
                          {summary.unfinished.unknown}
                        </dd>
                      </div>
                    </dl>
                    <p>
                      Based on peak players or a timed arrival. A game may have
                      started without a saved result.
                    </p>
                  </>
                )}
              </section>
              <section
                aria-labelledby="wait-title"
                className={attendancePanelClass}
              >
                <h2 id="wait-title" className="text-2xl font-bold">
                  Time to first opponent
                </h2>
                <p className="text-xl font-semibold">
                  {summary.timed ? (
                    <>
                      <strong>{formatRate(summary.matchedRate)}</strong> within
                      two minutes ({summary.matched} of {summary.timed} timed
                      rooms). Median wait{" "}
                      {formatMetric((summary.medianMs ?? 0) / 1000)} s.
                    </>
                  ) : (
                    "No timed arrivals for this period."
                  )}
                </p>
                <p>
                  Measured in {summary.timed} of {summary.rooms} saved rooms,
                  from creation to the host seeing a second player. Excludes old
                  rooms, waits interrupted by reload and rooms without a
                  recorded arrival.
                </p>
              </section>
            </div>
            <section className="grid gap-4 xl:grid-cols-2">
              <ChartPanel
                icon="chart"
                helper="Saved rooms, games and rooms with at least two games per creation day."
                tall
                title="Rooms vs games"
              >
                {rooms.length === 0 ? (
                  <EmptyChart />
                ) : singleDay ? (
                  <Bar data={singleDay} options={commonBarOpts(true)} />
                ) : (
                  <Line data={roomsAndPlayersData} options={commonLineOpts()} />
                )}
              </ChartPanel>

              <ChartPanel
                icon="game"
                helper="Only games with a recorded player count."
                tall
                title="Player density"
              >
                {summary.counted > 0 ? (
                  <Bar data={playersPerGameData} options={commonBarOpts()} />
                ) : (
                  <EmptyChart />
                )}
              </ChartPanel>
            </section>

            <section className="grid gap-4 xl:grid-cols-3">
              <ChartPanel
                helper="Classic clicks per second, player count, and timer."
                icon="cursor"
                title="Classic game data"
              >
                {gamesData.labels.length > 0 ? (
                  <Bar data={gamesData} options={commonBarOpts()} />
                ) : (
                  <EmptyChart />
                )}
              </ChartPanel>

              <ChartPanel
                helper="Finished games by mode."
                icon="layers"
                title="Games by mode"
              >
                {gamesByModeData.labels.length > 0 ? (
                  <Doughnut
                    data={gamesByModeData}
                    options={commonDoughnutOpts()}
                  />
                ) : (
                  <EmptyChart />
                )}
              </ChartPanel>

              <ChartPanel
                helper="Design preference votes from all dates."
                icon="chart"
                title="Design feedback"
              >
                {preferences === undefined ? (
                  <p>Loading feedback…</p>
                ) : preferences === null ? (
                  <p>Feedback unavailable</p>
                ) : designPreferences.length > 0 ? (
                  <Doughnut
                    data={designPreferencesData}
                    options={commonDoughnutOpts()}
                  />
                ) : (
                  <EmptyChart />
                )}
              </ChartPanel>
            </section>

            <section className="grid gap-4 xl:grid-cols-3">
              <ChartPanel
                helper="Player outcomes across finished Reaction Battle rounds."
                icon="bolt"
                title="Reaction outcomes"
              >
                {hasChartValues(reactionOutcomesData) ? (
                  <Bar
                    data={reactionOutcomesData}
                    options={commonHorizontalBarOpts()}
                  />
                ) : (
                  <EmptyChart />
                )}
              </ChartPanel>

              <ChartPanel
                helper="How players reacted: mouse, touch, or keyboard."
                icon="keyboard"
                title="Reaction inputs"
              >
                {hasChartValues(reactionInputData) ? (
                  <Doughnut
                    data={reactionInputData}
                    options={commonDoughnutOpts()}
                  />
                ) : (
                  <EmptyChart />
                )}
              </ChartPanel>

              <ChartPanel
                helper={`Limit recorded in ${summary.knownLimits} of ${summary.rooms} saved rooms.`}
                icon="closed"
                title="Room capacity"
              >
                {hasChartValues(roomCapacityData) ? (
                  <Bar data={roomCapacityData} options={commonBarOpts(true)} />
                ) : (
                  <EmptyChart />
                )}
              </ChartPanel>
            </section>

            <section className="overflow-hidden rounded-lg border border-primary-300/45 bg-primary-50/95 shadow-sm backdrop-blur-[1px] dark:border-primary-200/30 dark:bg-[#121216]">
              <div className="flex flex-col gap-1 border-b border-primary-300/30 bg-primary-100/75 p-4 dark:border-primary-200/25 dark:bg-[#1c1c22] md:flex-row md:items-end md:justify-between">
                <div>
                  <h2 className="text-2xl font-bold md:text-4xl">Rooms</h2>
                  <p className="text-sm text-primary-500/80 dark:text-primary-100/85">
                    Saved rooms matching the selected filters. A dash means the
                    value was not recorded.
                  </p>
                </div>
                <span className="rounded-md border border-primary-300/35 bg-primary-50/70 px-3 py-1.5 text-sm font-bold uppercase text-primary-500 dark:border-primary-200/35 dark:bg-primary-700/80 dark:text-primary-50">
                  {rooms.length} rows
                </span>
              </div>

              <div
                role="region"
                aria-label="Room records"
                tabIndex={0}
                className="max-h-[620px] overflow-auto focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-500 dark:focus-visible:outline-white"
              >
                <table className="w-full min-w-[980px] table-fixed text-left font-handjet text-lg leading-6 text-primary-700 dark:text-primary-50">
                  <thead className="sticky top-0 z-10 border-b border-primary-300/35 bg-primary-200 text-base font-semibold uppercase text-primary-500 shadow-sm dark:border-primary-200/35 dark:bg-[#24242b] dark:text-primary-100">
                    <tr>
                      <th className="w-[20%] px-4 py-3" scope="col">
                        Name
                      </th>
                      <th className="w-[13%] px-4 py-3" scope="col">
                        Played modes
                      </th>
                      <th className="w-[7%] px-3 py-3 text-right" scope="col">
                        Peak
                      </th>
                      <th className="w-[7%] px-3 py-3 text-right" scope="col">
                        Limit
                      </th>
                      <th className="w-[7%] px-3 py-3 text-right" scope="col">
                        Games
                      </th>
                      <th className="w-[13%] px-4 py-3" scope="col">
                        Owner
                      </th>
                      <th className="w-[10%] px-4 py-3" scope="col">
                        Created
                      </th>
                      <th className="w-[10%] px-4 py-3" scope="col">
                        Closed
                      </th>
                      <th className="w-[8%] px-3 py-3 text-right" scope="col">
                        Duration
                      </th>
                      <th className="w-[7%] px-3 py-3 text-center" scope="col">
                        Pass
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-primary-300/15 dark:divide-primary-200/20">
                    {rooms.length === 0 ? (
                      <tr>
                        <td
                          className="px-4 py-8 text-center text-primary-500/70 dark:text-primary-100/80"
                          colSpan={10}
                        >
                          No rooms match this range.
                        </td>
                      </tr>
                    ) : (
                      rooms.map((room) => (
                        <tr
                          className="bg-primary-50/85 odd:bg-primary-100/55 hover:bg-primary-200/70 dark:bg-[#18181d] dark:odd:bg-[#202027] dark:hover:bg-primary-700/80"
                          key={room.id}
                        >
                          <td className="px-4 py-4">
                            <span className="block truncate font-semibold text-primary-700 dark:text-primary-50">
                              {room.name || "Unnamed room"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              {getRoomGameModeBreakdown(room).map(
                                ({gameMode, gamesPlayed}) => (
                                  <ModePill
                                    key={gameMode}
                                    mode={`${getModeLabel(gameMode)}${
                                      gamesPlayed > 0 ? ` · ${gamesPlayed}` : ""
                                    }`}
                                  />
                                )
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums">
                            {recordedCount(room.maxUsersConnected) ?? "—"}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums">
                            {recordedCount(room.maxUsersConfigured) ?? "—"}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums">
                            {room.gamesPlayed.length}
                          </td>
                          <td className="px-4 py-3">
                            <span className="block truncate text-primary-600 dark:text-primary-100">
                              {room.owner || "-"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <TimestampCell date={room.created} />
                          </td>
                          <td className="px-4 py-3">
                            {room.hasRecordedExit ? (
                              <TimestampCell date={room.removed} />
                            ) : (
                              "Unconfirmed"
                            )}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums">
                            {room.hasRecordedExit
                              ? `${formatMetric(Math.max(0, room.removed.getTime() - room.created.getTime()) / 60000)} min`
                              : "—"}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {room.withPassword ? "Yes" : "No"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
};

function StatCard({helper, icon, label, tone, value}: StatCardProps) {
  return (
    <article
      className={`rounded-lg border border-primary-300/35 bg-gradient-to-br p-4 shadow-sm ${toneStyles[tone]}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase opacity-70">{label}</p>
          <p className="mt-2 text-4xl font-bold leading-none md:text-5xl">
            {value}
          </p>
        </div>
        <div className="flex size-11 items-center justify-center rounded-md border border-current/25 bg-current/10">
          <MetricIcon className="text-lg" icon={icon} />
        </div>
      </div>
      <p className="mt-4 text-sm font-bold opacity-75">{helper}</p>
    </article>
  );
}

function ChartPanel({
  children,
  className = "",
  helper,
  icon = "layers",
  tall = false,
  title
}: ChartPanelProps) {
  // Only populated charts carry data. Reuse the plotted series so the
  // keyboard view cannot disagree with a filter or add another query.
  const {data} = children.props;

  return (
    <article className={`min-w-0 ${chartPanelClass} ${className}`}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-primary-100 md:text-3xl">
            {title}
          </h2>
          <p className="text-sm text-primary-100/85">{helper}</p>
        </div>
        <MetricIcon className="mt-1 text-primary-200/70" icon={icon} />
      </div>
      <div className={tall ? "h-[330px] min-h-0" : "h-[280px] min-h-0"}>
        {data ? React.cloneElement(children, {"aria-label": title}) : children}
      </div>
      {data && <DataTable data={data} title={title} />}
    </article>
  );
}

function EmptyChart() {
  return (
    <div className="flex h-full items-center justify-center rounded-md border border-dashed border-primary-300/35 text-sm font-bold uppercase text-primary-100/85">
      No data for this range
    </div>
  );
}

function ModePill({mode}: {mode: string}) {
  return (
    <span className="inline-flex max-w-full rounded-md border border-primary-300/50 bg-primary-50/80 px-2.5 py-1 text-[11px] font-semibold uppercase leading-4 text-primary-500 dark:border-primary-200/45 dark:bg-primary-600/65 dark:text-primary-50">
      {mode}
    </span>
  );
}

function TimestampCell({date}: {date: Date}) {
  const {day, time} = formatRoomDate(date);

  return (
    <span className="flex flex-col gap-0.5 tabular-nums">
      <span className="text-primary-700 dark:text-primary-50">{day}</span>
      <span className="text-xs text-primary-500/70 dark:text-primary-200">
        {time}
      </span>
    </span>
  );
}

export default AdminClientPage;
