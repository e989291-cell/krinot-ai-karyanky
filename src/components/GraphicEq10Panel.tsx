import { RotateCcw, Sliders } from "lucide-react";
import { useMemo } from "react";
import { DEFAULT_EQ10, EQ10_LABELS, TrackId } from "../types/studio";

interface GraphicEq10PanelProps {
  activeTrack: TrackId;
  onSelectTrack: (track: TrackId) => void;
  values: number[];
  onChangeValues: (next: number[]) => void;
}

const EQ_PRESETS: Array<{ id: string; label: string; gains: number[] }> = [
  { id: "flat", label: "שטוח (0 dB)", gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: "warm-radio", label: "רדיו חם", gains: [2, 3, 2, 1, 0, 1, 2, 2, 1, 0] },
  { id: "vocal-clarity", label: "בהירות קריינות", gains: [-3, -2, -1, 0, 1, 2, 4, 4, 3, 1] },
  { id: "deep-bass", label: "בס עמוק", gains: [6, 5, 4, 2, 0, -1, 0, 1, 2, 2] },
  { id: "master-polish", label: "מאסטר אולפן", gains: [3, 2, 1, -1, 0, 1, 2, 3, 4, 3] },
  { id: "ivr-phone", label: "טלפון / מרכזייה", gains: [-8, -6, -3, 1, 3, 4, 3, 1, -4, -7] },
];

const TRACK_LABELS: Array<{ id: TrackId; label: string }> = [
  { id: "voice", label: "ערוץ קריינות" },
  { id: "music", label: "מוזיקת רקע 1" },
  { id: "sfx", label: "שכבה 2 / אפקטים" },
];

export default function GraphicEq10Panel({
  activeTrack,
  onSelectTrack,
  values,
  onChangeValues,
}: GraphicEq10PanelProps) {
  const safeValues = useMemo(() => {
    const arr = Array.isArray(values) && values.length === 10 ? values : DEFAULT_EQ10;
    return arr.map((v) => Math.max(-12, Math.min(12, Number(v) || 0)));
  }, [values]);

  const handleBandChange = (idx: number, gain: number) => {
    const next = [...safeValues];
    next[idx] = Math.max(-12, Math.min(12, gain));
    onChangeValues(next);
  };

  // Build smooth SVG response curve path (width 600 x height 96)
  const curvePaths = useMemo(() => {
    const w = 600;
    const h = 96;
    const midY = h / 2;
    const padX = 20;
    const stepX = (w - padX * 2) / 9;

    const pts = safeValues.map((db, idx) => ({
      x: padX + idx * stepX,
      y: midY - (db / 12) * (h * 0.4),
    }));

    let line = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = (p0.x + p1.x) / 2;
      line += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }

    const area = `${line} L ${pts[pts.length - 1].x} ${midY} L ${pts[0].x} ${midY} Z`;
    return { line, area, pts, midY, w, h };
  }, [safeValues]);

  return (
    <section className="rounded-xl border border-[#272C37] bg-[#161920] p-4 sm:p-5 space-y-4">
      {/* Header & Track Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Sliders className="h-4 w-4 studio-accent-text" />
            <span>אקולייזר גרפי מתקדם — 10 ערוצים (לכל שכבה בנפרד)</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            כוונון מדויק מ־31Hz עד 16kHz בזמן אמת בהשמעה ובייצוא קובץ ה-WAV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-[#272C37] bg-[#0F1115] p-1">
            {TRACK_LABELS.map((t) => {
              const active = activeTrack === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTrack(t.id)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? "studio-accent-btn"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onChangeValues([...DEFAULT_EQ10])}
            title="אפס את כל 10 הערוצים"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>איפוס</span>
          </button>
        </div>
      </div>

      {/* Presets Row */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold text-slate-400 ml-1">מצבים מוכנים:</span>
        {EQ_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => onChangeValues([...preset.gains])}
            className="rounded-lg border border-[#272C37] bg-[#0F1115] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-amber-400/60 hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Live SVG Frequency Response Curve */}
      <div className="rounded-xl border border-[#272C37] bg-[#0F1115] px-3 py-2 overflow-hidden">
        <svg
          viewBox={`0 0 ${curvePaths.w} ${curvePaths.h}`}
          className="h-24 w-full"
          aria-label="עקומת תגובת תדר של ה-EQ"
        >
          <defs>
            <linearGradient id={`eqFill-${activeTrack}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--studio-accent)" stopOpacity="0.42" />
              <stop offset="100%" stopColor="var(--studio-accent)" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {/* Horizontal grid lines */}
          {[-12, -6, 0, 6, 12].map((db) => {
            const y = curvePaths.midY - (db / 12) * (curvePaths.h * 0.4);
            return (
              <line
                key={db}
                x1="12"
                y1={y}
                x2={curvePaths.w - 12}
                y2={y}
                stroke={db === 0 ? "var(--studio-border-strong)" : "var(--studio-border)"}
                strokeDasharray={db === 0 ? undefined : "3 4"}
                strokeWidth={db === 0 ? "1.4" : "0.8"}
              />
            );
          })}
          <path d={curvePaths.area} fill={`url(#eqFill-${activeTrack})`} />
          <path
            d={curvePaths.line}
            fill="none"
            stroke="var(--studio-accent-bright)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {curvePaths.pts.map((pt, i) => (
            <circle
              key={i}
              cx={pt.x}
              cy={pt.y}
              r="3.8"
              fill="var(--studio-surface)"
              stroke="var(--studio-accent-bright)"
              strokeWidth="2"
            />
          ))}
        </svg>
      </div>

      {/* 10 Vertical Interactive Faders (LTR order for acoustic low-to-high clarity) */}
      <div dir="ltr" className="overflow-x-auto pb-1">
        <div className="grid grid-cols-10 gap-2 min-w-[600px] rounded-xl border border-[#272C37] bg-[#0F1115] px-3 py-4">
          {EQ10_LABELS.map((freqLabel, idx) => {
            const val = safeValues[idx];
            return (
              <div key={freqLabel} className="flex flex-col items-center gap-2">
                <span
                  className={`font-mono text-[11px] font-bold tabular-nums ${
                    val > 0
                      ? "text-emerald-400"
                      : val < 0
                        ? "text-rose-400"
                        : "text-slate-400"
                  }`}
                >
                  {val > 0 ? `+${val}` : val}
                </span>

                <div className="flex h-[122px] w-full items-center justify-center">
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={val}
                    aria-label={`ערוץ תדר ${freqLabel} הרץ`}
                    onChange={(e) => handleBandChange(idx, Number(e.target.value))}
                    className="eq-vertical-slider"
                  />
                </div>

                <div className="text-center leading-tight">
                  <span className="font-mono text-[11px] font-semibold text-slate-200">
                    {freqLabel}
                  </span>
                  <span className="block text-[9px] text-slate-500">Hz</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
