import { Check, Loader2, Music, Play, Repeat, Square } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  getLoopDurationSec,
  LOOP_CATEGORIES,
  LoopCategoryId,
  MusicLoopPreset,
  PRESET_MUSIC_LOOPS,
  renderPresetLoopToAsset,
} from "../data/musicLoops";
import { AudioAsset } from "../types/studio";
import { getAudioContext } from "../utils/audioEngine";

interface MusicLoopLibraryPanelProps {
  selectedMusicId: string;
  onSelectLoopAsset: (asset: AudioAsset) => Promise<void>;
}

export default function MusicLoopLibraryPanel({
  selectedMusicId,
  onSelectLoopAsset,
}: MusicLoopLibraryPanelProps) {
  const [activeCategory, setActiveCategory] = useState<LoopCategoryId>("all");
  const [loadingLoopId, setLoadingLoopId] = useState<string | null>(null);
  const [previewingLoopId, setPreviewingLoopId] = useState<string | null>(null);
  const [loopError, setLoopError] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopLoopPreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
      previewAudioRef.current = null;
    }
    setPreviewingLoopId(null);
  };

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
    };
  }, []);

  const visibleLoops = useMemo(
    () =>
      activeCategory === "all"
        ? PRESET_MUSIC_LOOPS
        : PRESET_MUSIC_LOOPS.filter((loop) => loop.category === activeCategory),
    [activeCategory]
  );

  const handlePreview = async (preset: MusicLoopPreset) => {
    setLoopError(null);
    if (previewingLoopId === preset.id) {
      stopLoopPreview();
      return;
    }
    stopLoopPreview();
    setLoadingLoopId(preset.id);
    try {
      await getAudioContext().resume().catch(() => {});
      const asset = await renderPresetLoopToAsset(preset);
      const audio = new Audio(`data:${asset.mimeType};base64,${asset.audioBase64}`);
      audio.loop = true;
      audio.volume = 0.72;
      audio.onerror = () => setPreviewingLoopId(null);
      previewAudioRef.current = audio;
      setPreviewingLoopId(preset.id);
      await audio.play();
    } catch {
      setLoopError("לא ניתן היה להפעיל תצוגה מקדימה ללופ שנבחר.");
      setPreviewingLoopId(null);
    } finally {
      setLoadingLoopId((curr) => (curr === preset.id ? null : curr));
    }
  };

  const handleChooseLoop = async (preset: MusicLoopPreset) => {
    setLoopError(null);
    setLoadingLoopId(preset.id);
    try {
      await getAudioContext().resume().catch(() => {});
      const asset = await renderPresetLoopToAsset(preset);
      await onSelectLoopAsset(asset);
    } catch {
      setLoopError("אירעה שגיאה בהכנת הלופ המוזיקלי.");
    } finally {
      setLoadingLoopId((curr) => (curr === preset.id ? null : curr));
    }
  };

  return (
    <div className="rounded-lg border border-[#272C37] bg-[#161920] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-white">
          <Repeat className="h-3.5 w-3.5 text-emerald-400" />
          <span>ספריית לופים מוכנים לבחירה מהירה</span>
          <span className="font-mono text-[10px] font-medium text-slate-400">
            ({visibleLoops.length})
          </span>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="קטגוריות לופים">
          {LOOP_CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveCategory(cat.id)}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-200"
                    : "border-[#272C37] bg-[#0F1115] text-slate-300 hover:text-white"
                }`}
              >
                {cat.id !== "all" && (
                  <span
                    className="h-1.5 w-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: cat.accentHex }}
                  />
                )}
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loopError && (
        <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-md px-2.5 py-1.5">
          {loopError}
        </p>
      )}

      {/* Compact Loop Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[250px] overflow-y-auto pl-0.5">
        {visibleLoops.map((preset) => {
          const isSelected = selectedMusicId === `preset-loop-${preset.id}`;
          const isPreviewing = previewingLoopId === preset.id;
          const isLoading = loadingLoopId === preset.id;
          const sec = Math.round(getLoopDurationSec(preset));

          return (
            <div
              key={preset.id}
              className={`rounded-lg border p-2.5 flex flex-col justify-between gap-2 transition-colors ${
                isSelected
                  ? "border-emerald-400/70 bg-emerald-500/10"
                  : "border-[#272C37] bg-[#0F1115] hover:border-slate-500/70"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: preset.accentHex }}
                    />
                    <p className="text-xs font-bold text-white truncate">{preset.title}</p>
                  </div>
                  <p className="text-[10.5px] text-slate-400 leading-snug line-clamp-1">
                    {preset.subtitle}
                  </p>
                </div>
                <Music className="h-3.5 w-3.5 text-slate-500 shrink-0 mt-0.5" />
              </div>

              <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-[#272C37]/70">
                <span className="font-mono text-[10px] text-slate-400 tabular-nums whitespace-nowrap">
                  {preset.bpm} BPM · {sec}ש׳
                </span>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => handlePreview(preset)}
                    aria-label={isPreviewing ? `עצור תצוגה של ${preset.title}` : `נגן ${preset.title}`}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                      isPreviewing
                        ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                        : "border-[#272C37] bg-[#161920] text-slate-200 hover:text-white"
                    }`}
                  >
                    {isLoading && !isPreviewing ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : isPreviewing ? (
                      <Square className="h-2.5 w-2.5 fill-current" />
                    ) : (
                      <Play className="h-2.5 w-2.5 fill-current" />
                    )}
                    <span>{isPreviewing ? "עצור" : "שמע"}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => handleChooseLoop(preset)}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10.5px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                      isSelected
                        ? "bg-emerald-500 text-slate-950"
                        : "studio-accent-btn"
                    }`}
                  >
                    {isSelected && <Check className="h-3 w-3" />}
                    <span>{isSelected ? "נבחר" : "בחר"}</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
