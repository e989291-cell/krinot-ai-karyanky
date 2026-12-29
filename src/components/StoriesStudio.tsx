import {
  BookOpen,
  Download,
  HardDrive,
  Layers,
  Loader2,
  Mic2,
  Music,
  PhoneOutgoing,
  Play,
  Square,
  Wand2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getFeaturedHebrewVoices, getVoiceTierBadgeClass } from "../data/voiceMatrix";
import { AudioAsset, VoicePersona } from "../types/studio";
import {
  decodeBase64ToAudioBuffer,
  encodeAudioBufferToWav,
  extractWaveformPeaks,
  formatTimecode,
  getAudioContext,
  mixVoiceAndMusicToWav,
  renderSpeedAndPitchToWav,
} from "../utils/audioEngine";
import VoiceLibraryModal from "./VoiceLibraryModal";

interface StoriesStudioProps {
  selectedVoice: VoicePersona;
  onSelectVoice: (voice: VoicePersona) => void;
  defaultSpeed: number;
  assets: AudioAsset[];
  favoriteVoiceIds: Set<string>;
  onToggleFavoriteVoice: (voiceId: string) => void;
  onAssetCreated: (asset: AudioAsset) => Promise<void>;
  onSendToEditor: (asset: AudioAsset, targetTrack: "voice" | "music" | "sfx") => void;
  onSendToYemot: (asset: AudioAsset) => void;
  remainingQuota: number;
  dailyLimit: number;
  onConsumeQuota: () => boolean;
  onOpenBackup: () => void;
}

const STORY_GENRES = [
  { id: "kids", label: "סיפור לילדים ושינה" },
  { id: "adventure", label: "הרפתקאות ומסתורין" },
  { id: "values", label: "חינוכי וערכי" },
  { id: "history", label: "סיפור היסטורי / אמיתי" },
  { id: "humor", label: "קליל ומצחיק" },
  { id: "drama", label: "דרמטי ומרגש" },
];

const STORY_LENGTHS = [
  { id: "min5", label: "5 דקות (מינימום) · כ-700 מילים", words: 700, minutes: 5 },
  { id: "long7", label: "7 דקות (מורחב) · כ-980 מילים", words: 980, minutes: 7 },
  { id: "epic10", label: "10 דקות (פרק מלא) · כ-1,380 מילים", words: 1380, minutes: 10 },
];

const MIN_STORY_WORDS = 650;

function splitStoryIntoChunks(text: string, maxWordsPerChunk = 160): string[] {
  const paragraphs = text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";
  let currentWords = 0;

  const pushSentence = (sentence: string) => {
    const wc = sentence.split(/\s+/).filter(Boolean).length;
    if (currentWords > 0 && currentWords + wc > maxWordsPerChunk) {
      chunks.push(current.trim());
      current = sentence;
      currentWords = wc;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
      currentWords += wc;
    }
  };

  for (const para of paragraphs) {
    const paraWords = para.split(/\s+/).filter(Boolean).length;
    if (paraWords <= maxWordsPerChunk) {
      if (currentWords > 0 && currentWords + paraWords > maxWordsPerChunk) {
        chunks.push(current.trim());
        current = para;
        currentWords = paraWords;
      } else {
        current = current ? `${current}\n\n${para}` : para;
        currentWords += paraWords;
      }
    } else {
      const sentences = para.split(/(?<=[.!?])\s+/).filter(Boolean);
      for (const s of sentences) {
        pushSentence(s);
      }
    }
  }
  if (current.trim()) {
    chunks.push(current.trim());
  }
  return chunks;
}

