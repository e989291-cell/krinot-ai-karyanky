import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  Play,
  Save,
  Sparkles,
  Square,
  Volume2,
  Waves,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  AudioAsset,
  DEFAULT_VOICE_EFFECTS,
  VoiceEffectsConfig,
} from "../types/studio";
import {
  formatTimecode,
  getAudioContext,
  processVoiceoverWithFxAndMusic,
} from "../utils/audioEngine";
import AdvancedEffectsPanel from "./AdvancedEffectsPanel";

interface AcousticSamplePreset {
  id: string;
  label: string;
  description: string;
  fx: VoiceEffectsConfig;
}

const ACOUSTIC_SAMPLES: AcousticSamplePreset[] = [
  {
    id: "studio-dry",
    label: "אולפן יבש (מקור)",
    description: "נקי וללא הדהוד",
    fx: { ...DEFAULT_VOICE_EFFECTS },
  },
  {
    id: "warm-booth",
    label: "תא קריינות חם",
    description: "נוכחות רדיו ובס רך",
    fx: {
      pitchSemitones: 0,
      reverbMix: 0.08,
      reverbDecaySec: 0.7,
      delayMix: 0,
      delayTimeSec: 0.16,
      delayFeedback: 0.15,
      eqLowDb: 4,
      eqMidDb: 2,
      eqHighDb: 2,
      compressorEnabled: true,
    },
  },
  {
    id: "wood-room",
    label: "חדר עץ אקוסטי",
    description: "חלל אינטימי טבעי",
    fx: {
      pitchSemitones: 0,
      reverbMix: 0.24,
      reverbDecaySec: 1.2,
      delayMix: 0.06,
      delayTimeSec: 0.12,
      delayFeedback: 0.18,
      eqLowDb: 2,
      eqMidDb: 1,
      eqHighDb: 0,
      compressorEnabled: true,
    },
  },
  {
    id: "concert-hall",
    label: "אולם קונצרטים",
    description: "הדהוד עמוק ומרחבי",
    fx: {
      pitchSemitones: 0,
      reverbMix: 0.48,
      reverbDecaySec: 2.9,
      delayMix: 0.1,
      delayTimeSec: 0.24,
      delayFeedback: 0.22,
      eqLowDb: 1,
      eqMidDb: 0,
      eqHighDb: 2,
      compressorEnabled: true,
    },
  },
  {
    id: "cathedral-space",
    label: "חלל גדול / קתדרלה",
    description: "זנב הדהוד ארוך ועוטף",
    fx: {
      pitchSemitones: 0,
      reverbMix: 0.62,
      reverbDecaySec: 3.8,
      delayMix: 0.16,
      delayTimeSec: 0.34,
      delayFeedback: 0.32,
      eqLowDb: 2,
      eqMidDb: -1,
      eqHighDb: 3,
      compressorEnabled: true,
    },
  },
  {
    id: "slap-echo",
    label: "אקו קצבי (Echo)",
    description: "חזרות ברורות לפרסומות ושירים",
    fx: {
      pitchSemitones: 0,
      reverbMix: 0.18,
      reverbDecaySec: 1.4,
      delayMix: 0.4,
      delayTimeSec: 0.32,
      delayFeedback: 0.44,
      eqLowDb: 1,
      eqMidDb: 2,
      eqHighDb: 3,
      compressorEnabled: true,
    },
  },
  {
    id: "telephone-ivr",
    label: "טלפון / מרכזייה",
    description: "סאונד ממוקד למרכזיית שיחות",
    fx: {
      pitchSemitones: 0,
      reverbMix: 0.04,
      reverbDecaySec: 0.5,
      delayMix: 0,
      delayTimeSec: 0.12,
      delayFeedback: 0.1,
      eqLowDb: -10,
      eqMidDb: 8,
      eqHighDb: -6,
      compressorEnabled: true,
    },
  },
  {
    id: "live-stage",
    label: "הופעה חיה / במה",
    description: "בס פאנצ׳י ואווירת קהל",
    fx: {
      pitchSemitones: 0,
      reverbMix: 0.36,
      reverbDecaySec: 2.2,
      delayMix: 0.2,
      delayTimeSec: 0.22,
      delayFeedback: 0.28,
      eqLowDb: 5,
      eqMidDb: 1,
      eqHighDb: 4,
      compressorEnabled: true,
    },
  },
];

