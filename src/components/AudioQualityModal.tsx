import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Play,
  ShieldCheck,
  Sparkles,
  Square,
  Volume2,
  Wand2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AudioAsset, TrackId } from "../types/studio";
import { decodeBase64ToAudioBuffer, formatTimecode } from "../utils/audioEngine";
import {
  analyzeAudioBufferQuality,
  AudioEnhancementOptions,
  AudioQualityReport,
  enhanceAudioBufferToWav,
} from "../utils/audioQuality";

interface AudioQualityModalProps {
  isOpen: boolean;
  asset: AudioAsset | null;
  targetTrack: TrackId;
  onClose: () => void;
  onProceedOriginal: (asset: AudioAsset, targetTrack: TrackId) => void;
  onProceedEnhanced: (enhancedAsset: AudioAsset, targetTrack: TrackId) => Promise<void>;
}

const TRACK_LABELS: Record<TrackId, string> = {
  voice: "ערוץ קריינות",
  music: "ערוץ מוזיקת רקע",
  sfx: "ערוץ שכבה 2 / אפקטים",
};

export default function AudioQualityModal({
  isOpen,
  asset,
  targetTrack,
  onClose,
  onProceedOriginal,
  onProceedEnhanced,
}: AudioQualityModalProps) {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [sourceBuffer, setSourceBuffer] = useState<AudioBuffer | null>(null);
  const [report, setReport] = useState<AudioQualityReport | null>(null);
  const [options, setOptions] = useState<AudioEnhancementOptions>({
    reduceNoise: true,
    normalizeLoudness: true,
    voiceClarityEq: true,
    applyCompressor: true,
    trimSilence: false,
  });

  const [isEnhancing, setIsEnhancing] = useState(false);
  const [enhancedAsset, setEnhancedAsset] = useState<AudioAsset | null>(null);
  const [afterReport, setAfterReport] = useState<AudioQualityReport | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [playingWhich, setPlayingWhich] = useState<"original" | "enhanced" | null>(null);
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
    if (!isOpen || !asset) {
      stopAudio();
      setReport(null);
      setSourceBuffer(null);
      setEnhancedAsset(null);
      setAfterReport(null);
      setErrorMsg(null);
      return;
    }

    let cancelled = false;
    const runAnalysis = async () => {
      setIsAnalyzing(true);
      setErrorMsg(null);
      setEnhancedAsset(null);
      setAfterReport(null);
      try {
        const buffer = await decodeBase64ToAudioBuffer(asset.audioBase64);
        if (cancelled) return;
        const analyzed = analyzeAudioBufferQuality(buffer);
        setSourceBuffer(buffer);
        setReport(analyzed);
        // Pre-select recommended enhancements (keep loudness & clarity handy if music vs voice)
        setOptions({
          ...analyzed.suggestedOptions,
          voiceClarityEq: targetTrack === "voice" ? analyzed.suggestedOptions.voiceClarityEq : false,
        });
      } catch {
        if (!cancelled) {
          setErrorMsg("לא ניתן היה לנתח את איכות קובץ האודיו. ניתן להעביר ישירות לעורך.");
        }
      } finally {
        if (!cancelled) setIsAnalyzing(false);
      }
    };

    runAnalysis();
    return () => {
      cancelled = true;
      stopAudio();
    };
  }, [isOpen, asset, targetTrack]);

  if (!isOpen || !asset) return null;

  const togglePlay = (which: "original" | "enhanced") => {
    if (playingWhich === which) {
      stopAudio();
      return;
    }
    stopAudio();
    const target = which === "enhanced" ? enhancedAsset : asset;
    if (!target) return;
    const audio = new Audio(`data:${target.mimeType};base64,${target.audioBase64}`);
    audio.onended = () => setPlayingWhich(null);
    audio.play().catch(() => setPlayingWhich(null));
    audioRef.current = audio;
    setPlayingWhich(which);
  };

  const runEnhancement = async (): Promise<AudioAsset | null> => {
    if (!sourceBuffer || !report) return null;
    setIsEnhancing(true);
    setErrorMsg(null);
    stopAudio();
    try {
      const result = await enhanceAudioBufferToWav(sourceBuffer, options, report);
      const nextAsset: AudioAsset = {
        ...asset,
        id: `enh-${Date.now()}`,
        title: `${asset.title} (משופר)`,
        audioBase64: result.wavBase64,
        mimeType: "audio/wav",
        durationSec: result.durationSec,
        peaks: result.peaks,
        createdAt: Date.now(),
        subtitle: "עבר ניקוי ושיפור סאונד אוטומטי",
      };
      setEnhancedAsset(nextAsset);
      setAfterReport(result.afterReport);
      return nextAsset;
    } catch {
      setErrorMsg("אירעה שגיאה בעיבוד שיפור הסאונד.");
      return null;
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleEnhanceAndExport = async () => {
    stopAudio();
    const readyAsset = enhancedAsset || (await runEnhancement());
    if (readyAsset) {
      await onProceedEnhanced(readyAsset, targetTrack);
      onClose();
    }
  };

  const activeReport = afterReport || report;
  const anyFixEnabled =
    options.reduceNoise ||
    options.normalizeLoudness ||
    options.voiceClarityEq ||
    options.applyCompressor ||
    options.trimSilence;

  const scoreColor = (score: number) =>
    score >= 88
      ? "text-emerald-400 border-emerald-500/40 bg-emerald-500/10"
      : score >= 70
        ? "text-amber-400 border-amber-500/40 bg-amber-500/10"
        : "text-rose-400 border-rose-500/40 bg-rose-500/10";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="בדיקת איכות אודיו ושיפור סאונד אוטומטי"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#272C37] bg-[#161920]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#272C37] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                בדיקת איכות אודיו ושיפור סאונד אוטומטי
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {asset.title} · יעד בעורך: {TRACK_LABELS[targetTrack]}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopAudio();
              onClose();
            }}
            aria-label="סגור"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#272C37] bg-[#1D212B] text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {isAnalyzing ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-300">
              <Loader2 className="h-7 w-7 animate-spin text-amber-400" />
              <span className="text-sm font-medium">
                מנתח רעשי רקע, עוצמת דיבור, שיאים וצלילות...
              </span>
            </div>
          ) : report && activeReport ? (
            <>
              {/* Score + Before/After Summary */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#272C37] bg-[#0F1115] p-4">
                <div className="flex items-center gap-4">
                  <div
                    className={`flex h-16 w-16 flex-col items-center justify-center rounded-xl border font-mono ${scoreColor(
                      activeReport.score
                    )}`}
                  >
                    <span className="text-2xl font-bold leading-none tabular-nums">
                      {activeReport.score}
                    </span>
                    <span className="text-[10px] opacity-80">מתוך 100</span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">
                        {activeReport.gradeLabel}
                      </span>
                      {afterReport && (
                        <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-300 tabular-nums">
                          לפני: {report.score} ← אחרי: {afterReport.score}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-1 tabular-nums">
                      אורך: {formatTimecode(activeReport.durationSec)} · עוצמת דיבור:{" "}
                      {activeReport.speechRmsDb.toFixed(1)} dBFS · יחס אות לרעש:{" "}
                      {activeReport.snrDb.toFixed(0)} dB
                    </p>
                  </div>
                </div>

                {/* A/B Listen Controls */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => togglePlay("original")}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                      playingWhich === "original"
                        ? "border-amber-500 bg-amber-500/20 text-amber-300"
                        : "border-[#272C37] bg-[#161920] text-slate-200 hover:bg-[#1E232D]"
                    }`}
                  >
                    {playingWhich === "original" ? (
                      <Square className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    <span>האזן למקור</span>
                  </button>

                  {enhancedAsset && (
                    <button
                      type="button"
                      onClick={() => togglePlay("enhanced")}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                        playingWhich === "enhanced"
                          ? "border-emerald-400 bg-emerald-500/20 text-emerald-300"
                          : "border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                      }`}
                    >
                      {playingWhich === "enhanced" ? (
                        <Square className="h-3.5 w-3.5" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" />
                      )}
                      <span>האזן למשופר</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 4 Acoustic Metric Tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3">
                  <div className="text-[11px] text-slate-400">עוצמת דיבור (RMS)</div>
                  <div className="mt-1 font-mono text-base font-bold text-white tabular-nums" dir="ltr">
                    {activeReport.speechRmsDb.toFixed(1)} dBFS
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">יעד אופטימלי: -14 dB</div>
                </div>

                <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3">
                  <div className="text-[11px] text-slate-400">רצפת רעש רקע</div>
                  <div className="mt-1 font-mono text-base font-bold text-white tabular-nums" dir="ltr">
                    {activeReport.noiseFloorDb.toFixed(1)} dBFS
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    SNR: {activeReport.snrDb.toFixed(0)} dB
                  </div>
                </div>

                <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3">
                  <div className="text-[11px] text-slate-400">שיא עוצמה (Peak)</div>
                  <div className="mt-1 font-mono text-base font-bold text-white tabular-nums" dir="ltr">
                    {activeReport.peakDb.toFixed(1)} dBFS
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">בטוח מתחת ל-1.0- dB</div>
                </div>

                <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3">
                  <div className="text-[11px] text-slate-400">טווח דינמי</div>
                  <div className="mt-1 font-mono text-base font-bold text-white tabular-nums" dir="ltr">
                    {activeReport.dynamicRangeDb.toFixed(1)} dB
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">איזון עוצמה אחיד</div>
                </div>
              </div>

              {/* Diagnostic Recommendations */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <Activity className="h-4 w-4 text-sky-400" />
                  <span>ממצאי בדיקת הסאונד והמלצות:</span>
                </div>
                <div className="space-y-2">
                  {activeReport.recommendations.map((rec) => (
                    <div
                      key={rec.id}
                      className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs ${
                        rec.severity === "good"
                          ? "border-emerald-500/30 bg-emerald-500/5"
                          : rec.severity === "warning"
                            ? "border-amber-500/30 bg-amber-500/5"
                            : "border-rose-500/40 bg-rose-500/10"
                      }`}
                    >
                      {rec.severity === "good" ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
                      ) : (
                        <AlertTriangle
                          className={`h-4 w-4 shrink-0 mt-0.5 ${
                            rec.severity === "critical" ? "text-rose-400" : "text-amber-400"
                          }`}
                        />
                      )}
                      <div>
                        <div className="font-semibold text-white">{rec.title}</div>
                        <div className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                          {rec.detail}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Automatic Sound Enhancement Options */}
              <div className="rounded-xl border border-sky-400/30 bg-[#0F1115] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-sky-300">
                    <Wand2 className="h-4 w-4" />
                    <span>שיפור סאונד אוטומטי לפני ההעברה לעורך</span>
                  </div>
                  <button
                    type="button"
                    disabled={isEnhancing || !anyFixEnabled}
                    onClick={runEnhancement}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-40 cursor-pointer"
                  >
                    {isEnhancing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {isEnhancing
                        ? "משפר סאונד..."
                        : enhancedAsset
                          ? "הפעל שיפור מחדש"
                          : "הפעל תצוגה מקדימה לשיפור"}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <label className="flex items-center gap-2 rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={options.reduceNoise}
                      onChange={(e) => {
                        setOptions((p) => ({ ...p, reduceNoise: e.target.checked }));
                        setEnhancedAsset(null);
                        setAfterReport(null);
                      }}
                      className="h-3.5 w-3.5 accent-sky-400"
                    />
                    <span className="text-slate-200">ניקוי רעשי רקע והמהום (85Hz + Gate)</span>
                  </label>

                  <label className="flex items-center gap-2 rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={options.normalizeLoudness}
                      onChange={(e) => {
                        setOptions((p) => ({ ...p, normalizeLoudness: e.target.checked }));
                        setEnhancedAsset(null);
                        setAfterReport(null);
                      }}
                      className="h-3.5 w-3.5 accent-sky-400"
                    />
                    <span className="text-slate-200">נרמול עוצמת דיבור אופטימלית (-14 dBFS)</span>
                  </label>

                  <label className="flex items-center gap-2 rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={options.voiceClarityEq}
                      onChange={(e) => {
                        setOptions((p) => ({ ...p, voiceClarityEq: e.target.checked }));
                        setEnhancedAsset(null);
                        setAfterReport(null);
                      }}
                      className="h-3.5 w-3.5 accent-sky-400"
                    />
                    <span className="text-slate-200">חיזוק צלילות ונוכחות קולית (Voice EQ)</span>
                  </label>

                  <label className="flex items-center gap-2 rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={options.applyCompressor}
                      onChange={(e) => {
                        setOptions((p) => ({ ...p, applyCompressor: e.target.checked }));
                        setEnhancedAsset(null);
                        setAfterReport(null);
                      }}
                      className="h-3.5 w-3.5 accent-sky-400"
                    />
                    <span className="text-slate-200">איזון דינמיקה ומניעת קטימות (Compressor)</span>
                  </label>

                  <label className="flex items-center gap-2 rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 cursor-pointer sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={options.trimSilence}
                      onChange={(e) => {
                        setOptions((p) => ({ ...p, trimSilence: e.target.checked }));
                        setEnhancedAsset(null);
                        setAfterReport(null);
                      }}
                      className="h-3.5 w-3.5 accent-sky-400"
                    />
                    <span className="text-slate-200">
                      קיצוץ שקט מיותר בהתחלה ובסוף ההקלטה
                    </span>
                  </label>
                </div>
              </div>
            </>
          ) : null}

          {errorMsg && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#272C37] bg-[#12151B] px-6 py-4">
          <button
            type="button"
            onClick={() => {
              stopAudio();
              onProceedOriginal(asset, targetTrack);
              onClose();
            }}
            className="rounded-lg border border-[#272C37] bg-[#161920] px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-[#1E232D] hover:text-white cursor-pointer"
          >
            שלח מקור ללא שינוי לעורך
          </button>

          <button
            type="button"
            disabled={isAnalyzing || isEnhancing || !report || !anyFixEnabled}
            onClick={handleEnhanceAndExport}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
          >
            {isEnhancing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>
              {enhancedAsset
                ? "שלח את האודיו המשופר לעורך"
                : "שפר סאונד אוטומטית ושלח לעורך"}
            </span>
            <ArrowLeft className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