async function stitchBuffersWithPause(
  buffers: AudioBuffer[],
  pauseSec = 0.45
): Promise<{ wavBase64: string; durationSec: number }> {
  const ctx = getAudioContext();
  const sampleRate = buffers[0]?.sampleRate || 24000;
  const numChannels = Math.max(...buffers.map((b) => b.numberOfChannels), 1);
  const pauseSamples = Math.floor(sampleRate * pauseSec);
  const totalFrames =
    buffers.reduce((sum, b) => sum + Math.round((b.length / b.sampleRate) * sampleRate), 0) +
    pauseSamples * Math.max(0, buffers.length - 1);

  const outBuffer = ctx.createBuffer(numChannels, Math.max(1, totalFrames), sampleRate);
  let cursor = 0;

  for (let i = 0; i < buffers.length; i++) {
    const buf = buffers[i];
    const targetLen = Math.round((buf.length / buf.sampleRate) * sampleRate);
    for (let ch = 0; ch < numChannels; ch++) {
      const src = buf.getChannelData(Math.min(ch, buf.numberOfChannels - 1));
      const dst = outBuffer.getChannelData(ch);
      if (buf.sampleRate === sampleRate) {
        dst.set(src, cursor);
      } else {
        const ratio = buf.length / Math.max(1, targetLen);
        for (let k = 0; k < targetLen; k++) {
          const srcIdx = Math.min(src.length - 1, Math.floor(k * ratio));
          dst[cursor + k] = src[srcIdx] || 0;
        }
      }
    }
    cursor += targetLen + pauseSamples;
  }

  const encoded = encodeAudioBufferToWav(outBuffer);
  return { wavBase64: encoded.wavBase64, durationSec: encoded.durationSec };
}

const STORY_IDEAS = [
  "ילד סקרן שגילה מגדלור ישן שמאיר כוכבים בשמיים",
  "מסע בזמן לירושלים הקדומה בעקבות מפה מסתורית",
  "שני חברים שמוצאים כינור קסום בחנות עתיקות",
  "סודו של העץ העתיק במרכז הכפר שלימד את כולם סבלנות",
];

