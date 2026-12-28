import {
  FileAudio,
  Loader2,
  Mic2,
  Play,
  Plus,
  RefreshCw,
  Square,
  Trash2,
  Type,
  Upload,
  Wand2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getFeaturedHebrewVoices, getVoiceTierBadgeClass } from "../data/voiceMatrix";
import { AudioAsset, VoicePersona } from "../types/studio";
import {
  decodeBlobToAudioBuffer,
  encodeAudioBufferToWav,
  formatTimecode,
  renderSpeedAndPitchToWav,
} from "../utils/audioEngine";
import VoiceLibraryModal from "./VoiceLibraryModal";

interface AudioWordEditorPanelProps {
  assets: AudioAsset[];
  defaultVoice: VoicePersona;
  defaultSpeed: number;
  defaultPitch: number;
  favoriteVoiceIds: Set<string>;
  onToggleFavoriteVoice: (voiceId: string) => void;
  onCreateAndInsertAsset: (asset: AudioAsset) => Promise<void>;
}

const SPEED_PRESETS = [
  { label: "0.8× איטי", value: 0.8 },
  { label: "1.0× רגיל", value: 1.0 },
  { label: "1.2× מהיר", value: 1.2 },
  { label: "1.4× אנרגטי", value: 1.4 },
];

export default function AudioWordEditorPanel({
  assets,
  defaultVoice,
  defaultSpeed,
  defaultPitch,
  favoriteVoiceIds,
  onToggleFavoriteVoice,
  onCreateAndInsertAsset,
}: AudioWordEditorPanelProps) {
  const featured = useMemo(() => getFeaturedHebrewVoices(), []);
  const [sourceAudio, setSourceAudio] = useState<{
    title: string;
    audioBase64: string;
    mimeType: string;
    durationSec: number;
  } | null>(null);
  const [selectedAssetId, setSelectedAssetId] = useState<string>("");
  const [transcriptText, setTranscriptText] = useState("");
  const [editingWordIdx, setEditingWordIdx] = useState<number | null>(null);
  const [editingWordValue, setEditingWordValue] = useState("");
  const [selectedVoice, setSelectedVoice] = useState<VoicePersona>(defaultVoice);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [speed, setSpeed] = useState<number>(defaultSpeed);
  const [pitch, setPitch] = useState<number>(defaultPitch);

  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [lastGenerated, setLastGenerated] = useState<{
    wavBase64: string;
    durationSec: number;
    peaks: number[];
    title: string;
  } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSelectedVoice(defaultVoice);
  }, [defaultVoice]);

  useEffect(() => {
    setSpeed(defaultSpeed);
  }, [defaultSpeed]);

  useEffect(() => {
    setPitch(defaultPitch);
  }, [defaultPitch]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (audioRef.current) audioRef.current.pause();
    };
  }, [previewUrl]);

  const words = useMemo(() => {
    return transcriptText.trim() ? transcriptText.trim().split(/\s+/).filter(Boolean) : [];
  }, [transcriptText]);

  const handleSelectExistingAsset = (assetId: string) => {
    setSelectedAssetId(assetId);
    setErrorMsg(null);
    setStatusMsg(null);
    const asset = assets.find((a) => a.id === assetId);
    if (!asset) {
      setSourceAudio(null);
      return;
    }
    setSourceAudio({
      title: asset.title,
      audioBase64: asset.audioBase64,
      mimeType: asset.mimeType || "audio/wav",
      durationSec: asset.durationSec,
    });
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const buffer = await decodeBlobToAudioBuffer(file);
      const { wavBase64 } = encodeAudioBufferToWav(buffer);
      const cleanName = file.name.replace(/\.[^.]+$/, "");
      setSelectedAssetId("");
      setSourceAudio({
        title: cleanName,
        audioBase64: wavBase64,
        mimeType: "audio/wav",
        durationSec: buffer.duration,
      });
      setStatusMsg(`הקובץ "${cleanName}" נטען (${formatTimecode(buffer.duration)}). לחץ "תמלל למילים".`);
    } catch {
      setErrorMsg("לא ניתן לקרוא את קובץ האודיו. נסה קובץ WAV, MP3 או M4A תקין.");
    }
  };

  const handleTranscribe = async () => {
    if (!sourceAudio) {
      setErrorMsg("בחר או העלה קובץ אודיו תחילה.");
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);
    setIsTranscribing(true);
    try {
      const res = await fetch("/api/audio/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64: sourceAudio.audioBase64,
          mimeType: sourceAudio.mimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "שגיאה בתמלול האודיו.");
      }
      setTranscriptText(data.text || "");
      setEditingWordIdx(null);
      setStatusMsg(`זוהו ${Array.isArray(data.words) ? data.words.length : 0} מילים — כעת ניתן לשנות מילים, קול ומהירות.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "שגיאה בתמלול האודיו.");
    } finally {
      setIsTranscribing(false);
    }
  };

  const commitWordEdit = (idx: number, nextVal: string) => {
    const arr = [...words];
    const trimmed = nextVal.trim();
    if (!trimmed) {
      arr.splice(idx, 1);
    } else {
      arr[idx] = trimmed;
    }
    setTranscriptText(arr.join(" "));
    setEditingWordIdx(null);
  };

  const deleteWord = (idx: number) => {
    const arr = [...words];
    arr.splice(idx, 1);
    setTranscriptText(arr.join(" "));
    if (editingWordIdx === idx) setEditingWordIdx(null);
  };

  const handleSynthesize = async (insertIntoTimeline: boolean) => {
    const text = transcriptText.trim();
    if (!text) {
      setErrorMsg("הזן או תמלל מילים לפני יצירת האודיו החדש.");
      return;
    }

    setErrorMsg(null);
    setStatusMsg(null);
    setIsGenerating(true);

    try {
      const speedDirective =
        speed >= 1.25
          ? "Speak briskly and energetically."
          : speed <= 0.85
            ? "Speak slowly and clearly with deliberate pacing."
            : "Speak at a natural steady pace.";

      const res = await fetch("/api/tts/single", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          voiceName: selectedVoice.baseVoice,
          stylePrompt: `${selectedVoice.stylePrompt} ${speedDirective}`,
          model: "gemini-3.8-flash-tts",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "שגיאה ביצירת האודיו המחודש.");
      }

      const rendered = await renderSpeedAndPitchToWav(
        data.audioBase64,
        speed,
        pitch + (selectedVoice.pitchOffset || 0) * 0.5
      );

      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const nextUrl = URL.createObjectURL(rendered.wavBlob);
      setPreviewUrl(nextUrl);

      const newTitle = `${sourceAudio?.title || "קריינות ערוכה"} · ${selectedVoice.displayName} (${speed.toFixed(1)}×)`;
      setLastGenerated({
        wavBase64: rendered.wavBase64,
        durationSec: rendered.durationSec,
        peaks: rendered.peaks,
        title: newTitle,
      });

      if (insertIntoTimeline) {
        const asset: AudioAsset = {
          id: `rewritten-${Date.now()}`,
          title: newTitle,
          type: "voiceover",
          audioBase64: rendered.wavBase64,
          mimeType: "audio/wav",
          durationSec: rendered.durationSec,
          peaks: rendered.peaks,
          createdAt: Date.now(),
          subtitle: `הוחלף קול ומהירות (${selectedVoice.tierLabel} · ${speed.toFixed(1)}×)`,
        };
        await onCreateAndInsertAsset(asset);
        setStatusMsg(`האודיו המחודש נוצר ונוסף לציר הזמן (${formatTimecode(rendered.durationSec)}).`);
      } else {
        setStatusMsg(`תצוגה מקדימה מוכנה (${formatTimecode(rendered.durationSec)}). לחץ "הוסף לציר הזמן" כדי להטמיע.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "שגיאה ביצירת האודיו.");
    } finally {
      setIsGenerating(false);
    }
  };

  const togglePreviewPlay = () => {
    if (!previewUrl) return;
    if (isPlayingPreview && audioRef.current) {
      audioRef.current.pause();
      setIsPlayingPreview(false);
      return;
    }
    const audio = new Audio(previewUrl);
    audio.onended = () => setIsPlayingPreview(false);
    audio.onerror = () => setIsPlayingPreview(false);
    audioRef.current = audio;
    setIsPlayingPreview(true);
    audio.play().catch(() => setIsPlayingPreview(false));
  };

  const handleInsertLastGenerated = async () => {
    if (!lastGenerated) return;
    const asset: AudioAsset = {
      id: `rewritten-${Date.now()}`,
      title: lastGenerated.title,
      type: "voiceover",
      audioBase64: lastGenerated.wavBase64,
      mimeType: "audio/wav",
      durationSec: lastGenerated.durationSec,
      peaks: lastGenerated.peaks,
      createdAt: Date.now(),
      subtitle: `הוחלף קול ומהירות (${selectedVoice.tierLabel} · ${speed.toFixed(1)}×)`,
    };
    await onCreateAndInsertAsset(asset);
    setStatusMsg("נוסף לציר הזמן בהצלחה.");
  };

  return (
    <section className="rounded-xl border border-[#272C37] bg-[#161920] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Type className="h-4 w-4 text-amber-400" />
            <span>עריכת מילים וקול מתוך אודיו (תמלול והחלפת קריין)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            שים אודיו קיים או חדש, קבל את המילים לעריכה, והחלף קול, מהירות קריאה וטון בלחיצה.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            onChange={handleUploadFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-amber-400/60 hover:text-amber-300 cursor-pointer whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5 text-amber-400" />
            <span>העלה אודיו</span>
          </button>
        </div>
      </div>

      {/* Step 1: Audio Source Selection + Transcribe */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-8 flex flex-wrap items-center gap-2.5">
          <div className="flex-1 min-w-[220px]">
            <select
              value={selectedAssetId}
              onChange={(e) => handleSelectExistingAsset(e.target.value)}
              aria-label="בחר קובץ אודיו מהספרייה"
              className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
            >
              <option value="">בחר אודיו קיים מהפרויקט...</option>
              {assets.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.title} ({formatTimecode(asset.durationSec)})
                </option>
              ))}
            </select>
          </div>

          {sourceAudio && (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200 max-w-full">
              <FileAudio className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate max-w-[180px]">{sourceAudio.title}</span>
              <span className="font-mono text-[11px] text-sky-300 tabular-nums">
                {formatTimecode(sourceAudio.durationSec)}
              </span>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 flex justify-start lg:justify-end">
          <button
            type="button"
            disabled={!sourceAudio || isTranscribing}
            onClick={handleTranscribe}
            className="inline-flex w-full lg:w-auto items-center justify-center gap-2 rounded-lg bg-sky-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            {isTranscribing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Wand2 className="h-3.5 w-3.5" />
            )}
            <span>{isTranscribing ? "מתמלל מילים..." : "תמלל למילים"}</span>
          </button>
        </div>
      </div>

      {/* Step 2: Editable Words Chips + Full Script */}
      <div className="space-y-2.5">
        {words.length > 0 && (
          <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold text-slate-400">
                לחץ על כל מילה לעריכה או מחיקה ({words.length} מילים):
              </span>
              <button
                type="button"
                onClick={() => setTranscriptText("")}
                className="text-[11px] text-slate-400 hover:text-rose-300 cursor-pointer"
              >
                נקה הכל
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {words.map((word, idx) => {
                if (editingWordIdx === idx) {
                  return (
                    <input
                      key={`${idx}-edit`}
                      autoFocus
                      type="text"
                      value={editingWordValue}
                      onChange={(e) => setEditingWordValue(e.target.value)}
                      onBlur={() => commitWordEdit(idx, editingWordValue)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commitWordEdit(idx, editingWordValue);
                        if (e.key === "Escape") setEditingWordIdx(null);
                      }}
                      className="w-28 rounded-md border border-amber-400 bg-[#171D29] px-2 py-1 text-xs text-white focus:outline-none"
                    />
                  );
                }
                return (
                  <div
                    key={`${idx}-${word}`}
                    className="group inline-flex items-center gap-1 rounded-md border border-[#272C37] bg-[#171D29] px-2 py-1 text-xs text-slate-100 hover:border-amber-400/60"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setEditingWordIdx(idx);
                        setEditingWordValue(word);
                      }}
                      className="cursor-pointer"
                    >
                      {word}
                    </button>
                    <button
                      type="button"
                      aria-label={`מחק מילה ${word}`}
                      onClick={() => deleteWord(idx)}
                      className="text-slate-500 hover:text-rose-400 opacity-70 group-hover:opacity-100 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <textarea
          value={transcriptText}
          onChange={(e) => setTranscriptText(e.target.value)}
          rows={3}
          placeholder="כאן יופיעו המילים מהאודיו המתומלל — אפשר גם להקליד או לשנות כאן כל מילה ישירות..."
          className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none leading-relaxed"
        />
      </div>

      {/* Step 3: Voice, Speed & Pitch Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 pt-1">
        {/* Voice Switcher */}
        <div className="md:col-span-5 rounded-lg border border-[#272C37] bg-[#0F1115] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
              <Mic2 className="h-3.5 w-3.5" />
              <span>החלף קול קריין</span>
            </span>
            <button
              type="button"
              onClick={() => setIsVoiceModalOpen(true)}
              className="text-[11px] font-semibold text-sky-300 hover:text-sky-200 cursor-pointer"
            >
              כל 10,000 הקולות
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2">
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">{selectedVoice.displayName}</p>
              <p className="text-[11px] text-slate-400 truncate">
                {selectedVoice.useCaseLabel} · #{selectedVoice.voiceNumber}
              </p>
            </div>
            <span
              className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-bold ${getVoiceTierBadgeClass(
                selectedVoice.tierId
              )}`}
            >
              {selectedVoice.tierLabel}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {featured.slice(0, 4).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setSelectedVoice(v)}
                className={`rounded-md border px-2 py-1 text-[11px] cursor-pointer transition-colors ${
                  selectedVoice.id === v.id
                    ? "border-amber-400 bg-amber-500/15 text-amber-200 font-semibold"
                    : "border-[#272C37] bg-[#161920] text-slate-300 hover:text-white"
                }`}
              >
                {v.displayName}
              </button>
            ))}
          </div>
        </div>

        {/* Speed Control */}
        <div className="md:col-span-4 rounded-lg border border-[#272C37] bg-[#0F1115] p-3 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-sky-300">מהירות קריאה</span>
            <span className="font-mono font-bold text-white tabular-nums">{speed.toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={0.6}
            max={1.8}
            step={0.05}
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
            className="studio-slider studio-slider-cyan w-full"
          />
          <div className="grid grid-cols-4 gap-1">
            {SPEED_PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setSpeed(p.value)}
                className={`rounded-md border py-1 text-[10px] font-medium cursor-pointer transition-colors ${
                  Math.abs(speed - p.value) < 0.03
                    ? "border-sky-400 bg-sky-500/20 text-sky-200"
                    : "border-[#272C37] bg-[#161920] text-slate-300 hover:text-white"
                }`}
              >
                {p.label.split(" ")[0]}
              </button>
            ))}
          </div>
        </div>

        {/* Pitch Control */}
        <div className="md:col-span-3 rounded-lg border border-[#272C37] bg-[#0F1115] p-3 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200">טון / גובה קול</span>
            <span className="font-mono font-bold text-amber-300 tabular-nums">
              {pitch > 0 ? `+${pitch}` : pitch} st
            </span>
          </div>
          <input
            type="range"
            min={-6}
            max={6}
            step={0.5}
            value={pitch}
            onChange={(e) => setPitch(Number(e.target.value))}
            className="studio-slider w-full"
          />
          <div className="flex justify-between text-[10px] text-slate-400">
            <span>עמוק (-6)</span>
            <button
              type="button"
              onClick={() => setPitch(0)}
              className="hover:text-amber-300 cursor-pointer"
            >
              איפוס
            </button>
            <span>גבוה (+6)</span>
          </div>
        </div>
      </div>

      {/* Feedback Messages */}
      {errorMsg && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          {statusMsg}
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-[#272C37]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!transcriptText.trim() || isGenerating}
            onClick={() => handleSynthesize(false)}
            className="inline-flex items-center gap-2 rounded-lg border border-[#272C37] bg-[#1D212B] px-3.5 py-2 text-xs font-semibold text-slate-100 hover:border-sky-400/60 disabled:opacity-40 cursor-pointer"
          >
            {isGenerating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5 text-sky-400" />
            )}
            <span>צור תצוגה מקדימה</span>
          </button>

          {previewUrl && (
            <button
              type="button"
              onClick={togglePreviewPlay}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
            >
              {isPlayingPreview ? <Square className="h-3 w-3" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlayingPreview ? "עצור" : "האזן לגרסה החדשה"}</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lastGenerated && (
            <button
              type="button"
              onClick={handleInsertLastGenerated}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>הוסף תצוגה זו לציר</span>
            </button>
          )}

          <button
            type="button"
            disabled={!transcriptText.trim() || isGenerating}
            onClick={() => handleSynthesize(true)}
            className="inline-flex items-center gap-2 rounded-lg studio-accent-btn px-4 py-2 text-xs font-bold disabled:opacity-40 cursor-pointer"
          >
            {isGenerating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Wand2 className="h-3.5 w-3.5" />
            )}
            <span>{isGenerating ? "מפיק אודיו חדש..." : "צור ושלח לציר הזמן"}</span>
          </button>
        </div>
      </div>

      <VoiceLibraryModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        selectedVoiceId={selectedVoice.id}
        onSelectVoice={(v) => setSelectedVoice(v)}
        favoriteIds={favoriteVoiceIds}
        onToggleFavorite={onToggleFavoriteVoice}
        previewSpeed={speed}
      />
    </section>
  );
}
