import { RotateCcw, Sliders } from "lucide-react";
import {
  DEFAULT_VOICE_EFFECTS,
  VOICE_EFFECT_PRESETS,
  VoiceEffectsConfig,
} from "../types/studio";

interface AdvancedEffectsPanelProps {
  title?: string;
  value: VoiceEffectsConfig;
  onChange: (next: VoiceEffectsConfig) => void;
  headerRight?: React.ReactNode;
  compact?: boolean;
}

export default function AdvancedEffectsPanel({
  title = "פאנל אפקטים מתקדם (Reverb · Delay · Pitch Shift · EQ)",
  value,
  onChange,
  headerRight,
  compact = false,
}: AdvancedEffectsPanelProps) {
  const update = (patch: Partial<VoiceEffectsConfig>) => {
    onChange({ ...value, ...patch });
  };

  const hasActiveFx =
    value.pitchSemitones !== 0 ||
    value.reverbMix > 0.01 ||
    value.delayMix > 0.01 ||
    value.eqLowDb !== 0 ||
    value.eqMidDb !== 0 ||
    value.eqHighDb !== 0;

  return (
    <div className="rounded-xl border border-[#272C37] bg-[#161920] p-4 sm:p-5 space-y-4">
      {/* Header + Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-amber-400 shrink-0" />
          <h3 className="text-sm font-bold text-white">{title}</h3>
          {hasActiveFx && (
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
              פעיל
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {headerRight}
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_VOICE_EFFECTS })}
            title="אפס את כל האפקטים"
            className="inline-flex items-center gap-1 rounded-md border border-[#272C37] bg-[#0F1115] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>אפס</span>
          </button>
        </div>
      </div>

      {/* 1-Click Effect Presets */}
      <div className="flex flex-wrap gap-1.5">
        {VOICE_EFFECT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => onChange({ ...preset.fx })}
            className="rounded-md border border-[#272C37] bg-[#0F1115] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-amber-500/60 hover:text-amber-300 transition-colors cursor-pointer"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Row 1: Pitch Shift + Reverb (Mix + Room Size) */}
      <div className={`grid grid-cols-1 ${compact ? "sm:grid-cols-3" : "md:grid-cols-3"} gap-3`}>
        {/* Pitch Shift */}
        <div className="rounded-lg border border-amber-500/30 bg-[#0F1115] p-3 space-y-1.5">
          <div className="flex justify-between text-[11px]">
            <span className="font-semibold text-amber-300">Pitch Shift (גובה צליל)</span>
            <span className="font-mono text-amber-400 tabular-nums" dir="ltr">
              {value.pitchSemitones > 0 ? `+${value.pitchSemitones}` : value.pitchSemitones} st
            </span>
          </div>
          <input
            type="range"
            min={-12}
            max={12}
            step={0.5}
            value={value.pitchSemitones}
            onChange={(e) => update({ pitchSemitones: Number(e.target.value) })}
            className="studio-slider w-full"
          />
          <div className="flex justify-between text-[10px] text-slate-500">
            <span>עמוק (-12)</span>
            <span>רגיל (0)</span>
            <span>גבוה (+12)</span>
          </div>
        </div>

        {/* Reverb Mix */}
        <div className="rounded-lg border border-sky-400/25 bg-[#0F1115] p-3 space-y-1.5">
          <div className="flex justify-between text-[11px]">
            <span className="font-semibold text-sky-300">Reverb (עוצמת הדהוד)</span>
            <span className="font-mono text-sky-400 tabular-nums">
              {Math.round(value.reverbMix * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={0.85}
            step={0.02}
            value={value.reverbMix}
            onChange={(e) => update({ reverbMix: Number(e.target.value) })}
            className="studio-slider studio-slider-cyan w-full"
          />
          <div className="flex justify-between text-[10px] text-slate-500">
            <span>יבש</span>
            <span>גודל חדר: {value.reverbDecaySec.toFixed(1)}s</span>
          </div>
        </div>

        {/* Reverb Room Size / Decay */}
        <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3 space-y-1.5">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-300">גודל חלל ההדהוד (Decay)</span>
            <span className="font-mono text-sky-300 tabular-nums">
              {value.reverbDecaySec.toFixed(1)}s
            </span>
          </div>
          <input
            type="range"
            min={0.4}
            max={4.0}
            step={0.1}
            value={value.reverbDecaySec}
            onChange={(e) => update({ reverbDecaySec: Number(e.target.value) })}
            className="studio-slider studio-slider-cyan w-full"
          />
          <div className="flex justify-between text-[10px] text-slate-500">
            <span>חדר קטן</span>
            <span>אולם ענק</span>
          </div>
        </div>
      </div>

      {/* Row 2: Delay (Mix, Time, Feedback) */}
      <div className={`grid grid-cols-1 ${compact ? "sm:grid-cols-3" : "md:grid-cols-3"} gap-3`}>
        <div className="rounded-lg border border-emerald-400/25 bg-[#0F1115] p-3 space-y-1.5">
          <div className="flex justify-between text-[11px]">
            <span className="font-semibold text-emerald-300">Delay / אקו (עוצמה)</span>
            <span className="font-mono text-emerald-400 tabular-nums">
              {Math.round(value.delayMix * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={0.7}
            step={0.02}
            value={value.delayMix}
            onChange={(e) => update({ delayMix: Number(e.target.value) })}
            className="studio-slider studio-slider-cyan w-full"
          />
        </div>

        <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3 space-y-1.5">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-300">זמן השהיה (Delay Time)</span>
            <span className="font-mono text-emerald-300 tabular-nums">
              {Math.round(value.delayTimeSec * 1000)}ms
            </span>
          </div>
          <input
            type="range"
            min={0.08}
            max={0.75}
            step={0.02}
            value={value.delayTimeSec}
            onChange={(e) => update({ delayTimeSec: Number(e.target.value) })}
            className="studio-slider studio-slider-cyan w-full"
          />
        </div>

        <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3 space-y-1.5">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-300">חזרות אקו (Feedback)</span>
            <span className="font-mono text-emerald-300 tabular-nums">
              {Math.round(value.delayFeedback * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.05}
            max={0.7}
            step={0.05}
            value={value.delayFeedback}
            onChange={(e) => update({ delayFeedback: Number(e.target.value) })}
            className="studio-slider studio-slider-cyan w-full"
          />
        </div>
      </div>

      {/* Row 3: 3-Band EQ + Studio Compressor */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-2.5 space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-300">בס (Low EQ)</span>
            <span className="font-mono text-amber-400 tabular-nums" dir="ltr">
              {value.eqLowDb > 0 ? `+${value.eqLowDb}` : value.eqLowDb} dB
            </span>
          </div>
          <input
            type="range"
            min={-12}
            max={12}
            step={1}
            value={value.eqLowDb}
            onChange={(e) => update({ eqLowDb: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>

        <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-2.5 space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-300">נוכחות (Mid EQ)</span>
            <span className="font-mono text-amber-400 tabular-nums" dir="ltr">
              {value.eqMidDb > 0 ? `+${value.eqMidDb}` : value.eqMidDb} dB
            </span>
          </div>
          <input
            type="range"
            min={-12}
            max={12}
            step={1}
            value={value.eqMidDb}
            onChange={(e) => update({ eqMidDb: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>

        <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-2.5 space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-300">חדות (High EQ)</span>
            <span className="font-mono text-amber-400 tabular-nums" dir="ltr">
              {value.eqHighDb > 0 ? `+${value.eqHighDb}` : value.eqHighDb} dB
            </span>
          </div>
          <input
            type="range"
            min={-12}
            max={12}
            step={1}
            value={value.eqHighDb}
            onChange={(e) => update({ eqHighDb: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>

        <button
          type="button"
          onClick={() => update({ compressorEnabled: !value.compressorEnabled })}
          className={`rounded-lg border p-2.5 text-right transition-colors cursor-pointer ${
            value.compressorEnabled
              ? "border-amber-500/60 bg-amber-500/15"
              : "border-[#272C37] bg-[#0F1115]"
          }`}
        >
          <div className="text-[11px] font-bold text-white">קומפרסור אולפני</div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            {value.compressorEnabled ? "פעיל · מאזן עוצמות" : "כבוי"}
          </div>
        </button>
      </div>
    </div>
  );
}