interface OutputAcousticFxPanelProps {
  sourceAsset: AudioAsset;
  targetKind: "voiceover" | "music";
  onSaveProcessedAsset: (asset: AudioAsset) => Promise<void>;
  defaultExpanded?: boolean;
}

const REVERB_ROOM_PRESETS = [
  { id: "small", label: "חדר קטן", roomSize: 0.2, preDelayMs: 8, dampingHz: 8500 },
  { id: "studio", label: "אולפן בינוני", roomSize: 0.42, preDelayMs: 18, dampingHz: 6800 },
  { id: "hall", label: "אולם גדול", roomSize: 0.72, preDelayMs: 36, dampingHz: 5200 },
  { id: "cathedral", label: "קתדרלה", roomSize: 0.96, preDelayMs: 58, dampingHz: 4200 },
];

export default function OutputAcousticFxPanel({
  sourceAsset,
  targetKind,
  onSaveProcessedAsset,
  defaultExpanded = false,
}: OutputAcousticFxPanelProps) {
  const [isOpen, setIsOpen] = useState(defaultExpanded);
  const [fx, setFx] = useState<VoiceEffectsConfig>({
    ...DEFAULT_VOICE_EFFECTS,
    reverbRoomSize: 0.42,
    reverbWetDry: 0,
    reverbPreDelayMs: 18,
    reverbDampingHz: 6800,
  });
  const [activeSampleId, setActiveSampleId] = useState<string>("studio-dry");
  const [isRendering, setIsRendering] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [processedData, setProcessedData] = useState<{
    wavBase64: string;
    durationSec: number;
    peaks: number[];
    fxKey: string;
  } | null>(null);
  const [playingWhich, setPlayingWhich] = useState<"fx" | "orig" | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPlayingWhich(null);
  };

  useEffect(() => {
    stopAudio();
    setProcessedData(null);
    setIsSaved(false);
    setErrorMsg(null);
  }, [sourceAsset.id]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const fxKey = JSON.stringify(fx);
  const isDirtySinceRender = !processedData || processedData.fxKey !== fxKey;

  const renderProcessedIfNeeded = async () => {
    if (processedData && processedData.fxKey === fxKey) {
      return processedData;
    }
    await getAudioContext().resume().catch(() => {});
    const result = await processVoiceoverWithFxAndMusic({
      voiceBase64: sourceAsset.audioBase64,
      effects: fx,
    });
    const next = {
      wavBase64: result.wavBase64,
      durationSec: result.durationSec,
      peaks: result.peaks,
      fxKey,
    };
    setProcessedData(next);
    setIsSaved(false);
    return next;
  };

  const handleApplyAndPlay = async () => {
    if (playingWhich === "fx" && !isDirtySinceRender) {
      stopAudio();
      return;
    }
    stopAudio();
    setErrorMsg(null);
    setIsRendering(true);
    try {
      const rendered = await renderProcessedIfNeeded();
      const audio = new Audio(`data:audio/wav;base64,${rendered.wavBase64}`);
      audio.onended = () => setPlayingWhich(null);
      audio.onerror = () => setPlayingWhich(null);
      audioRef.current = audio;
      setPlayingWhich("fx");
      await audio.play();
    } catch {
      setErrorMsg("לא ניתן היה להחיל את האפקטים על הקובץ הנוכחי.");
      setPlayingWhich(null);
    } finally {
      setIsRendering(false);
    }
  };

  const handlePlayOriginal = async () => {
    if (playingWhich === "orig") {
      stopAudio();
      return;
    }
    stopAudio();
    const audio = new Audio(`data:${sourceAsset.mimeType};base64,${sourceAsset.audioBase64}`);
    audio.onended = () => setPlayingWhich(null);
    audio.onerror = () => setPlayingWhich(null);
    audioRef.current = audio;
    setPlayingWhich("orig");
    await audio.play().catch(() => setPlayingWhich(null));
  };

  const handleSaveToLibrary = async () => {
    setErrorMsg(null);
    setIsRendering(true);
    try {
      const rendered = await renderProcessedIfNeeded();
      const sampleLabel =
        ACOUSTIC_SAMPLES.find((s) => s.id === activeSampleId)?.label || "אפקטים מותאמים";
      const fxAsset: AudioAsset = {
        id: `fx-${targetKind}-${Date.now()}`,
        title: `${sourceAsset.title} (${sampleLabel})`,
        type: sourceAsset.type,
        audioBase64: rendered.wavBase64,
        mimeType: "audio/wav",
        durationSec: rendered.durationSec,
        peaks: rendered.peaks,
        createdAt: Date.now(),
        subtitle: `${targetKind === "music" ? "שיר" : "קריינות"} עם אפקטים · ${sampleLabel}`,
        lyrics: sourceAsset.lyrics,
      };
      await onSaveProcessedAsset(fxAsset);
      setIsSaved(true);
    } catch {
      setErrorMsg("אירעה שגיאה בשמירת הגרסה המעובדת.");
    } finally {
      setIsRendering(false);
    }
  };

  const handleDownloadFx = async () => {
    setErrorMsg(null);
    setIsRendering(true);
    try {
      const rendered = await renderProcessedIfNeeded();
      const a = document.createElement("a");
      a.href = `data:audio/wav;base64,${rendered.wavBase64}`;
      a.download = `${sourceAsset.title.replace(/[^\u0590-\u05FFa-zA-Z0-9 _-]/g, "")}_fx.wav`;
      a.click();
    } catch {
      setErrorMsg("שגיאה בהורדת הקובץ המעובד.");
    } finally {
      setIsRendering(false);
    }
  };

  const hasActiveFx =
    fx.pitchSemitones !== 0 ||
    fx.reverbMix > 0.01 ||
    fx.delayMix > 0.01 ||
    fx.eqLowDb !== 0 ||
    fx.eqMidDb !== 0 ||
    fx.eqHighDb !== 0;

  return (
    <div className="rounded-xl border border-[#272C37] bg-[#0F1115] overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 px-4 py-3 text-right hover:bg-[#161920] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-4 w-4 text-sky-400 shrink-0" />
          <span className="text-xs sm:text-sm font-bold text-white truncate">
            אפקטים קוליים ודגימות אקוסטיות (Reverb · Echo · Equalizer)
          </span>
          {hasActiveFx && (
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 shrink-0">
              פעיל
            </span>
          )}
        </div>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
        )}
      </button>

      {isOpen && (
        <div className="border-t border-[#272C37] p-4 space-y-4 bg-[#12151B]">
          {/* Acoustic Environment Samples */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5 text-amber-400" />
                <span>דגימות אקוסטיות מוכנות ({targetKind === "music" ? "לשיר" : "לקריינות"})</span>
              </span>
              {processedData && (
                <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                  אורך מעובד: {formatTimecode(processedData.durationSec)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {ACOUSTIC_SAMPLES.map((sample) => {
                const selected = activeSampleId === sample.id;
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => {
                      setActiveSampleId(sample.id);
                      const derivedRoom = Math.max(0.1, Math.min(1, sample.fx.reverbDecaySec / 4));
                      setFx({
                        ...sample.fx,
                        reverbRoomSize: sample.fx.reverbRoomSize ?? Number(derivedRoom.toFixed(2)),
                        reverbWetDry: sample.fx.reverbWetDry ?? sample.fx.reverbMix,
                        reverbPreDelayMs: sample.fx.reverbPreDelayMs ?? 18,
                        reverbDampingHz: sample.fx.reverbDampingHz ?? 6800,
                      });
                      setIsSaved(false);
                    }}
                    className={`rounded-lg border px-2.5 py-2 text-right transition-colors cursor-pointer ${
                      selected
                        ? "border-sky-400 bg-sky-500/15 text-white"
                        : "border-[#272C37] bg-[#0F1115] text-slate-300 hover:border-slate-500 hover:text-white"
                    }`}
                  >
                    <p className="text-[11px] font-bold truncate">{sample.label}</p>
                    <p className="text-[10px] text-slate-400 truncate mt-0.5">
                      {sample.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dedicated Advanced Reverb Control Card (Room Size + Wet/Dry Mix + Pre-Delay + Damping) */}
          <div className="rounded-xl border border-sky-400/35 bg-[#0F1115] p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Waves className="h-4 w-4 text-sky-400 shrink-0" />
                <h4 className="text-xs sm:text-sm font-bold text-white">
                  שליטת Reverb מתקדמת (Room Size · Wet/Dry Mix)
                </h4>
              </div>
              <div className="flex flex-wrap gap-1">
                {REVERB_ROOM_PRESETS.map((rp) => {
                  const isActive = Math.abs((fx.reverbRoomSize ?? 0.42) - rp.roomSize) < 0.06;
                  return (
                    <button
                      key={rp.id}
                      type="button"
                      onClick={() => {
                        setActiveSampleId("custom");
                        setFx((prev) => ({
                          ...prev,
                          reverbRoomSize: rp.roomSize,
                          reverbDecaySec: Number((0.4 + rp.roomSize * 3.6).toFixed(1)),
                          reverbPreDelayMs: rp.preDelayMs,
                          reverbDampingHz: rp.dampingHz,
                          reverbWetDry: Math.max(prev.reverbWetDry ?? prev.reverbMix, 0.25),
                          reverbMix: Math.max(prev.reverbMix, 0.25),
                        }));
                        setIsSaved(false);
                      }}
                      className={`rounded-md border px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer ${
                        isActive
                          ? "border-sky-400 bg-sky-500/20 text-sky-200"
                          : "border-[#272C37] bg-[#161920] text-slate-300 hover:text-white"
                      }`}
                    >
                      {rp.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {(() => {
              const roomSize = Math.max(0.1, Math.min(1.0, fx.reverbRoomSize ?? 0.42));
              const wetVal = Math.max(0, Math.min(1.0, fx.reverbWetDry ?? fx.reverbMix));
              const wetPct = Math.round(wetVal * 100);
              const dryPct = 100 - wetPct;
              const preDelayMs = Math.round(fx.reverbPreDelayMs ?? 18);
              const dampingHz = Math.round(fx.reverbDampingHz ?? 6800);

              return (
                <div className="space-y-3">
                  {/* Visual Wet / Dry Ratio Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-sky-300">
                        Wet (רטוב / מהודהד): <span className="font-mono tabular-nums">{wetPct}%</span>
                      </span>
                      <span className="font-semibold text-amber-300">
                        Dry (יבש / מקורי): <span className="font-mono tabular-nums">{dryPct}%</span>
                      </span>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#1A1E27]">
                      <div
                        className="h-full bg-sky-400 transition-all"
                        style={{ width: `${wetPct}%` }}
                      />
                      <div
                        className="h-full bg-amber-400/80 transition-all"
                        style={{ width: `${dryPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {/* Room Size */}
                    <div className="rounded-lg border border-[#272C37] bg-[#161920] p-2.5 space-y-1.5">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-semibold text-white">Room Size (גודל חדר)</span>
                        <span className="font-mono text-sky-300 tabular-nums">
                          {Math.round(roomSize * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={1.0}
                        step={0.02}
                        value={roomSize}
                        onChange={(e) => {
                          const nextSize = Number(e.target.value);
                          setActiveSampleId("custom");
                          setFx((prev) => ({
                            ...prev,
                            reverbRoomSize: nextSize,
                            reverbDecaySec: Number((0.4 + nextSize * 3.6).toFixed(1)),
                          }));
                          setIsSaved(false);
                        }}
                        className="studio-slider studio-slider-cyan w-full"
                      />
                      <div className="flex justify-between text-[10px] text-slate-500">
                        <span>קטן ({(0.4 + roomSize * 3.6).toFixed(1)}s)</span>
                        <span>ענק</span>
                      </div>
                    </div>

                    {/* Wet / Dry Mix */}
                    <div className="rounded-lg border border-[#272C37] bg-[#161920] p-2.5 space-y-1.5">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-semibold text-white">Wet / Dry Mix</span>
                        <span className="font-mono text-sky-300 tabular-nums">
                          {wetPct}/{dryPct}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1.0}
                        step={0.02}
                        value={wetVal}
                        onChange={(e) => {
                          const nextWet = Number(e.target.value);
                          setActiveSampleId("custom");
                          setFx((prev) => ({
                            ...prev,
                            reverbWetDry: nextWet,
                            reverbMix: Math.min(0.85, nextWet),
                          }));
                          setIsSaved(false);
                        }}
                        className="studio-slider studio-slider-cyan w-full"
                      />
                      <div className="flex justify-between text-[10px] text-slate-500">
                        <span>יבש 100%</span>
                        <span>רטוב 100%</span>
                      </div>
                    </div>

                    {/* Pre-Delay */}
                    <div className="rounded-lg border border-[#272C37] bg-[#161920] p-2.5 space-y-1.5">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-200 font-semibold">Pre-Delay (השהיה)</span>
                        <span className="font-mono text-emerald-300 tabular-nums">{preDelayMs}ms</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={120}
                        step={2}
                        value={preDelayMs}
                        onChange={(e) => {
                          setActiveSampleId("custom");
                          setFx((prev) => ({ ...prev, reverbPreDelayMs: Number(e.target.value) }));
                          setIsSaved(false);
                        }}
                        className="studio-slider studio-slider-cyan w-full"
                      />
                      <div className="flex justify-between text-[10px] text-slate-500">
                        <span>מיידי</span>
                        <span>רחב</span>
                      </div>
                    </div>

                    {/* High Damping */}
                    <div className="rounded-lg border border-[#272C37] bg-[#161920] p-2.5 space-y-1.5">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-200 font-semibold">Damping (ריכוך)</span>
                        <span className="font-mono text-amber-300 tabular-nums">
                          {(dampingHz / 1000).toFixed(1)}kHz
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1200}
                        max={12000}
                        step={200}
                        value={dampingHz}
                        onChange={(e) => {
                          setActiveSampleId("custom");
                          setFx((prev) => ({ ...prev, reverbDampingHz: Number(e.target.value) }));
                          setIsSaved(false);
                        }}
                        className="studio-slider w-full"
                      />
                      <div className="flex justify-between text-[10px] text-slate-500">
                        <span>חם ועמום</span>
                        <span>בהיר</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Full Reverb / Echo / Pitch / EQ Sliders */}
          <AdvancedEffectsPanel
            title="כוונון מדויק (Echo · Pitch · Equalizer · קומפרסור)"
            value={fx}
            onChange={(next) => {
              setActiveSampleId("custom");
              setFx({
                ...next,
                reverbRoomSize: Number(Math.max(0.1, Math.min(1, (next.reverbDecaySec - 0.4) / 3.6)).toFixed(2)),
                reverbWetDry: next.reverbMix,
              });
              setIsSaved(false);
            }}
            compact
          />

          {errorMsg && (
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
              {errorMsg}
            </p>
          )}

          {/* Action Bar: Apply & Preview, Compare Original, Save, Download */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={isRendering}
              onClick={handleApplyAndPlay}
              className="inline-flex items-center gap-1.5 rounded-lg studio-accent-btn px-4 py-2 text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {isRendering ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : playingWhich === "fx" && !isDirtySinceRender ? (
                <Square className="h-3.5 w-3.5 fill-current" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" />
              )}
              <span>
                {isRendering
                  ? "מעבד אפקטים..."
                  : playingWhich === "fx" && !isDirtySinceRender
                    ? "עצור גרסה מעובדת"
                    : "החל והאזן עם אפקטים"}
              </span>
            </button>

            <button
              type="button"
              onClick={handlePlayOriginal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 text-xs font-medium text-slate-200 hover:text-white cursor-pointer"
            >
              {playingWhich === "orig" ? (
                <Square className="h-3 w-3 text-amber-400 fill-current" />
              ) : (
                <Play className="h-3 w-3 text-amber-400 fill-current" />
              )}
              <span>{playingWhich === "orig" ? "עצור מקור" : "השווה למקור"}</span>
            </button>

            <button
              type="button"
              disabled={isRendering}
              onClick={handleSaveToLibrary}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50 cursor-pointer"
            >
              {isSaved ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
              <span>{isSaved ? "נשמר בספרייה" : "שמור גרסה מעובדת"}</span>
            </button>

            <button
              type="button"
              disabled={isRendering}
              onClick={handleDownloadFx}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 text-xs font-medium text-slate-200 hover:text-white disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>הורד WAV מעובד</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
