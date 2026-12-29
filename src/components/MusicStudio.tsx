import {
  BookOpen,
  Download,
  HardDrive,
  Layers,
  Mic2,
  Music,
  PhoneOutgoing,
  Play,
  Sparkles,
  Square,
  Upload,
} from "lucide-react";
import { useMemo, useState } from "react";
import { MUSIC_EXAMPLES, MusicExamplePreset } from "../data/examples";
import { getFeaturedHebrewVoices, getVoiceTierBadgeClass } from "../data/voiceMatrix";
import { AudioAsset, MusicScore, VoicePersona } from "../types/studio";
import {
  decodeBlobToAudioBuffer,
  encodeAudioBufferToWav,
  extractWaveformPeaks,
  formatTimecode,
  renderMusicScoreToWav,
} from "../utils/audioEngine";
import OutputAcousticFxPanel from "./OutputAcousticFxPanel";
import VoiceLibraryModal from "./VoiceLibraryModal";

interface MusicStudioProps {
  assets: AudioAsset[];
  onAssetCreated: (asset: AudioAsset) => Promise<void>;
  onSendToEditor: (asset: AudioAsset, targetTrack: "voice" | "music" | "sfx") => void;
  onSendToYemot: (asset: AudioAsset) => void;
  remainingQuota: number;
  dailyLimit: number;
  onConsumeQuota: () => boolean;
  onOpenBackup: () => void;
  favoriteVoiceIds: Set<string>;
  onToggleFavoriteVoice: (voiceId: string) => void;
}

const GENRES = [
  "פופ ישראלי מודרני",
  "אלקטרוני וסינתיסייזר",
  "Lo-Fi רגוע לרקע",
  "פסקול קולנועי אפי",
  "היפ-הופ וטראפ",
  "אמביינט ומדיטציה",
];

const MOODS = [
  "מרומם ומלא השראה",
  "אנרגטי וסוחף",
  "רגוע וחמים",
  "דרמטי ומתוח",
  "שמח וקצבי",
  "מינימליסטי ויוקרתי",
];

