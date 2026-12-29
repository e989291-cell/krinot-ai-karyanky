import {
  Download,
  HardDrive,
  Layers,
  Loader2,
  Mic2,
  Music,
  PhoneOutgoing,
  Play,
  Plus,
  Radio,
  Sparkles,
  Square,
  Trash2,
  Users,
  Volume2,
  Wand2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  getVoicesByGender,
  PODCAST_TONES,
  PODCAST_TOPIC_PRESETS,
  PODCAST_VOICES,
  PodcastGender,
  PodcastGenderMode,
  PodcastVoiceOption,
} from "../data/podcastVoices";
import { AudioAsset, BaseGeminiVoice, VoicePersona } from "../types/studio";
import {
  formatTimecode,
  getAudioContext,
  mixVoiceAndMusicToWav,
  stitchWordSegmentsToWav,
} from "../utils/audioEngine";
import VoiceLibraryModal from "./VoiceLibraryModal";

interface PodcastStudioProps {
  assets: AudioAsset[];
  favoriteVoiceIds: Set<string>;
  onToggleFavoriteVoice: (id: string) => void;
  onAssetCreated: (asset: AudioAsset) => Promise<void>;
  onSendToEditor: (asset: AudioAsset, targetTrack: "voice" | "music" | "sfx") => void;
  onSendToYemot: (asset: AudioAsset) => void;
  remainingQuota: number;
  dailyLimit: number;
  onConsumeQuota: () => boolean;
  onOpenBackup: () => void;
}

interface PodcastSpeaker {
  id: string;
  name: string;
  gender: PodcastGender;
  voiceId: string;
  voiceLabel: string;
  baseVoice: BaseGeminiVoice;
  stylePrompt: string;
  pitchOffset: number;
  roleLabel: string;
}

interface PodcastLine {
  id: string;
  speakerIndex: number;
  text: string;
}

const SPEAKER_ACCENTS = [
  {
    border: "border-amber-500/50",
    bg: "bg-amber-500/10",
    badge: "bg-amber-500 text-slate-950",
    text: "text-amber-400",
  },
  {
    border: "border-sky-400/50",
    bg: "bg-sky-500/10",
    badge: "bg-sky-400 text-slate-950",
    text: "text-sky-400",
  },
  {
    border: "border-emerald-400/50",
    bg: "bg-emerald-500/10",
    badge: "bg-emerald-400 text-slate-950",
    text: "text-emerald-400",
  },
  {
    border: "border-violet-400/50",
    bg: "bg-violet-500/10",
    badge: "bg-violet-400 text-slate-950",
    text: "text-violet-400",
  },
  {
    border: "border-rose-400/50",
    bg: "bg-rose-500/10",
    badge: "bg-rose-400 text-slate-950",
    text: "text-rose-400",
  },
  {
    border: "border-teal-400/50",
    bg: "bg-teal-500/10",
    badge: "bg-teal-400 text-slate-950",
    text: "text-teal-400",
  },
];

const QUICK_PODCAST_TAGS = [
  { label: "צחוק", token: "<laugh>" },
  { label: "נשימה", token: "<breath>" },
  { label: "הפתעה", token: "<gasp>" },
  { label: "כן (אישור)", token: "|yeah|" },
  { label: "אממ", token: "|mhm|" },
  { label: "התלהבות", token: "[excited]" },
];

const podcastPreviewCache = new Map<string, { audioBase64: string; mimeType: string }>();