export default function StoriesStudio({
  selectedVoice,
  onSelectVoice,
  defaultSpeed,
  assets,
  favoriteVoiceIds,
  onToggleFavoriteVoice,
  onAssetCreated,
  onSendToEditor,
  onSendToYemot,
  remainingQuota,
  dailyLimit,
  onConsumeQuota,
  onOpenBackup,
}: StoriesStudioProps) {
  const featuredVoices = useMemo(() => getFeaturedHebrewVoices(), []);
  const musicAssets = useMemo(() => assets.filter((a) => a.type === "music"), [assets]);

  const [topic, setTopic] = useState(STORY_IDEAS[0]);
  const [genre, setGenre] = useState(STORY_GENRES[0].label);
  const [lengthId, setLengthId] = useState("min5");
  const [customMinutes, setCustomMinutes] = useState<number>(12);
  const [customScript, setCustomScript] = useState("");
  const [storyTitle, setStoryTitle] = useState("");
  const [selectedMusicId, setSelectedMusicId] = useState<string>("");
  const [musicVolume, setMusicVolume] = useState<number>(0.22);
  const [speed, setSpeed] = useState<number>(defaultSpeed);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);

  const [isWriting, setIsWriting] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [generatedAsset, setGeneratedAsset] = useState<AudioAsset | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const scriptWordCount = useMemo(
    () => customScript.trim().split(/\s+/).filter(Boolean).length,
    [customScript]
  );
  const estimatedMinutes = useMemo(
    () => scriptWordCount / (135 * Math.max(0.65, speed)),
    [scriptWordCount, speed]
  );

  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setSpeed(defaultSpeed);
  }, [defaultSpeed]);

  useEffect(() => {
    return () => {
      if (audioRef.current) audioRef.current.pause();
    };
  }, []);

  const handleWriteStoryOnly = async () => {
    if (!topic.trim()) {
      setErrorMsg("יש להזין רעיון או נושא לסיפור.");
      return;
    }
    setErrorMsg(null);
    setIsWriting(true);
    try {
      const targetWords =
        lengthId === "custom"
          ? Math.max(700, Math.min(4200, Math.round(customMinutes * 138)))
          : (STORY_LENGTHS.find((l) => l.id === lengthId) || STORY_LENGTHS[0]).words;
      const res = await fetch("/api/story/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          genre,
          targetWords,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בכתיבת הסיפור.");
      setStoryTitle(data.title || "סיפור חדש");
      setCustomScript(data.story || "");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "שגיאה בכתיבת הסיפור.");
    } finally {
      setIsWriting(false);
    }
  };

  const handleCreateFullStory = async () => {
    if (remainingQuota <= 0) {
      setErrorMsg(`הגעת למכסה היומית של ${dailyLimit} סיפורים להיום. ניתן להגדיל את המכסה בהגדרות.`);
      return;
    }

    setErrorMsg(null);
    setIsGenerating(true);

    try {
      let title = storyTitle.trim();
      let scriptText = customScript.trim();

      if (!scriptText) {
        if (!topic.trim()) {
          throw new Error("יש להזין נושא או לכתוב את טקסט הסיפור תחילה.");
        }
        const targetWords =
          lengthId === "custom"
            ? Math.max(700, Math.min(4200, Math.round(customMinutes * 138)))
            : Math.max(700, (STORY_LENGTHS.find((l) => l.id === lengthId) || STORY_LENGTHS[0]).words);
        const storyMinutes =
          lengthId === "custom"
            ? Math.max(5, Math.min(30, customMinutes))
            : (STORY_LENGTHS.find((l) => l.id === lengthId) || STORY_LENGTHS[0]).minutes;
        setProgressLabel(`כותב סיפור מלא (כ-${storyMinutes} דקות)...`);
        const storyRes = await fetch("/api/story/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: topic.trim(),
            genre,
            targetWords,
          }),
        });
        const storyData = await storyRes.json();
        if (!storyRes.ok) throw new Error(storyData.error || "שגיאה בכתיבת הסיפור.");
        title = storyData.title || topic.trim().slice(0, 32);
        scriptText = storyData.story || "";
        setStoryTitle(title);
        setCustomScript(scriptText);
      }

      if (!scriptText) {
        throw new Error("הסיפור שנוצר ריק. נסה שוב עם תיאור מפורט יותר.");
      }

      const chunks = splitStoryIntoChunks(scriptText, 160);
      const chunkBuffers: AudioBuffer[] = [];

      for (let i = 0; i < chunks.length; i++) {
        setProgressLabel(`מקליט חלק ${i + 1} מתוך ${chunks.length} של הסיפור...`);
        const ttsRes = await fetch("/api/tts/single", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: chunks[i],
            voiceName: selectedVoice.baseVoice,
            stylePrompt: `${selectedVoice.stylePrompt} Warm captivating Hebrew storyteller narration with expressive pauses and gentle pacing.`,
            model: "gemini-3.8-flash-tts",
          }),
        });
        const ttsData = await ttsRes.json();
        if (!ttsRes.ok) throw new Error(ttsData.error || `שגיאה בהפקת חלק ${i + 1} של הסיפור.`);
        const decodedChunk = await decodeBase64ToAudioBuffer(ttsData.audioBase64);
        chunkBuffers.push(decodedChunk);
      }

      setProgressLabel("מחבר את כל חלקי הסיפור לקובץ אחד חלק...");
      const stitched = await stitchBuffersWithPause(chunkBuffers, 0.45);

      const speedRendered = await renderSpeedAndPitchToWav(
        stitched.wavBase64,
        speed,
        (selectedVoice.pitchOffset || 0) * 0.5
      );

      let finalBase64 = speedRendered.wavBase64;
      let finalDuration = speedRendered.durationSec;
      let finalPeaks = speedRendered.peaks;

      const bgMusic = selectedMusicId ? musicAssets.find((m) => m.id === selectedMusicId) : undefined;
      if (bgMusic) {
        setProgressLabel("משלב מוזיקת אווירה ברקע...");
        const mixed = await mixVoiceAndMusicToWav({
          voiceBase64: finalBase64,
          musicBase64: bgMusic.audioBase64,
          musicVolume,
          voiceVolume: 1.05,
          autoDuck: true,
          introSec: 1.4,
          outroSec: 2.5,
        });
        finalBase64 = mixed.wavBase64;
        finalDuration = mixed.durationSec;
        const decoded = await decodeBase64ToAudioBuffer(finalBase64);
        finalPeaks = extractWaveformPeaks(decoded, 120);
      }

      const asset: AudioAsset = {
        id: `story-${Date.now()}`,
        title: title || `סיפור — ${genre}`,
        type: "story",
        audioBase64: finalBase64,
        mimeType: "audio/wav",
        durationSec: finalDuration,
        peaks: finalPeaks,
        createdAt: Date.now(),
        subtitle: `סיפור (${genre}) · ${selectedVoice.displayName}`,
        lyrics: scriptText,
      };

      onConsumeQuota();
      await onAssetCreated(asset);
      setGeneratedAsset(asset);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "שגיאה ביצירת הסיפור.");
    } finally {
      setIsGenerating(false);
      setProgressLabel(null);
    }
  };

  const togglePlay = () => {
    if (!generatedAsset) return;
    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      return;
    }
    const audio = new Audio(`data:${generatedAsset.mimeType};base64,${generatedAsset.audioBase64}`);
    audio.onended = () => setIsPlaying(false);
    audio.onerror = () => setIsPlaying(false);
    audioRef.current = audio;
    setIsPlaying(true);
    audio.play().catch(() => setIsPlaying(false));
  };

  const handleDownload = () => {
    if (!generatedAsset) return;
    const link = document.createElement("a");
    link.href = `data:${generatedAsset.mimeType};base64,${generatedAsset.audioBase64}`;
    link.download = `${generatedAsset.title.replace(/[^\u0590-\u05FFa-zA-Z0-9_-]+/g, "_")}.wav`;
    link.click();
  };

  const recentStories = useMemo(
    () => assets.filter((a) => a.type === "story").slice(0, 8),
    [assets]
  );

  return (
    <div className="space-y-6">
      {/* Header with Daily Quota */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#272C37] pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <BookOpen className="h-7 w-7 studio-accent-text" />
            <span>אולפן יצירת סיפורים מוקראים</span>
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            כתוב רעיון או סיפור מוכן, בחר קריין ומוזיקת רקע, והפק סיפור אודיו מלא באיכות אולפן.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-[#272C37] bg-[#161920] px-4 py-2 text-xs">
            <span className="text-slate-400">מכסה יומית לסיפורים: </span>
            <span
              className={`font-mono font-bold tabular-nums ${
                remainingQuota > 0 ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              נותרו {remainingQuota} מתוך {dailyLimit}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenBackup}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#161920] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-amber-400/60 cursor-pointer whitespace-nowrap"
          >
            <HardDrive className="h-3.5 w-3.5 studio-accent-text" />
            <span>גיבוי לפני יצירה</span>
          </button>
        </div>
      </div>

      {/* Story Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Main Story Builder */}
        <div className="lg:col-span-8 space-y-4">
          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-bold text-white">נושא או רעיון לסיפור</label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="לדוגמה: הרפתקה של שתי אחיות ביער קסום..."
                className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {STORY_IDEAS.map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => setTopic(idea)}
                    className="rounded-md border border-[#272C37] bg-[#0F1115] px-2.5 py-1 text-[11px] text-slate-300 hover:border-sky-400/60 hover:text-white cursor-pointer"
                  >
                    {idea}
                  </button>
                ))}
              </div>
            </div>

            {/* Genre & Length */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-300">סוג הסיפור</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {STORY_GENRES.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGenre(g.label)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium text-right transition-colors cursor-pointer ${
                        genre === g.label
                          ? "studio-accent-btn font-bold border-transparent"
                          : "border-[#272C37] bg-[#0F1115] text-slate-300 hover:text-white"
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-300">אורך הסיפור</span>
                <div className="space-y-1.5">
                  {STORY_LENGTHS.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => setLengthId(l.id)}
                      className={`w-full rounded-lg border px-3 py-2 text-xs font-medium text-right transition-colors cursor-pointer ${
                        lengthId === l.id
                          ? "border-sky-400 bg-sky-500/15 text-sky-200 font-bold"
                          : "border-[#272C37] bg-[#0F1115] text-slate-300 hover:text-white"
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}

                  <div
                    onClick={() => setLengthId("custom")}
                    className={`w-full rounded-lg border px-3 py-2 transition-colors cursor-pointer space-y-2 ${
                      lengthId === "custom"
                        ? "border-sky-400 bg-sky-500/15"
                        : "border-[#272C37] bg-[#0F1115] hover:border-slate-500"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={
                          lengthId === "custom" ? "text-sky-200 font-bold" : "text-slate-300 font-medium"
                        }
                      >
                        זמן אישי (מינימום 5 דקות)
                      </span>
                      <span className="font-mono text-[11px] text-sky-300 tabular-nums">
                        {customMinutes} דק׳ · כ-{Math.round(customMinutes * 138)} מילים
                      </span>
                    </div>
                    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="range"
                        min={5}
                        max={30}
                        step={1}
                        value={customMinutes}
                        onChange={(e) => {
                          setLengthId("custom");
                          setCustomMinutes(Math.max(5, Math.min(30, Number(e.target.value) || 5)));
                        }}
                        className="studio-slider studio-slider-cyan flex-1"
                      />
                      <input
                        type="number"
                        min={5}
                        max={30}
                        value={customMinutes}
                        aria-label="דקות אישיות לסיפור"
                        onChange={(e) => {
                          setLengthId("custom");
                          setCustomMinutes(Math.max(5, Math.min(30, Number(e.target.value) || 5)));
                        }}
                        className="w-14 rounded border border-[#272C37] bg-[#161920] px-1.5 py-1 text-center font-mono text-xs text-white focus:border-sky-400 focus:outline-none tabular-nums"
                      />
                      <span className="text-[11px] text-slate-400">דק׳</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Script Textbox */}
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-200">
                  טקסט הסיפור (אופציונלי — לחץ &quot;כתוב סיפור&quot; או הקלב בעצמך)
                </label>
                <button
                  type="button"
                  disabled={isWriting || !topic.trim()}
                  onClick={handleWriteStoryOnly}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40 cursor-pointer"
                >
                  {isWriting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5" />
                  )}
                  <span>{isWriting ? "כותב סיפור..." : "כתוב סיפור בעברית"}</span>
                </button>
              </div>

              {storyTitle && (
                <input
                  type="text"
                  value={storyTitle}
                  onChange={(e) => setStoryTitle(e.target.value)}
                  placeholder="שם הסיפור"
                  className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
                />
              )}

              <textarea
                rows={8}
                value={customScript}
                onChange={(e) => setCustomScript(e.target.value)}
                placeholder="כאן יופיע הסיפור המלא באורך מינימלי של 5 דקות (כ-700 מילים ומעלה), ותוכל לערוך כל מילה לפני ההקראה..."
                className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none leading-relaxed"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
                <span
                  className={
                    scriptWordCount === 0
                      ? "text-slate-400"
                      : scriptWordCount >= MIN_STORY_WORDS
                        ? "text-emerald-400 font-semibold"
                        : "text-amber-300 font-semibold"
                  }
                >
                  {scriptWordCount > 0
                    ? `${scriptWordCount} מילים · זמן הקראה משוער: כ-${estimatedMinutes.toFixed(1)} דקות`
                    : "אורך יעד מינימלי: 5 דקות מלאות (כ-700 מילים)"}
                </span>
                {scriptWordCount > 0 && scriptWordCount < MIN_STORY_WORDS && (
                  <span className="text-amber-300">מומלץ להוסיף עוד תוכן כדי להגיע לפחות ל-5 דקות</span>
                )}
              </div>
            </div>

            {progressLabel && (
              <div className="rounded-lg border border-sky-400/40 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-200 flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                <span>{progressLabel}</span>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#272C37]">
              <span className="text-xs text-slate-400 tabular-nums">
                קול נבחר: <strong className="text-white">{selectedVoice.displayName}</strong> · מהירות{" "}
                {speed.toFixed(2)}×
              </span>

              <button
                type="button"
                disabled={isGenerating || remainingQuota <= 0}
                onClick={handleCreateFullStory}
                className="inline-flex items-center gap-2 rounded-xl studio-accent-btn px-5 py-2.5 text-sm font-bold disabled:opacity-45 cursor-pointer"
              >
                {isGenerating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <BookOpen className="h-4 w-4" />
                )}
                <span>
                  {isGenerating
                    ? "מפיק סיפור ארוך..."
                    : remainingQuota <= 0
                      ? "המכסה היומית נוצלה"
                      : "צור סיפור מלא (5+ דקות)"}
                </span>
              </button>
            </div>
          </div>

          {/* Generated Result Card */}
          {generatedAsset && (
            <div className="rounded-xl border border-emerald-400/50 bg-[#161920] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    {generatedAsset.title}
                  </h3>
                  <p className="text-xs text-slate-400 tabular-nums">
                    משך: {formatTimecode(generatedAsset.durationSec)} · {generatedAsset.subtitle}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="inline-flex items-center gap-1.5 rounded-lg studio-accent-btn px-3.5 py-2 text-xs font-bold cursor-pointer"
                  >
                    {isPlaying ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{isPlaying ? "עצור" : "נגן סיפור"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendToEditor(generatedAsset, "voice")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs font-semibold text-sky-300 hover:border-sky-400/60 cursor-pointer"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>שלח לעורך</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendToYemot(generatedAsset)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs font-semibold text-emerald-300 hover:border-emerald-400/60 cursor-pointer"
                  >
                    <PhoneOutgoing className="h-3.5 w-3.5" />
                    <span>לימות המשיח</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs font-semibold text-slate-200 hover:text-white cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>WAV</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Sidebar: Narrator, Speed, Background Music & Recent Stories */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Mic2 className="h-4 w-4 studio-accent-text" />
                <span>מספר הסיפור</span>
              </h2>
              <button
                type="button"
                onClick={() => setIsVoiceModalOpen(true)}
                className="text-xs font-semibold text-sky-300 hover:text-sky-200 cursor-pointer"
              >
                כל 10,000 הקולות
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">{selectedVoice.displayName}</p>
                <p className="text-[11px] text-slate-400 truncate">{selectedVoice.useCaseLabel}</p>
              </div>
              <span
                className={`rounded-md border px-2 py-0.5 text-[10px] font-bold shrink-0 ${getVoiceTierBadgeClass(
                  selectedVoice.tierId
                )}`}
              >
                {selectedVoice.tierLabel}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {featuredVoices.slice(0, 4).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onSelectVoice(v)}
                  className={`rounded-md border px-2 py-1 text-[11px] cursor-pointer ${
                    selectedVoice.id === v.id
                      ? "studio-accent-btn font-bold border-transparent"
                      : "border-[#272C37] bg-[#0F1115] text-slate-300 hover:text-white"
                  }`}
                >
                  {v.displayName}
                </button>
              ))}
            </div>

            <div className="space-y-1.5 pt-2 border-t border-[#272C37]">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300 font-semibold">מהירות הקראת סיפור</span>
                <span className="font-mono font-bold studio-accent-text tabular-nums">
                  {speed.toFixed(2)}×
                </span>
              </div>
              <input
                type="range"
                min={0.65}
                max={1.5}
                step={0.05}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="studio-slider w-full"
              />
            </div>
          </div>

          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-4 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Music className="h-4 w-4 text-sky-400" />
              <span>מוזיקת אווירה ברקע</span>
            </h2>
            <select
              value={selectedMusicId}
              onChange={(e) => setSelectedMusicId(e.target.value)}
              className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs text-slate-200 focus:border-sky-400 focus:outline-none"
            >
              <option value="">ללא מוזיקת רקע</option>
              {musicAssets.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title} ({formatTimecode(m.durationSec)})
                </option>
              ))}
            </select>

            {selectedMusicId && (
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">עוצמת מוזיקה</span>
                  <span className="font-mono text-sky-300 tabular-nums">
                    {Math.round(musicVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.65}
                  step={0.01}
                  value={musicVolume}
                  onChange={(e) => setMusicVolume(Number(e.target.value))}
                  className="studio-slider studio-slider-cyan w-full"
                />
              </div>
            )}
          </div>

          {recentStories.length > 0 && (
            <div className="rounded-xl border border-[#272C37] bg-[#161920] p-4 space-y-2.5">
              <h2 className="text-sm font-bold text-white">סיפורים שנוצרו לאחרונה</h2>
              <div className="space-y-2">
                {recentStories.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setGeneratedAsset(st)}
                    className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] p-2.5 text-right hover:border-amber-400/50 cursor-pointer"
                  >
                    <p className="text-xs font-bold text-white truncate">{st.title}</p>
                    <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                      {formatTimecode(st.durationSec)} · {st.subtitle}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <VoiceLibraryModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        selectedVoiceId={selectedVoice.id}
        onSelectVoice={(v) => onSelectVoice(v)}
        favoriteIds={favoriteVoiceIds}
        onToggleFavorite={onToggleFavoriteVoice}
        previewSpeed={speed}
      />
    </div>
  );
}