export default function MusicStudio({
  assets,
  onAssetCreated,
  onSendToEditor,
  onSendToYemot,
  remainingQuota,
  dailyLimit,
  onConsumeQuota,
  onOpenBackup,
  favoriteVoiceIds,
  onToggleFavoriteVoice,
}: MusicStudioProps) {
  const featuredVoices = useMemo(() => getFeaturedHebrewVoices(), []);
  const [prompt, setPrompt] = useState(MUSIC_EXAMPLES[0].prompt);
  const [genre, setGenre] = useState(MUSIC_EXAMPLES[0].genre);
  const [mood, setMood] = useState(MUSIC_EXAMPLES[0].mood);
  const [bpm, setBpm] = useState(MUSIC_EXAMPLES[0].bpm);
  const [durationSec, setDurationSec] = useState(MUSIC_EXAMPLES[0].durationSec);
  const [includeLyrics, setIncludeLyrics] = useState(MUSIC_EXAMPLES[0].includeLyrics);
  const [selectedVocalVoice, setSelectedVocalVoice] = useState<VoicePersona>(
    () => featuredVoices[0]
  );
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestMusic, setLatestMusic] = useState<AudioAsset | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);

  const musicAssets = assets.filter((a) => a.type === "music" || a.type === "uploaded");

  const applyMusicExample = (ex: MusicExamplePreset) => {
    setPrompt(ex.prompt);
    setGenre(ex.genre);
    setMood(ex.mood);
    setBpm(ex.bpm);
    setDurationSec(ex.durationSec);
    setIncludeLyrics(ex.includeLyrics);
  };

  const stopPlayback = () => {
    if (audioEl) {
      audioEl.pause();
      audioEl.currentTime = 0;
    }
    setPlayingId(null);
  };

  const playAsset = (asset: AudioAsset) => {
    if (playingId === asset.id) {
      stopPlayback();
      return;
    }
    stopPlayback();
    const audio = new Audio(`data:${asset.mimeType};base64,${asset.audioBase64}`);
    audio.onended = () => setPlayingId(null);
    audio.play().catch(() => setPlayingId(null));
    setAudioEl(audio);
    setPlayingId(asset.id);
  };

  const downloadAsset = (asset: AudioAsset) => {
    const a = document.createElement("a");
    a.href = `data:${asset.mimeType};base64,${asset.audioBase64}`;
    a.download = `${asset.title.replace(/[^\u0590-\u05FFa-zA-Z0-9_-]+/g, "_")}.wav`;
    a.click();
  };

  const handleGenerateSong = async () => {
    if (remainingQuota <= 0) {
      setErrorMsg(`הגעת למכסה היומית של ${dailyLimit} שירים להיום. ניתן להגדיל את המכסה בהגדרות.`);
      return;
    }
    setErrorMsg(null);
    setIsGenerating(true);

    try {
      const composeRes = await fetch("/api/music/compose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          genre,
          mood,
          bpm,
          includeLyrics,
        }),
      });
      const score = (await composeRes.json()) as MusicScore & { error?: string };
      if (!composeRes.ok) {
        throw new Error(score.error || "שגיאה בהלחנת השיר");
      }

      let vocalBase64: string | undefined;
      if (includeLyrics && score.hebrewLyrics && score.hebrewLyrics.trim()) {
        const ttsRes = await fetch("/api/tts/single", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: score.hebrewLyrics.trim(),
            voiceName: selectedVocalVoice.baseVoice,
            stylePrompt: `Expressive rhythmic melodic Hebrew vocal performance (${selectedVocalVoice.genderLabel}) matching ${genre} at ${score.bpm} BPM, ${mood}. ${selectedVocalVoice.stylePrompt}`,
            model: "gemini-3.8-flash-tts",
          }),
        });
        if (ttsRes.ok) {
          const ttsData = await ttsRes.json();
          vocalBase64 = ttsData.audioBase64;
        }
      }

      const rendered = await renderMusicScoreToWav(score, durationSec, vocalBase64);

      const asset: AudioAsset = {
        id: `mus-${Date.now()}`,
        title: score.title || `${genre} · ${score.bpm} BPM`,
        type: "music",
        audioBase64: rendered.wavBase64,
        mimeType: "audio/wav",
        durationSec: rendered.durationSec,
        peaks: rendered.peaks,
        createdAt: Date.now(),
        subtitle: `${genre} · ${mood} · ${score.bpm} פעימות לדקה`,
        lyrics: score.hebrewLyrics || undefined,
      };

      onConsumeQuota();
      await onAssetCreated(asset);
      setLatestMusic(asset);
      playAsset(asset);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "שגיאה ביצירת השיר");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUploadMusic = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    try {
      const buffer = await decodeBlobToAudioBuffer(file);
      const peaks = extractWaveformPeaks(buffer, 140);
      const { wavBase64, durationSec: dur } = encodeAudioBufferToWav(buffer);
      const asset: AudioAsset = {
        id: `upl-${Date.now()}`,
        title: file.name.replace(/\.[^/.]+$/, ""),
        type: "uploaded",
        audioBase64: wavBase64,
        mimeType: "audio/wav",
        durationSec: dur,
        peaks,
        createdAt: Date.now(),
        subtitle: "קובץ מוזיקה שהועלה מהמחשב",
      };
      await onAssetCreated(asset);
      setLatestMusic(asset);
    } catch {
      setErrorMsg("לא ניתן לפענח את קובץ המוזיקה שנבחר.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#272C37] pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            יצירת שירים ומוזיקת רקע ללא הגבלה
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            הלחנה והפקה אוטומטית ב-AI (אקורדים, תופים, בס, מלודיה ושירה בעברית), דוגמאות מוכנות או העלאת שירים
          </p>
        </div>

        <label className="inline-flex items-center gap-2 rounded-lg border border-[#272C37] bg-[#161920] px-4 py-2.5 text-xs font-semibold text-slate-200 hover:border-sky-400 hover:text-white transition-colors cursor-pointer">
          <Upload className="h-4 w-4 text-sky-400" />
          <span>העלה שיר רקע מהמחשב</span>
          <input
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => handleUploadMusic(e.target.files?.[0])}
          />
        </label>
      </div>

      {/* Ready Music Examples Strip */}
      <section className="space-y-2.5" aria-label="דוגמאות מוזיקה מוכנות">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
          <BookOpen className="h-4 w-4 text-sky-400" />
          <span>דוגמאות מוזיקת רקע מוכנות — לחץ לבחירת הגדרות מוכנות:</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {MUSIC_EXAMPLES.map((ex) => (
            <button
              key={ex.id}
              type="button"
              onClick={() => applyMusicExample(ex)}
              className="rounded-lg border border-[#272C37] bg-[#161920] p-3 text-right hover:border-sky-400/70 hover:bg-[#1A1E27] transition-colors cursor-pointer"
            >
              <div className="text-xs font-bold text-white truncate">{ex.title}</div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">{ex.subtitle}</div>
            </button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Composer Controls (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
            <div>
              <label className="block text-sm font-semibold text-white mb-2">
                תאר את השיר או מוזיקת הרקע שברצונך ליצור
              </label>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="לדוגמה: שיר פופ קצבי ואופטימי לפתיחת פודקאסט, או פסקול רגוע עם פסנתר ואווירה..."
                className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] p-3.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  ז&apos;אנר מוזיקלי
                </label>
                <select
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                >
                  {GENRES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  אווירה ומצב רוח
                </label>
                <select
                  value={mood}
                  onChange={(e) => setMood(e.target.value)}
                  className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                >
                  {MOODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">קצב (פעימות לדקה)</span>
                  <span className="font-mono text-amber-400 tabular-nums">{bpm} BPM</span>
                </div>
                <input
                  type="range"
                  min={70}
                  max={150}
                  step={5}
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value))}
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">אורך הרצועה</span>
                  <span className="font-mono text-sky-400 tabular-nums">
                    {Math.floor(durationSec / 60)}:{String(durationSec % 60).padStart(2, "0")} ({durationSec} שניות)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[20, 30, 45, 60, 120].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setDurationSec(sec)}
                      className={`flex-1 min-w-[46px] rounded-md py-1.5 text-xs font-mono tabular-nums cursor-pointer ${
                        durationSec === sec
                          ? "bg-sky-400 text-slate-950 font-bold"
                          : "border border-[#272C37] bg-[#0F1115] text-slate-300 hover:text-white"
                      }`}
                    >
                      {sec >= 60 ? `${sec / 60}m` : `${sec}s`}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 rounded-lg border border-[#272C37] bg-[#0F1115] px-2.5 py-1.5">
                  <span className="text-[11px] text-slate-400 whitespace-nowrap">זמן אישי:</span>
                  <label className="inline-flex items-center gap-1 text-[11px] text-slate-300">
                    <input
                      type="number"
                      min={0}
                      max={5}
                      value={Math.floor(durationSec / 60)}
                      onChange={(e) => {
                        const mins = Math.max(0, Math.min(5, Number(e.target.value) || 0));
                        const secs = durationSec % 60;
                        setDurationSec(Math.max(5, Math.min(300, mins * 60 + secs)));
                      }}
                      aria-label="דקות אישיות לאורך השיר"
                      className="w-12 rounded border border-[#272C37] bg-[#161920] px-1.5 py-1 text-center font-mono text-xs text-white focus:border-sky-400 focus:outline-none tabular-nums"
                    />
                    <span>דק׳</span>
                  </label>
                  <label className="inline-flex items-center gap-1 text-[11px] text-slate-300">
                    <input
                      type="number"
                      min={0}
                      max={59}
                      value={durationSec % 60}
                      onChange={(e) => {
                        const mins = Math.floor(durationSec / 60);
                        const secs = Math.max(0, Math.min(59, Number(e.target.value) || 0));
                        setDurationSec(Math.max(5, Math.min(300, mins * 60 + secs)));
                      }}
                      aria-label="שניות אישיות לאורך השיר"
                      className="w-12 rounded border border-[#272C37] bg-[#161920] px-1.5 py-1 text-center font-mono text-xs text-white focus:border-sky-400 focus:outline-none tabular-nums"
                    />
                    <span>שנ׳</span>
                  </label>
                  <span className="mr-auto text-[10px] text-slate-500 whitespace-nowrap">עד 5:00</span>
                </div>
              </div>
            </div>

            <label className="flex items-center gap-3 rounded-lg border border-[#272C37] bg-[#0F1115] px-4 py-3 cursor-pointer">
              <input
                type="checkbox"
                checked={includeLyrics}
                onChange={(e) => setIncludeLyrics(e.target.checked)}
                className="h-4 w-4 accent-amber-500"
              />
              <div>
                <span className="block text-xs font-semibold text-white">
                  כלול כתיבת מילים ושירה ב-AI בעברית על גבי השיר
                </span>
                <span className="block text-[11px] text-slate-400">
                  המערכת תחבר מילים מקוריות בעברית ותשלב אותן מעל העיבוד המוזיקלי
                </span>
              </div>
            </label>

            {includeLyrics && (
              <div className="rounded-lg border border-amber-500/30 bg-[#0F1115] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Mic2 className="h-4 w-4 text-amber-400 shrink-0" />
                    <span className="text-xs font-bold text-white">בחירת קול הזמר / השירה</span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${getVoiceTierBadgeClass(
                        selectedVocalVoice.tierId
                      )}`}
                    >
                      {selectedVocalVoice.tierLabel}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsVoiceModalOpen(true)}
                    className="rounded-md studio-accent-btn px-3 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                  >
                    החלף קול מהמאגר
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
                  <span className="font-bold text-white">{selectedVocalVoice.displayName}</span>
                  <span>·</span>
                  <span>{selectedVocalVoice.genderLabel}</span>
                  <span>·</span>
                  <span className="text-slate-400">{selectedVocalVoice.useCaseLabel}</span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {featuredVoices.slice(0, 5).map((voice) => {
                    const active = selectedVocalVoice.id === voice.id;
                    return (
                      <button
                        key={voice.id}
                        type="button"
                        onClick={() => setSelectedVocalVoice(voice)}
                        className={`rounded-md border px-2.5 py-1 text-[10.5px] font-semibold transition-colors cursor-pointer ${
                          active
                            ? "border-amber-400 bg-amber-500/20 text-amber-200"
                            : "border-[#272C37] bg-[#161920] text-slate-300 hover:text-white"
                        }`}
                      >
                        {voice.displayName}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
                {errorMsg}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 text-xs">
              <span
                className={`font-mono font-bold tabular-nums ${
                  remainingQuota > 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                מכסה יומית לשירים: נותרו {remainingQuota}/{dailyLimit}
              </span>
              <button
                type="button"
                onClick={onOpenBackup}
                className="inline-flex items-center gap-1 rounded-md border border-[#272C37] bg-[#0F1115] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-amber-400/60 cursor-pointer"
              >
                <HardDrive className="h-3 w-3 studio-accent-text" />
                <span>גיבוי לפני יצירה</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleGenerateSong}
              disabled={isGenerating || remainingQuota <= 0}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg studio-accent-btn px-6 py-3 text-sm font-bold transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {isGenerating
                  ? "מלחין ומפיק שיר באולפן..."
                  : remainingQuota <= 0
                    ? "המכסה היומית נוצלה"
                    : "צור שיר ומוזיקה עכשיו"}
              </span>
            </button>
          </div>

          {latestMusic && (
            <div className="rounded-xl border border-amber-500/40 bg-[#161920] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white">{latestMusic.title}</h3>
                  <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                    {formatTimecode(latestMusic.durationSec)} · {latestMusic.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex h-14 items-end gap-0.5 rounded-lg bg-[#0F1115] p-2">
                {latestMusic.peaks.map((p, idx) => (
                  <div
                    key={idx}
                    className="flex-1 rounded-sm bg-sky-400/80"
                    style={{ height: `${Math.max(10, p * 100)}%` }}
                  />
                ))}
              </div>

              {latestMusic.lyrics && (
                <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3.5 text-xs text-slate-300 whitespace-pre-line leading-relaxed">
                  <div className="font-semibold text-amber-400 mb-1">מילות השיר:</div>
                  {latestMusic.lyrics}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => playAsset(latestMusic)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                >
                  {playingId === latestMusic.id ? (
                    <Square className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  <span>{playingId === latestMusic.id ? "עצור" : "נגן שיר"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadAsset(latestMusic)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#1D212B] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#272C37] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>הורד WAV</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSendToEditor(latestMusic, "music")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 cursor-pointer"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>הוסף לעורך</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSendToYemot(latestMusic)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                >
                  <PhoneOutgoing className="h-3.5 w-3.5" />
                  <span>העלה לימות המשיח</span>
                </button>
              </div>

              <OutputAcousticFxPanel
                sourceAsset={latestMusic}
                targetKind="music"
                onSaveProcessedAsset={async (fxAsset) => {
                  await onAssetCreated(fxAsset);
                }}
              />
            </div>
          )}
        </div>

        {/* Music Library (5 cols) */}
        <div className="lg:col-span-5">
          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">ספריית שירים ומוזיקת רקע</h2>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {musicAssets.length} רצועות
              </span>
            </div>

            {musicAssets.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                <Music className="mx-auto h-7 w-7 mb-2 text-slate-600" />
                עדיין לא נוצרו שירים. בחר דוגמה מוכנה למעלה ולחץ על &quot;צור שיר ומוזיקה עכשיו&quot;, או העלה קובץ MP3/WAV מהמחשב.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[520px] overflow-y-auto pl-1">
                {musicAssets.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{item.title}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums truncate">
                          {formatTimecode(item.durationSec)} {item.subtitle ? `· ${item.subtitle}` : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => playAsset(item)}
                          aria-label="נגן"
                          className="p-1.5 rounded-md bg-[#1A1E27] text-amber-400 hover:bg-[#242935] cursor-pointer"
                        >
                          {playingId === item.id ? (
                            <Square className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadAsset(item)}
                          aria-label="הורד"
                          className="p-1.5 rounded-md bg-[#1A1E27] text-slate-300 hover:text-white cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSendToEditor(item, "music")}
                        className="flex-1 rounded-md bg-sky-500/15 border border-sky-400/30 py-1.5 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/25 cursor-pointer"
                      >
                        + שכבת מוזיקה
                      </button>
                      <button
                        type="button"
                        onClick={() => onSendToYemot(item)}
                        className="flex-1 rounded-md bg-emerald-500/15 border border-emerald-400/30 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                      >
                        העלה לימות
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <VoiceLibraryModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        selectedVoiceId={selectedVocalVoice.id}
        onSelectVoice={(voice) => setSelectedVocalVoice(voice)}
        favoriteIds={favoriteVoiceIds}
        onToggleFavorite={onToggleFavoriteVoice}
      />
    </div>
  );
}