function buildSpeakerForSlot(
  index: number,
  gender: PodcastGender
): PodcastSpeaker {
  const pool = getVoicesByGender(gender);
  const picked = pool[index % pool.length] || PODCAST_VOICES[0];
  return {
    id: `spk-${index}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: picked.defaultSpeakerName,
    gender,
    voiceId: picked.id,
    voiceLabel: picked.label,
    baseVoice: picked.baseVoice,
    stylePrompt: picked.stylePrompt,
    pitchOffset: picked.pitchOffset,
    roleLabel: picked.roleLabel,
  };
}

function buildInitialSpeakers(count: number, mode: PodcastGenderMode): PodcastSpeaker[] {
  const list: PodcastSpeaker[] = [];
  let maleIdx = 0;
  let femaleIdx = 0;
  for (let i = 0; i < count; i++) {
    const g: PodcastGender =
      mode === "male"
        ? "male"
        : mode === "female"
          ? "female"
          : i % 2 === 0
            ? "male"
            : "female";
    const poolIdx = g === "male" ? maleIdx++ : femaleIdx++;
    list.push(buildSpeakerForSlot(poolIdx, g));
  }
  return list;
}

export default function PodcastStudio({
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
}: PodcastStudioProps) {
  const [speakerCount, setSpeakerCount] = useState<number>(2);
  const [genderMode, setGenderMode] = useState<PodcastGenderMode>("mixed");
  const [speakers, setSpeakers] = useState<PodcastSpeaker[]>(() =>
    buildInitialSpeakers(2, "mixed")
  );

  const [episodeTitle, setEpisodeTitle] = useState<string>("פודקאסט חדש בקרינקי");
  const [topic, setTopic] = useState<string>(PODCAST_TOPIC_PRESETS[0]);
  const [tone, setTone] = useState<string>(PODCAST_TONES[0]);
  const [targetLineCount, setTargetLineCount] = useState<number>(8);
  const [useCustomLength, setUseCustomLength] = useState<boolean>(false);
  const [customMinutes, setCustomMinutes] = useState<number>(5);

  const [lines, setLines] = useState<PodcastLine[]>([
    {
      id: "pod-l1",
      speakerIndex: 0,
      text: "שלום לכולם וברוכים הבאים לפרק חדש באולפן הפודקאסטים של קרינקי! <breath> היום אנחנו מדברים על איך להפיק פודקאסט מקצועי בקלות.",
    },
    {
      id: "pod-l2",
      speakerIndex: 1,
      text: "|yeah| איזה כיף להיות כאן! הכי מדהים שאפשר לבחור כמה קולות שרוצים, בנים או בנות, ולהפיק פרק שלם תוך דקות <laugh>.",
    },
  ]);

  // Optional background music mix for the podcast
  const [enableBgMusic, setEnableBgMusic] = useState<boolean>(false);
  const [selectedMusicId, setSelectedMusicId] = useState<string>("");
  const [bgMusicVolume, setBgMusicVolume] = useState<number>(0.26);
  const [turnGapMs, setTurnGapMs] = useState<number>(150);

  // States for AI writing, voice previewing, and full podcast generation
  const [isWritingScript, setIsWritingScript] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestAsset, setLatestAsset] = useState<AudioAsset | null>(null);

  // Voice preview state
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Optional 10,000 male voice library modal for any male speaker slot
  const [maleModalSpeakerIdx, setMaleModalSpeakerIdx] = useState<number | null>(null);

  const musicCandidates = useMemo(
    () => assets.filter((a) => a.type === "music" || a.type === "uploaded"),
    [assets]
  );

  const podcastAssets = useMemo(
    () => assets.filter((a) => a.type === "dialogue"),
    [assets]
  );

  useEffect(() => {
    if (!selectedMusicId && musicCandidates.length > 0) {
      setSelectedMusicId(musicCandidates[0].id);
    }
  }, [musicCandidates, selectedMusicId]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPlayingId(null);
  };

  const playBase64 = (id: string, base64: string, mimeType = "audio/wav") => {
    if (playingId === id) {
      stopAudio();
      return;
    }
    stopAudio();
    const audio = new Audio(`data:${mimeType};base64,${base64}`);
    audio.onended = () => setPlayingId(null);
    audio.play().catch(() => setPlayingId(null));
    audioRef.current = audio;
    setPlayingId(id);
  };

  const handleChangeSpeakerCount = (nextCount: number) => {
    setSpeakerCount(nextCount);
    setSpeakers((prev) => {
      if (nextCount === prev.length) return prev;
      if (nextCount < prev.length) {
        return prev.slice(0, nextCount);
      }
      const next = [...prev];
      for (let i = prev.length; i < nextCount; i++) {
        const g: PodcastGender =
          genderMode === "male"
            ? "male"
            : genderMode === "female"
              ? "female"
              : i % 2 === 0
                ? "male"
                : "female";
        next.push(buildSpeakerForSlot(i, g));
      }
      return next;
    });
    setLines((prev) =>
      prev.map((l) => ({
        ...l,
        speakerIndex: l.speakerIndex >= nextCount ? l.speakerIndex % nextCount : l.speakerIndex,
      }))
    );
  };

  const handleChangeGenderMode = (nextMode: PodcastGenderMode) => {
    setGenderMode(nextMode);
    setSpeakers(buildInitialSpeakers(speakerCount, nextMode));
  };

  const handleSpeakerGenderToggle = (idx: number, nextGender: PodcastGender) => {
    setSpeakers((prev) =>
      prev.map((s, i) => {
        if (i !== idx || s.gender === nextGender) return s;
        const pool = getVoicesByGender(nextGender);
        const picked = pool[i % pool.length] || pool[0];
        return {
          ...s,
          name: picked.defaultSpeakerName,
          gender: nextGender,
          voiceId: picked.id,
          voiceLabel: picked.label,
          baseVoice: picked.baseVoice,
          stylePrompt: picked.stylePrompt,
          pitchOffset: picked.pitchOffset,
          roleLabel: picked.roleLabel,
        };
      })
    );
  };

  const handleSelectPodcastVoice = (idx: number, voiceOption: PodcastVoiceOption) => {
    setSpeakers((prev) =>
      prev.map((s, i) =>
        i === idx
          ? {
              ...s,
              gender: voiceOption.gender,
              voiceId: voiceOption.id,
              voiceLabel: voiceOption.label,
              baseVoice: voiceOption.baseVoice,
              stylePrompt: voiceOption.stylePrompt,
              pitchOffset: voiceOption.pitchOffset,
              roleLabel: voiceOption.roleLabel,
            }
          : s
      )
    );
  };

  const handleSelectMaleLibraryVoice = (idx: number, persona: VoicePersona) => {
    setSpeakers((prev) =>
      prev.map((s, i) =>
        i === idx
          ? {
              ...s,
              gender: "male",
              voiceId: persona.id,
              voiceLabel: `${persona.displayName} (#${persona.voiceNumber} · ${persona.archetypeLabel})`,
              baseVoice: persona.baseVoice,
              stylePrompt: persona.stylePrompt,
              pitchOffset: persona.pitchOffset,
              roleLabel: persona.archetypeLabel,
            }
          : s
      )
    );
  };

  const handlePreviewSpeaker = async (speaker: PodcastSpeaker) => {
    const previewKey = `spk-prev-${speaker.id}`;
    if (playingId === previewKey) {
      stopAudio();
      return;
    }

    setErrorMsg(null);
    const sampleText =
      speaker.gender === "female"
        ? `שלום, אני ${speaker.name}, ואני מוכנה להנחות איתך את הפודקאסט הזה!`
        : `שלום, אני ${speaker.name}, ואני מוכן להנחות איתך את הפודקאסט הזה!`;

    const cacheKey = `${speaker.voiceId}::${speaker.name}`;
    const cached = podcastPreviewCache.get(cacheKey);
    if (cached) {
      playBase64(previewKey, cached.audioBase64, cached.mimeType);
      return;
    }

    setPreviewLoadingId(speaker.id);
    stopAudio();
    try {
      const res = await fetch("/api/tts/single", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: sampleText,
          voiceName: speaker.baseVoice,
          stylePrompt: speaker.stylePrompt,
          model: "gemini-3.8-flash-lite-tts",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בהשמעת דוגמת הקול");
      const mimeType = data.mimeType || "audio/wav";
      podcastPreviewCache.set(cacheKey, { audioBase64: data.audioBase64, mimeType });
      playBase64(previewKey, data.audioBase64, mimeType);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "שגיאה בהשמעת דוגמת הקול");
    } finally {
      setPreviewLoadingId(null);
    }
  };

  const handleWritePodcastScript = async () => {
    if (!topic.trim()) {
      setErrorMsg("יש להזין נושא לפודקאסט לפני כתיבת התסריט.");
      return;
    }
    setErrorMsg(null);
    setIsWritingScript(true);
    try {
      const res = await fetch("/api/podcast/script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          tone,
          lineCount: useCustomLength
            ? Math.max(4, Math.min(45, Math.round(customMinutes * 3.5)))
            : targetLineCount,
          speakers: speakers.map((s) => ({
            name: s.name || "דובר",
            gender: s.gender,
            roleLabel: s.roleLabel,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בכתיבת תסריט הפודקאסט");
      if (data.title) setEpisodeTitle(data.title);
      if (Array.isArray(data.lines) && data.lines.length > 0) {
        setLines(
          data.lines.map((l: { speakerIndex: number; text: string }, idx: number) => ({
            id: `pod-ai-${Date.now()}-${idx}`,
            speakerIndex: Math.min(speakers.length - 1, Math.max(0, l.speakerIndex)),
            text: l.text,
          }))
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "שגיאה בכתיבת תסריט הפודקאסט");
    } finally {
      setIsWritingScript(false);
    }
  };

  const handleGeneratePodcast = async () => {
    if (remainingQuota <= 0) {
      setErrorMsg(`הגעת למכסה היומית של ${dailyLimit} פודקאסטים להיום. ניתן להגדיל את המכסה בהגדרות.`);
      return;
    }
    const cleanLines = lines.filter((l) => l.text.trim().length > 0);
    if (cleanLines.length === 0) {
      setErrorMsg("יש להזין לפחות שורה אחת בתסריט הפודקאסט.");
      return;
    }

    setErrorMsg(null);
    setIsGenerating(true);
    setProgressText("מתחיל בהפקת הפודקאסט...");
    stopAudio();

    try {
      await getAudioContext().resume().catch(() => {});

      const results: Array<{ audioBase64: string; pitchSemitones: number }> = new Array(
        cleanLines.length
      );
      let done = 0;
      const batchSize = 3;

      for (let start = 0; start < cleanLines.length; start += batchSize) {
        const slice = cleanLines.slice(start, start + batchSize);
        setProgressText(
          `מקליט שורות ${start + 1}–${Math.min(start + slice.length, cleanLines.length)} מתוך ${cleanLines.length}...`
        );

        await Promise.all(
          slice.map(async (line, offset) => {
            const idx = start + offset;
            const speaker = speakers[line.speakerIndex] || speakers[0];
            const res = await fetch("/api/tts/single", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                text: line.text.trim(),
                voiceName: speaker.baseVoice,
                stylePrompt: speaker.stylePrompt,
                model: "gemini-3.8-flash-tts",
              }),
            });
            const data = await res.json();
            if (!res.ok) {
              throw new Error(data.error || `שגיאה בהקלטת שורה ${idx + 1}`);
            }
            results[idx] = {
              audioBase64: data.audioBase64,
              pitchSemitones: speaker.pitchOffset,
            };
            done++;
            setProgressText(`הוקלטו ${done} מתוך ${cleanLines.length} שורות...`);
          })
        );
      }

      setProgressText("מחבר את כל הדוברים לפרק פודקאסט שלם...");
      const stitched = await stitchWordSegmentsToWav(results, turnGapMs / 1000);

      let finalBase64 = stitched.wavBase64;
      let finalDuration = stitched.durationSec;
      let finalPeaks = stitched.peaks;

      const bgTrack = musicCandidates.find((m) => m.id === selectedMusicId);
      if (enableBgMusic && bgTrack) {
        setProgressText("משלב מוזיקת רקע עם הנמכה אוטומטית בזמן דיבור...");
        const mixed = await mixVoiceAndMusicToWav({
          voiceBase64: stitched.wavBase64,
          musicBase64: bgTrack.audioBase64,
          voiceVolume: 1.05,
          musicVolume: bgMusicVolume,
          autoDuck: true,
          duckDepthDb: -13,
          introSec: 1.2,
          outroSec: 2.0,
        });
        finalBase64 = mixed.wavBase64;
        finalDuration = mixed.durationSec;
        finalPeaks = mixed.peaks;
      }

      const speakerNames = speakers.map((s) => s.name).join(", ");
      const asset: AudioAsset = {
        id: `podcast-${Date.now()}`,
        title: `פודקאסט · ${episodeTitle.trim() || "פרק חדש"}`,
        type: "dialogue",
        audioBase64: finalBase64,
        mimeType: "audio/wav",
        durationSec: finalDuration,
        peaks: finalPeaks,
        createdAt: Date.now(),
        subtitle: `${speakers.length} דוברים (${speakerNames}) · ${cleanLines.length} שורות`,
      };

      onConsumeQuota();
      await onAssetCreated(asset);
      setLatestAsset(asset);
      playBase64(asset.id, asset.audioBase64, asset.mimeType);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "אירעה שגיאה בהפקת הפודקאסט");
    } finally {
      setIsGenerating(false);
      setProgressText(null);
    }
  };

  const downloadAsset = (asset: AudioAsset) => {
    const a = document.createElement("a");
    a.href = `data:${asset.mimeType};base64,${asset.audioBase64}`;
    a.download = `${asset.title.replace(/[^\u0590-\u05FFa-zA-Z0-9_-]+/g, "_")}.wav`;
    a.click();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b border-[#272C37] pb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Radio className="h-6 w-6 text-amber-400" />
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              אולפן יצירת פודקאסטים ב-AI
            </h1>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            בחר כמה קולות ישתתפו בפודקאסט (2 עד 6 דוברים), בחר בנים / בנות / מעורב, בחר והשמע כל קול — והפק פרק שלם
          </p>
        </div>
      </div>

      {/* Step 1: Speaker Count + Gender Mode + Per-Speaker Voice Selection */}
      <section className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#272C37] pb-4">
          {/* Number of Speakers */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-amber-400">
              1. כמה קולות (משתתפים) יהיו בפודקאסט?
            </label>
            <div className="flex items-center gap-1.5">
              {[2, 3, 4, 5, 6].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => handleChangeSpeakerCount(cnt)}
                  className={`inline-flex h-9 min-w-[54px] items-center justify-center rounded-lg border px-3 text-xs font-bold transition-colors cursor-pointer ${
                    speakerCount === cnt
                      ? "border-amber-500 bg-amber-500 text-slate-950"
                      : "border-[#272C37] bg-[#0F1115] text-slate-300 hover:border-slate-500 hover:text-white"
                  }`}
                >
                  {cnt} קולות
                </button>
              ))}
            </div>
          </div>

          {/* Gender Mode */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-sky-400">
              2. איזה מין יהיו הדוברים?
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "male", label: "בנים בלבד" },
                  { id: "female", label: "בנות בלבד" },
                  { id: "mixed", label: "מעורב (בנים ובנות)" },
                ] as Array<{ id: PodcastGenderMode; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleChangeGenderMode(opt.id)}
                  className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    genderMode === opt.id
                      ? "border-sky-400 bg-sky-400 text-slate-950 font-bold"
                      : "border-[#272C37] bg-[#0F1115] text-slate-300 hover:border-slate-500 hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Individual Speaker Voice Cards */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <Users className="h-4 w-4 text-amber-400" />
              <span>3. בחירת קול, שם ומין לכל אחד מהמשתתפים ({speakers.length}):</span>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {speakers.map((spk, idx) => {
              const accent = SPEAKER_ACCENTS[idx % SPEAKER_ACCENTS.length];
              const genderVoices = getVoicesByGender(spk.gender);
              const isPreviewPlaying = playingId === `spk-prev-${spk.id}`;
              const isPreviewLoading = previewLoadingId === spk.id;
              const isStandardVoice = genderVoices.some((v) => v.id === spk.voiceId);

              return (
                <div
                  key={spk.id}
                  className={`rounded-lg border ${accent.border} bg-[#0F1115] p-3.5 space-y-3`}
                >
                  {/* Card Top: Badge + Individual Gender Switch */}
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded px-2 py-0.5 text-[11px] font-bold ${accent.badge}`}>
                      קול {idx + 1}
                    </span>

                    <div className="flex items-center gap-1 rounded-md border border-[#272C37] bg-[#161920] p-0.5">
                      <button
                        type="button"
                        onClick={() => handleSpeakerGenderToggle(idx, "male")}
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold cursor-pointer ${
                          spk.gender === "male"
                            ? "bg-amber-500 text-slate-950"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        בן
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSpeakerGenderToggle(idx, "female")}
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold cursor-pointer ${
                          spk.gender === "female"
                            ? "bg-sky-400 text-slate-950"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        בת
                      </button>
                    </div>
                  </div>

                  {/* Speaker Name Input */}
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">שם הדובר</label>
                    <input
                      type="text"
                      value={spk.name}
                      onChange={(e) =>
                        setSpeakers((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, name: e.target.value } : item
                          )
                        )
                      }
                      placeholder="שם המשתתף..."
                      className="w-full rounded-md border border-[#272C37] bg-[#161920] px-2.5 py-1.5 text-xs font-semibold text-white focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  {/* Voice Dropdown */}
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">
                      בחירת קול ({spk.gender === "male" ? "קולות בנים" : "קולות בנות"})
                    </label>
                    <select
                      value={isStandardVoice ? spk.voiceId : "__custom__"}
                      onChange={(e) => {
                        const found = genderVoices.find((v) => v.id === e.target.value);
                        if (found) handleSelectPodcastVoice(idx, found);
                      }}
                      className="w-full rounded-md border border-[#272C37] bg-[#161920] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                    >
                      {!isStandardVoice && (
                        <option value="__custom__">{spk.voiceLabel}</option>
                      )}
                      {genderVoices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Action Buttons: Listen Preview + Optional 10,000 Male Library */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handlePreviewSpeaker(spk)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        isPreviewPlaying
                          ? "border-sky-400 bg-sky-500/20 text-sky-300"
                          : "border-[#272C37] bg-[#161920] text-sky-300 hover:border-sky-400/60"
                      }`}
                    >
                      {isPreviewLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                      ) : isPreviewPlaying ? (
                        <Square className="h-3 w-3" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isPreviewLoading
                          ? "טוען..."
                          : isPreviewPlaying
                            ? "עצור"
                            : "שמע קול"}
                      </span>
                    </button>

                    {spk.gender === "male" && (
                      <button
                        type="button"
                        onClick={() => setMaleModalSpeakerIdx(idx)}
                        className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                      >
                        <Mic2 className="h-3 w-3" />
                        <span>10,000 קולות</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Split Workspace: AI Script Generator + Script Editor (Left/Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Right Column (7 cols): AI Podcast Writer & Editable Lines */}
        <div className="lg:col-span-7 space-y-5">
          {/* AI Podcast Script Generator */}
          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-3.5">
            <h2 className="text-sm font-bold text-amber-400 flex items-center gap-1.5">
              <Wand2 className="h-4 w-4" />
              <span>כתיבת תסריט פודקאסט אוטומטית ב-AI ({speakers.length} דוברים)</span>
            </h2>

            <div className="flex flex-wrap gap-1.5">
              {PODCAST_TOPIC_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTopic(preset)}
                  className="rounded-md border border-[#272C37] bg-[#0F1115] px-2.5 py-1 text-[11px] text-slate-300 hover:border-amber-500/50 hover:text-amber-300 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="הקלד נושא לפרק הפודקאסט..."
              className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                aria-label="סגנון השיחה"
                className="rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
              >
                {PODCAST_TONES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={useCustomLength ? "custom" : String(targetLineCount)}
                  onChange={(e) => {
                    if (e.target.value === "custom") {
                      setUseCustomLength(true);
                    } else {
                      setUseCustomLength(false);
                      setTargetLineCount(Number(e.target.value));
                    }
                  }}
                  aria-label="אורך הפודקאסט"
                  className="rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
                >
                  <option value="6">קצר (6 שורות)</option>
                  <option value="8">רגיל (8 שורות)</option>
                  <option value="12">ארוך (12 שורות)</option>
                  <option value="16">מלא (16 שורות)</option>
                  <option value="custom">זמן אישי (דקות)</option>
                </select>

                {useCustomLength && (
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/10 px-2.5 py-1.5 text-xs text-sky-200 whitespace-nowrap">
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={customMinutes}
                      aria-label="דקות אישיות לפודקאסט"
                      onChange={(e) =>
                        setCustomMinutes(Math.max(1, Math.min(12, Number(e.target.value) || 1)))
                      }
                      className="w-12 rounded border border-[#272C37] bg-[#0F1115] px-1.5 py-0.5 text-center font-mono text-xs text-white focus:border-sky-400 focus:outline-none tabular-nums"
                    />
                    <span>דק׳ (~{Math.max(4, Math.min(45, Math.round(customMinutes * 3.5)))} שורות)</span>
                  </label>
                )}
              </div>

              <button
                type="button"
                onClick={handleWritePodcastScript}
                disabled={isWritingScript}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/60 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/25 disabled:opacity-50 cursor-pointer"
              >
                {isWritingScript ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5" />
                )}
                <span>{isWritingScript ? "כותב פרק..." : "כתוב תסריט פודקאסט"}</span>
              </button>
            </div>
          </div>

          {/* Script Lines Editor */}
          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex-1 min-w-[200px]">
                <label className="block text-[11px] text-slate-400 mb-1">שם הפרק</label>
                <input
                  type="text"
                  value={episodeTitle}
                  onChange={(e) => setEpisodeTitle(e.target.value)}
                  className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-1.5 text-sm font-semibold text-white focus:border-amber-500 focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() =>
                  setLines((prev) => [
                    ...prev,
                    {
                      id: `pod-line-${Date.now()}`,
                      speakerIndex:
                        prev.length > 0
                          ? (prev[prev.length - 1].speakerIndex + 1) % speakers.length
                          : 0,
                      text: "",
                    },
                  ])
                }
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#1D212B] px-3 py-2 text-xs font-semibold text-amber-400 hover:bg-[#272C37] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>הוסף שורת דיבור</span>
              </button>
            </div>

            <div className="space-y-3 max-h-[460px] overflow-y-auto pl-1">
              {lines.map((line, lineIdx) => {
                const spk = speakers[line.speakerIndex] || speakers[0];
                const accent = SPEAKER_ACCENTS[line.speakerIndex % SPEAKER_ACCENTS.length];
                return (
                  <div
                    key={line.id}
                    className={`rounded-lg border ${accent.border} bg-[#0F1115] p-3 space-y-2`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {/* Speaker Selector Pills */}
                      <div className="flex flex-wrap items-center gap-1">
                        {speakers.map((s, sIdx) => {
                          const sAccent = SPEAKER_ACCENTS[sIdx % SPEAKER_ACCENTS.length];
                          const isActive = line.speakerIndex === sIdx;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() =>
                                setLines((prev) =>
                                  prev.map((item) =>
                                    item.id === line.id
                                      ? { ...item, speakerIndex: sIdx }
                                      : item
                                  )
                                )
                              }
                              className={`rounded px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                                isActive
                                  ? sAccent.badge
                                  : "bg-[#161920] text-slate-400 hover:text-white"
                              }`}
                            >
                              {s.name || `קול ${sIdx + 1}`}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-1">
                        {QUICK_PODCAST_TAGS.slice(0, 4).map((tag) => (
                          <button
                            key={tag.token}
                            type="button"
                            onClick={() =>
                              setLines((prev) =>
                                prev.map((item) =>
                                  item.id === line.id
                                    ? { ...item, text: `${item.text.trim()} ${tag.token}` }
                                    : item
                                )
                              )
                            }
                            className="rounded bg-[#161920] px-1.5 py-0.5 text-[10px] text-slate-400 hover:text-amber-300 cursor-pointer"
                          >
                            +{tag.label}
                          </button>
                        ))}
                        {lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setLines((prev) => prev.filter((item) => item.id !== line.id))
                            }
                            aria-label="מחק שורה"
                            className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      value={line.text}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((item) =>
                            item.id === line.id ? { ...item, text: e.target.value } : item
                          )
                        )
                      }
                      placeholder={`מה ${spk.name} אומר/ת בשורה ${lineIdx + 1}...`}
                      className="w-full rounded-md border border-[#272C37] bg-[#161920] px-3 py-2 text-xs leading-relaxed text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Left Column (5 cols): Production Settings + Generate + Recent Podcasts */}
        <div className="lg:col-span-5 space-y-5">
          {/* Production & Music Mix Box */}
          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
            <h2 className="text-sm font-bold text-white">הפקה ומיקס פודקאסט</h2>

            <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3.5 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">רווח טבעי בין דובר לדובר</span>
                <span className="font-mono text-amber-400 tabular-nums">{turnGapMs}ms</span>
              </div>
              <input
                type="range"
                min={40}
                max={450}
                step={10}
                value={turnGapMs}
                onChange={(e) => setTurnGapMs(Number(e.target.value))}
                className="studio-slider w-full"
              />
            </div>

            {/* Optional Background Music */}
            <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-sky-300 flex items-center gap-1.5">
                  <Music className="h-3.5 w-3.5" />
                  <span>מוזיקת רקע לפודקאסט (אופציונלי)</span>
                </span>
                <button
                  type="button"
                  onClick={() => setEnableBgMusic((v) => !v)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    enableBgMusic
                      ? "bg-sky-400 text-slate-950"
                      : "border border-[#272C37] bg-[#161920] text-slate-300"
                  }`}
                >
                  {enableBgMusic ? "פעיל" : "כבוי"}
                </button>
              </div>

              {enableBgMusic && (
                <div className="space-y-2.5">
                  <select
                    value={selectedMusicId}
                    onChange={(e) => setSelectedMusicId(e.target.value)}
                    className="w-full rounded-md border border-[#272C37] bg-[#161920] px-2.5 py-2 text-xs text-white"
                  >
                    {musicCandidates.length === 0 ? (
                      <option value="">צור שיר רקע בלשונית יצירת שירים או העלה בעורך</option>
                    ) : (
                      musicCandidates.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title} ({formatTimecode(m.durationSec)})
                        </option>
                      ))
                    )}
                  </select>
                  <div className="flex items-center gap-3 text-[11px]">
                    <span className="text-slate-400">עוצמת מוזיקה:</span>
                    <input
                      type="range"
                      min={0.08}
                      max={0.65}
                      step={0.02}
                      value={bgMusicVolume}
                      onChange={(e) => setBgMusicVolume(Number(e.target.value))}
                      className="studio-slider studio-slider-cyan flex-1"
                    />
                    <span className="font-mono text-sky-300 tabular-nums">
                      {Math.round(bgMusicVolume * 100)}%
                    </span>
                  </div>
                </div>
              )}
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                {errorMsg}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 text-xs">
              <span
                className={`font-mono font-bold tabular-nums ${
                  remainingQuota > 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                מכסה יומית לפודקאסטים: נותרו {remainingQuota}/{dailyLimit}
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
              onClick={handleGeneratePodcast}
              disabled={isGenerating || remainingQuota <= 0}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg studio-accent-btn px-5 py-3 text-sm font-bold disabled:opacity-50 cursor-pointer"
            >
              {isGenerating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>
                {isGenerating
                  ? progressText || "מפיק פודקאסט..."
                  : remainingQuota <= 0
                    ? "המכסה היומית נוצלה"
                    : `הפק פודקאסט מלא (${speakers.length} קולות)`}
              </span>
            </button>

            {latestAsset && (
              <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3.5 space-y-2.5">
                <div className="text-xs font-bold text-emerald-300 truncate">
                  {latestAsset.title} ({formatTimecode(latestAsset.durationSec)})
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      playBase64(latestAsset.id, latestAsset.audioBase64, latestAsset.mimeType)
                    }
                    className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                  >
                    {playingId === latestAsset.id ? (
                      <Square className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    <span>{playingId === latestAsset.id ? "עצור" : "האזן לפרק"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadAsset(latestAsset)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#272C37] bg-[#161920] px-3 py-1.5 text-xs text-white hover:bg-[#242935] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>הורד WAV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendToEditor(latestAsset, "voice")}
                    className="inline-flex items-center gap-1 rounded-md bg-sky-500/20 px-2.5 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/30 cursor-pointer"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>לעורך</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendToYemot(latestAsset)}
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                  >
                    <PhoneOutgoing className="h-3.5 w-3.5" />
                    <span>ימות המשיח</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Generated Podcasts Library */}
          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">פודקאסטים שהופקו</h2>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {podcastAssets.length} פרקים
              </span>
            </div>

            {podcastAssets.length === 0 ? (
              <p className="py-5 text-center text-xs text-slate-500">
                עדיין לא הופקו פודקאסטים. בחר משתתפים, כתוב תסריט ולחץ על &quot;הפק פודקאסט מלא&quot;.
              </p>
            ) : (
              <div className="space-y-2 max-h-[260px] overflow-y-auto pl-1">
                {podcastAssets.slice(0, 10).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-white truncate">{item.title}</div>
                      <div className="text-[11px] text-slate-400 truncate tabular-nums">
                        {formatTimecode(item.durationSec)} {item.subtitle ? `· ${item.subtitle}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => playBase64(item.id, item.audioBase64, item.mimeType)}
                        className="p-1.5 rounded-md bg-[#1A1E27] text-amber-400 hover:bg-[#242935] cursor-pointer"
                        aria-label="נגן"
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
                        className="p-1.5 rounded-md bg-[#1A1E27] text-slate-300 hover:text-white cursor-pointer"
                        aria-label="הורד"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSendToEditor(item, "voice")}
                        className="rounded-md bg-sky-500/15 px-2 py-1 text-[11px] text-sky-300 hover:bg-sky-500/25 cursor-pointer"
                      >
                        לעורך
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 10,000 Male Voices Picker Modal for Male Podcast Speakers */}
      <VoiceLibraryModal
        isOpen={maleModalSpeakerIdx !== null}
        onClose={() => setMaleModalSpeakerIdx(null)}
        selectedVoiceId={
          maleModalSpeakerIdx !== null && speakers[maleModalSpeakerIdx]
            ? speakers[maleModalSpeakerIdx].voiceId
            : ""
        }
        onSelectVoice={(persona) => {
          if (maleModalSpeakerIdx !== null) {
            handleSelectMaleLibraryVoice(maleModalSpeakerIdx, persona);
          }
        }}
        favoriteIds={favoriteVoiceIds}
        onToggleFavorite={onToggleFavoriteVoice}
      />
    </div>
  );
}
