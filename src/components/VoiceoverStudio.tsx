import {
  AudioLines,
  BookOpen,
  Download,
  HardDrive,
  Layers,
  Loader2,
  Mic2,
  Music,
  PhoneOutgoing,
  Play,
  Plus,
  Shuffle,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Users,
  Volume2,
  Wand2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ScriptExample, VOICEOVER_EXAMPLES, YEMOT_CATEGORIES } from "../data/examples";
import {
  getDiverseHebrewMaleVoices,
  getFeaturedHebrewVoices,
  TOTAL_VOICE_PERSONAS,
} from "../data/voiceMatrix";
import { AudioAsset, ClonedVoiceProfile, VoicePersona } from "../types/studio";
import {
  decodeBase64ToAudioBuffer,
  decodeBlobToAudioBuffer,
  encodeAudioBufferToWav,
  extractWaveformPeaks,
  formatTimecode,
  getAudioContext,
  mixVoiceAndMusicToWav,
  MusicCurveMode,
  renderMusicScoreToWav,
  stitchWordSegmentsToWav,
} from "../utils/audioEngine";
import MusicLoopLibraryPanel from "./MusicLoopLibraryPanel";
import OutputAcousticFxPanel from "./OutputAcousticFxPanel";
import VoiceLibraryModal from "./VoiceLibraryModal";

interface VoiceoverStudioProps {
  selectedVoice: VoicePersona;
  onSelectVoice: (voice: VoicePersona) => void;
  clones: ClonedVoiceProfile[];
  assets: AudioAsset[];
  favoriteVoiceIds: Set<string>;
  onToggleFavoriteVoice: (id: string) => void;
  onAssetCreated: (asset: AudioAsset) => Promise<void>;
  onSendToEditor: (asset: AudioAsset, targetTrack: "voice" | "music" | "sfx") => void;
  onSendToYemot: (asset: AudioAsset) => void;
  onGoToClone: () => void;
  onGoToMusic: () => void;
  remainingQuota: number;
  dailyLimit: number;
  onConsumeQuota: () => boolean;
  onOpenBackup: () => void;
}

interface DialogueLine {
  id: string;
  speakerKey: "A" | "B";
  text: string;
}

const FEATURED_VOICES = getFeaturedHebrewVoices();

type ExpressionCategory = "all" | "sounds" | "emotions" | "pacing";

interface ExpressionChip {
  label: string;
  token: string;
  category: Exclude<ExpressionCategory, "all">;
}

const EXPRESSION_CHIPS: ExpressionChip[] = [
  // 5 existing
  { label: "צחוק טבעי", token: "<laugh>", category: "sounds" },
  { label: "נשימה", token: "<breath>", category: "sounds" },
  { label: "הפתעה", token: "<gasp>", category: "sounds" },
  { label: "אישור (כן)", token: "|yeah|", category: "sounds" },
  { label: "הנהון (אממ)", token: "|mhm|", category: "sounds" },
  // +25 new expressions (30 total)
  { label: "אנחה", token: "<sigh>", category: "sounds" },
  { label: "גיחוך קל", token: "<chuckle>", category: "sounds" },
  { label: "כחכוח גרון", token: "<cough>", category: "sounds" },
  { label: "פיהוק", token: "<yawn>", category: "sounds" },
  { label: "צחוק מתגלגל", token: "<giggle>", category: "sounds" },
  { label: "שריקה קלה", token: "<whistle>", category: "sounds" },
  { label: "בכי קל", token: "<sob>", category: "sounds" },
  { label: "אנחת רווחה", token: "<relieved sigh>", category: "sounds" },
  { label: "תדהמה", token: "|whoa|", category: "sounds" },
  { label: "אהה (הבנה)", token: "|aha|", category: "sounds" },

  { label: "לחישה", token: "[whispering]", category: "emotions" },
  { label: "התלהבות", token: "[excited]", category: "emotions" },
  { label: "דרמטי", token: "[dramatically]", category: "emotions" },
  { label: "שמח וחייכני", token: "[cheerfully]", category: "emotions" },
  { label: "רגוע ושליו", token: "[calmly]", category: "emotions" },
  { label: "רציני וסמכותי", token: "[seriously]", category: "emotions" },
  { label: "חם ומזמין", token: "[warmly]", category: "emotions" },
  { label: "מסתורי", token: "[mysteriously]", category: "emotions" },
  { label: "עצוב ומרגש", token: "[sadly]", category: "emotions" },
  { label: "גאה ובטוח", token: "[proudly]", category: "emotions" },

  { label: "צעקה / הכרזה", token: "[shouting]", category: "pacing" },
  { label: "דחוף ומהיר", token: "[urgently]", category: "pacing" },
  { label: "דיבור איטי", token: "[slowly]", category: "pacing" },
  { label: "עצירה קצרה", token: "[short pause]", category: "pacing" },
  { label: "קול בס עמוק", token: "[deep voice]", category: "pacing" },
];

const EXPRESSION_CATEGORIES: Array<{ id: ExpressionCategory; label: string }> = [
  { id: "all", label: `הכל (${EXPRESSION_CHIPS.length})` },
  { id: "sounds", label: "צלילים ותגובות" },
  { id: "emotions", label: "רגשות וטון" },
  { id: "pacing", label: "קצב והדגשה" },
];

function splitSpokenWordUnits(raw: string): string[] {
  const matches = raw.trim().match(/\[[^\]]+\]|<[^>]+>|\|[^|]+\||\S+/g);
  if (!matches || matches.length === 0) return [];
  const isTag = (t: string) =>
    (t.startsWith("[") && t.endsWith("]")) ||
    (t.startsWith("<") && t.endsWith(">")) ||
    (t.startsWith("|") && t.endsWith("|"));

  const units: string[] = [];
  let pendingTags: string[] = [];
  for (const tok of matches) {
    if (isTag(tok)) {
      pendingTags.push(tok);
    } else {
      if (pendingTags.length > 0) {
        units.push(`${pendingTags.join(" ")} ${tok}`);
        pendingTags = [];
      } else {
        units.push(tok);
      }
    }
  }
  if (pendingTags.length > 0) {
    if (units.length > 0) {
      units[units.length - 1] = `${units[units.length - 1]} ${pendingTags.join(" ")}`;
    } else {
      units.push(pendingTags.join(" "));
    }
  }
  return units;
}

export default function VoiceoverStudio({
  selectedVoice,
  onSelectVoice,
  clones,
  assets,
  favoriteVoiceIds,
  onToggleFavoriteVoice,
  onAssetCreated,
  onSendToEditor,
  onSendToYemot,
  onGoToClone,
  onGoToMusic,
  remainingQuota,
  dailyLimit,
  onConsumeQuota,
  onOpenBackup,
}: VoiceoverStudioProps) {
  const [mode, setMode] = useState<"single" | "dialogue">("single");
  const [selectedCloneId, setSelectedCloneId] = useState<string>("");
  const [customStyleOverride, setCustomStyleOverride] = useState<string>("");
  const [text, setText] = useState<string>(VOICEOVER_EXAMPLES[0].text || "");

  // Dual speaker state (male speakers)
  const [speakerAName, setSpeakerAName] = useState("נועם");
  const [speakerAVoice, setSpeakerAVoice] = useState<VoicePersona>(FEATURED_VOICES[0]);
  const [speakerBName, setSpeakerBName] = useState("דניאל");
  const [speakerBVoice, setSpeakerBVoice] = useState<VoicePersona>(FEATURED_VOICES[1]);
  const [dialogueLines, setDialogueLines] = useState<DialogueLine[]>([
    {
      id: "l1",
      speakerKey: "A",
      text: "שלום לכולם וברוכים הבאים לפרק חדש של קרינקי! <breath> היום נדבר על הפקת אודיו מקצועית בעברית.",
    },
    {
      id: "l2",
      speakerKey: "B",
      text: "|yeah| זה מדהים לראות כמה מהר אפשר ליצור קריינות ומוזיקה ולהעלות ישר לימות המשיח <laugh>.",
    },
  ]);

  // Smart Hebrew Wording & Script Adapter state
  const [wordingCategory, setWordingCategory] = useState<string>(YEMOT_CATEGORIES[0]);
  const [businessName, setBusinessName] = useState<string>("");
  const [scriptTopic, setScriptTopic] = useState<string>("");
  const [addNikud, setAddNikud] = useState<boolean>(true);
  const [isAdaptingWords, setIsAdaptingWords] = useState<boolean>(false);
  const [wordingTips, setWordingTips] = useState<string[]>([]);

  // Voice audition preview state
  const [isAuditioning, setIsAuditioning] = useState(false);
  const [auditioningVoiceId, setAuditioningVoiceId] = useState<string | null>(null);

  // Per-word voice mode ("same" = uniform voice, "per_word" = different voice for each word!)
  const [expressionCategory, setExpressionCategory] = useState<ExpressionCategory>("all");
  const [wordVoiceMode, setWordVoiceMode] = useState<"same" | "per_word">("same");
  const [wordVoiceOverrides, setWordVoiceOverrides] = useState<Record<number, VoicePersona>>({});
  const [wordSeed, setWordSeed] = useState<number>(0);
  const [wordGapMs, setWordGapMs] = useState<number>(45);
  const [generationProgress, setGenerationProgress] = useState<string | null>(null);

  // Library Modal target (single voice, speaker A/B, or specific word index)
  const [libraryTarget, setLibraryTarget] = useState<
    "single" | "A" | "B" | { wordIndex: number } | null
  >(null);

  // Generation & Playback state
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestAsset, setLatestAsset] = useState<AudioAsset | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);

  const scriptWords = useMemo(() => splitSpokenWordUnits(text), [text]);

  const visibleExpressions = useMemo(
    () =>
      expressionCategory === "all"
        ? EXPRESSION_CHIPS
        : EXPRESSION_CHIPS.filter((c) => c.category === expressionCategory),
    [expressionCategory]
  );

  const autoDiverseWordVoices = useMemo(
    () => getDiverseHebrewMaleVoices(Math.max(1, scriptWords.length), wordSeed),
    [scriptWords.length, wordSeed]
  );

  const getVoiceForWord = (idx: number): VoicePersona => {
    if (wordVoiceOverrides[idx]) return wordVoiceOverrides[idx];
    return autoDiverseWordVoices[idx % autoDiverseWordVoices.length] || selectedVoice;
  };

  const applyDifferentVoiceToEveryWord = () => {
    setWordVoiceOverrides({});
    setWordSeed((s) => s + 1);
  };

  const applySameVoiceToAllWords = () => {
    const next: Record<number, VoicePersona> = {};
    for (let i = 0; i < scriptWords.length; i++) {
      next[i] = selectedVoice;
    }
    setWordVoiceOverrides(next);
  };

  // Background Music Mix directly underneath per-word voice selector (supports Song Creator tracks + upload + quick AI track!)
  const [enableBgMusic, setEnableBgMusic] = useState<boolean>(false);
  const [selectedMusicId, setSelectedMusicId] = useState<string>("");
  const [bgVoiceVol, setBgVoiceVol] = useState<number>(1.05);
  const [bgMusicVol, setBgMusicVol] = useState<number>(0.34);
  const [bgAutoDuck, setBgAutoDuck] = useState<boolean>(true);
  const [bgCurveMode, setBgCurveMode] = useState<MusicCurveMode>("steady");
  const [bgIntroSec, setBgIntroSec] = useState<number>(0.6);
  const [bgOutroSec, setBgOutroSec] = useState<number>(1.4);
  const [bgFadeInSec, setBgFadeInSec] = useState<number>(0.6);
  const [bgFadeOutSec, setBgFadeOutSec] = useState<number>(1.4);
  const [bgEnableSwitch, setBgEnableSwitch] = useState<boolean>(false);
  const [bgSecondMusicId, setBgSecondMusicId] = useState<string>("");
  const [bgSwitchAtPct, setBgSwitchAtPct] = useState<number>(50);
  const [bgCrossfadeSec, setBgCrossfadeSec] = useState<number>(1.8);
  const [quickMusicPrompt, setQuickMusicPrompt] = useState<string>("");
  const [quickMusicDurationSec, setQuickMusicDurationSec] = useState<number>(26);
  const [isComposingQuickMusic, setIsComposingQuickMusic] = useState<boolean>(false);

  const musicTracks = useMemo(
    () => assets.filter((a) => a.type === "music" || a.type === "uploaded"),
    [assets]
  );

  useEffect(() => {
    if (!selectedMusicId && musicTracks.length > 0) {
      setSelectedMusicId(musicTracks[0].id);
    }
  }, [musicTracks, selectedMusicId]);

  const selectedMusicTrack =
    musicTracks.find((m) => m.id === selectedMusicId) || musicTracks[0] || null;

  const handleUploadBgMusicFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    try {
      const buffer = await decodeBlobToAudioBuffer(file);
      const peaks = extractWaveformPeaks(buffer, 120);
      const { wavBase64, durationSec } = encodeAudioBufferToWav(buffer);
      const uploaded: AudioAsset = {
        id: `vo-bgmus-${Date.now()}`,
        title: file.name.replace(/\.[^/.]+$/, ""),
        type: "uploaded",
        audioBase64: wavBase64,
        mimeType: "audio/wav",
        durationSec,
        peaks,
        createdAt: Date.now(),
        subtitle: "מוזיקת רקע לקריינות",
      };
      await onAssetCreated(uploaded);
      setSelectedMusicId(uploaded.id);
      setEnableBgMusic(true);
    } catch {
      setErrorMsg("לא ניתן היה לטעון את קובץ המוזיקה שנבחר.");
    }
  };

  const handleQuickCreateMusicTrack = async () => {
    setErrorMsg(null);
    setIsComposingQuickMusic(true);
    try {
      await getAudioContext().resume().catch(() => {});
      const promptToUse =
        quickMusicPrompt.trim() || "מנגינת רקע קצבית, נעימה ומעוררת השראה לקריינות";
      const res = await fetch("/api/music/compose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: promptToUse,
          genre: "רקע מודרני לקריינות",
          mood: "מרומם וזורם",
          bpm: 104,
          includeLyrics: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה ביצירת מוזיקת רקע");

      const rendered = await renderMusicScoreToWav(
        data.score,
        Math.max(5, Math.min(180, quickMusicDurationSec || 26))
      );
      const songAsset: AudioAsset = {
        id: `song-quick-${Date.now()}`,
        title: data.score?.title || "מוזיקת רקע מיוצר השירים",
        type: "music",
        audioBase64: rendered.wavBase64,
        mimeType: "audio/wav",
        durationSec: rendered.durationSec,
        peaks: rendered.peaks,
        createdAt: Date.now(),
        subtitle: `נוצר מיוצר השירים · ${data.score?.bpm || 104} BPM`,
      };
      await onAssetCreated(songAsset);
      setSelectedMusicId(songAsset.id);
      setEnableBgMusic(true);
      playAsset(songAsset);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "שגיאה ביצירת מוזיקת הרקע");
    } finally {
      setIsComposingQuickMusic(false);
    }
  };

  const activeClone = clones.find((c) => c.id === selectedCloneId) || null;
  const voiceAssets = assets.filter(
    (a) => a.type === "voiceover" || a.type === "cloned_voiceover" || a.type === "dialogue"
  );

  const stopPreview = () => {
    if (audioEl) {
      audioEl.pause();
      audioEl.currentTime = 0;
    }
    setPlayingId(null);
  };

  const playAsset = (asset: AudioAsset) => {
    if (playingId === asset.id) {
      stopPreview();
      return;
    }
    stopPreview();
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

  const applyExample = (ex: ScriptExample) => {
    setErrorMsg(null);
    setWordingTips([]);
    if (ex.mode === "dialogue" && ex.dialogueLines) {
      setMode("dialogue");
      setDialogueLines(
        ex.dialogueLines.map((l, i) => ({
          id: `ex-${Date.now()}-${i}`,
          speakerKey: l.speakerKey,
          text: l.text,
        }))
      );
    } else if (ex.text) {
      setMode("single");
      setText(ex.text);
      if (ex.suggestedStyle) {
        setCustomStyleOverride(ex.suggestedStyle);
      }
    }
  };

  const handleAuditionCurrentVoice = async () => {
    setErrorMsg(null);
    setIsAuditioning(true);
    stopPreview();
    try {
      const voiceName = activeClone ? activeClone.recommendedVoiceName : selectedVoice.baseVoice;
      const stylePrompt = activeClone ? activeClone.stylePrompt : selectedVoice.stylePrompt;
      const sampleLine = activeClone
        ? `שלום, אני ${activeClone.name}. כך נשמע הקול המשובט שלי באולפן קרינקי.`
        : `שלום וברכה, אני ${selectedVoice.displayName}. כך נשמעת הקריינות שלי בסגנון ${selectedVoice.archetypeLabel}.`;

      const res = await fetch("/api/tts/single", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: sampleLine,
          voiceName,
          stylePrompt,
          model: "gemini-3.8-flash-lite-tts",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בהשמעת דוגמת הקול");

      const audio = new Audio(`data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`);
      audio.onended = () => setPlayingId(null);
      audio.play().catch(() => setPlayingId(null));
      setAudioEl(audio);
      setPlayingId("audition");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "שגיאה בהשמעת הדוגמה");
    } finally {
      setIsAuditioning(false);
    }
  };

  const handlePreviewFeaturedVoice = async (persona: VoicePersona) => {
    const previewKey = `featured-${persona.id}`;
    if (playingId === previewKey) {
      stopPreview();
      return;
    }
    setErrorMsg(null);
    setAuditioningVoiceId(persona.id);
    stopPreview();
    try {
      const sampleLine = `שלום וברכה, אני ${persona.displayName}. כך נשמעת הקריינות שלי בסגנון ${persona.archetypeLabel}.`;
      const res = await fetch("/api/tts/single", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: sampleLine,
          voiceName: persona.baseVoice,
          stylePrompt: persona.stylePrompt,
          model: "gemini-3.8-flash-lite-tts",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בהשמעת דוגמת הקול");

      const audio = new Audio(`data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`);
      audio.onended = () => setPlayingId(null);
      audio.play().catch(() => setPlayingId(null));
      setAudioEl(audio);
      setPlayingId(previewKey);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "שגיאה בהשמעת דוגמת הקול");
    } finally {
      setAuditioningVoiceId(null);
    }
  };

  const handleAdaptWording = async (optimizeExisting = false) => {
    setErrorMsg(null);
    setWordingTips([]);

    if (mode === "dialogue") {
      if (!scriptTopic.trim()) {
        setErrorMsg("יש להזין נושא לכתיבת הדיאלוג.");
        return;
      }
      setIsAdaptingWords(true);
      try {
        const res = await fetch("/api/script/write", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: scriptTopic.trim(),
            mode: "dialogue",
            tone: selectedVoice.emotionLabel,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "שגיאה ביצירת הדיאלוג");
        if (Array.isArray(data.lines)) {
          setDialogueLines(
            data.lines.map((l: { speakerKey: "A" | "B"; text: string }, i: number) => ({
              id: `gen-${Date.now()}-${i}`,
              speakerKey: l.speakerKey === "B" ? "B" : "A",
              text: l.text,
            }))
          );
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "שגיאה בכתיבת התסריט");
      } finally {
        setIsAdaptingWords(false);
      }
      return;
    }

    const sourceInput = optimizeExisting ? text : scriptTopic;
    if (!sourceInput.trim() && !businessName.trim()) {
      setErrorMsg("יש להזין רעיון, שם עסק או טקסט להתאמת מילים לקריינות.");
      return;
    }

    setIsAdaptingWords(true);
    try {
      const res = await fetch("/api/script/adapt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawText: sourceInput.trim(),
          category: wordingCategory,
          style: selectedVoice.emotionLabel,
          addNikud,
          businessName: businessName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בהתאמת המילים לקריינות");

      if (data.adaptedText) {
        setText(data.adaptedText);
      }
      if (Array.isArray(data.tips)) {
        setWordingTips(data.tips);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "שגיאה בהתאמת המילים");
    } finally {
      setIsAdaptingWords(false);
    }
  };

  const handleGenerateVoiceover = async () => {
    if (remainingQuota <= 0) {
      setErrorMsg(`הגעת למכסה היומית של ${dailyLimit} קרייניות להיום. ניתן להגדיל את המכסה בהגדרות.`);
      return;
    }
    setErrorMsg(null);
    setGenerationProgress(null);
    setIsGenerating(true);

    try {
      await getAudioContext().resume().catch(() => {});

      if (mode === "single") {
        if (!text.trim()) {
          throw new Error("יש להזין טקסט להקראה.");
        }

        if (wordVoiceMode === "per_word") {
          const words = splitSpokenWordUnits(text);
          if (words.length === 0) {
            throw new Error("יש להזין לפחות מילה אחת.");
          }

          // Group consecutive words that share the exact same voice ID for smoother phrasing
          const groupedSegments: Array<{ text: string; voice: VoicePersona }> = [];
          for (let i = 0; i < words.length; i++) {
            const voice = getVoiceForWord(i);
            const prev = groupedSegments[groupedSegments.length - 1];
            if (prev && prev.voice.id === voice.id) {
              prev.text = `${prev.text} ${words[i]}`;
            } else {
              groupedSegments.push({ text: words[i], voice });
            }
          }

          if (groupedSegments.length > 30) {
            throw new Error(
              `במצב "קול אחר לכל מילה" ניתן להפיק עד 30 החלפות קול בהפקה אחת (כרגע יש ${groupedSegments.length}). קצר מעט את הטקסט או אחד קולות בחלק מהמילים.`
            );
          }

          // Synthesize segments in small parallel batches of 3 with live progress
          const results: Array<{ audioBase64: string; pitchSemitones: number }> = new Array(
            groupedSegments.length
          );
          let completed = 0;
          const batchSize = 3;

          for (let start = 0; start < groupedSegments.length; start += batchSize) {
            const slice = groupedSegments.slice(start, start + batchSize);
            setGenerationProgress(
              `מפיק קולות למילים (${Math.min(start + 1, groupedSegments.length)}–${Math.min(
                start + slice.length,
                groupedSegments.length
              )} מתוך ${groupedSegments.length})...`
            );

            await Promise.all(
              slice.map(async (seg, offset) => {
                const segIdx = start + offset;
                const res = await fetch("/api/tts/single", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    text: seg.text,
                    voiceName: seg.voice.baseVoice,
                    stylePrompt: customStyleOverride.trim()
                      ? `${seg.voice.stylePrompt}. ${customStyleOverride.trim()}`
                      : seg.voice.stylePrompt,
                    model: "gemini-3.8-flash-lite-tts",
                  }),
                });
                const data = await res.json();
                if (!res.ok) {
                  throw new Error(
                    data.error || `שגיאה בהפקת הקול עבור "${seg.text}"`
                  );
                }
                results[segIdx] = {
                  audioBase64: data.audioBase64,
                  pitchSemitones: seg.voice.pitchOffset ?? 0,
                };
                completed++;
                setGenerationProgress(
                  `הופקו ${completed} מתוך ${groupedSegments.length} קטעי קול...`
                );
              })
            );
          }

          setGenerationProgress("מחבר את כל המילים לקובץ אודיו אחד חלק...");
          const stitched = await stitchWordSegmentsToWav(results, wordGapMs / 1000);
          const uniqueVoiceCount = new Set(groupedSegments.map((s) => s.voice.id)).size;

          let finalBase64 = stitched.wavBase64;
          let finalDuration = stitched.durationSec;
          let finalPeaks = stitched.peaks;
          let titleSuffix = "";

          if (enableBgMusic && selectedMusicTrack) {
            const secondTrack =
              bgEnableSwitch && bgSecondMusicId
                ? musicTracks.find((m) => m.id === bgSecondMusicId)
                : undefined;
            setGenerationProgress(
              secondTrack
                ? "משלב שתי מנגינות רקע עם החלפה חלקה ודינמיקה..."
                : "משלב מוזיקת רקע עם עלייה, ירידה והנמכה בדיבור..."
            );
            const mixed = await mixVoiceAndMusicToWav({
              voiceBase64: stitched.wavBase64,
              musicBase64: selectedMusicTrack.audioBase64,
              voiceVolume: bgVoiceVol,
              musicVolume: bgMusicVol,
              autoDuck: bgAutoDuck,
              duckDepthDb: -11,
              introSec: bgIntroSec,
              outroSec: bgOutroSec,
              fadeInSec: bgFadeInSec,
              fadeOutSec: bgFadeOutSec,
              curveMode: bgCurveMode,
              secondMusicBase64: secondTrack?.audioBase64,
              switchAtRatio: bgSwitchAtPct / 100,
              crossfadeSec: bgCrossfadeSec,
            });
            finalBase64 = mixed.wavBase64;
            finalDuration = mixed.durationSec;
            finalPeaks = mixed.peaks;
            titleSuffix = secondTrack
              ? ` + ${selectedMusicTrack.title} ⇄ ${secondTrack.title}`
              : ` + ${selectedMusicTrack.title}`;
          }

          const asset: AudioAsset = {
            id: `vo-multiword-${Date.now()}`,
            title: `קריינות מרובת קולות (${uniqueVoiceCount} קולות · ${words.length} מילים)${titleSuffix}`,
            type: "voiceover",
            audioBase64: finalBase64,
            mimeType: "audio/wav",
            durationSec: finalDuration,
            peaks: finalPeaks,
            createdAt: Date.now(),
            subtitle: text.trim().slice(0, 70),
          };

          onConsumeQuota();
          await onAssetCreated(asset);
          setLatestAsset(asset);
          playAsset(asset);
        } else {
          const voiceName = activeClone
            ? activeClone.recommendedVoiceName
            : selectedVoice.baseVoice;
          const stylePrompt = customStyleOverride.trim()
            ? customStyleOverride.trim()
            : activeClone
              ? activeClone.stylePrompt
              : selectedVoice.stylePrompt;

          const res = await fetch("/api/tts/single", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: text.trim(),
              voiceName,
              stylePrompt,
              model: "gemini-3.8-flash-tts",
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "שגיאה ביצירת הקריינות");

          let finalBase64: string = data.audioBase64;
          let finalMime: string = data.mimeType || "audio/wav";
          const buffer = await decodeBase64ToAudioBuffer(data.audioBase64);
          let finalDuration = buffer.duration;
          let finalPeaks = extractWaveformPeaks(buffer, 100);
          let musicTag = "";

          if (enableBgMusic && selectedMusicTrack) {
            const secondTrack =
              bgEnableSwitch && bgSecondMusicId
                ? musicTracks.find((m) => m.id === bgSecondMusicId)
                : undefined;
            setGenerationProgress(
              secondTrack
                ? "משלב שתי מנגינות רקע עם החלפה חלקה ודינמיקה..."
                : "משלב מוזיקת רקע עם עלייה, ירידה והנמכה בדיבור..."
            );
            const mixed = await mixVoiceAndMusicToWav({
              voiceBase64: data.audioBase64,
              musicBase64: selectedMusicTrack.audioBase64,
              voiceVolume: bgVoiceVol,
              musicVolume: bgMusicVol,
              autoDuck: bgAutoDuck,
              duckDepthDb: -11,
              introSec: bgIntroSec,
              outroSec: bgOutroSec,
              fadeInSec: bgFadeInSec,
              fadeOutSec: bgFadeOutSec,
              curveMode: bgCurveMode,
              secondMusicBase64: secondTrack?.audioBase64,
              switchAtRatio: bgSwitchAtPct / 100,
              crossfadeSec: bgCrossfadeSec,
            });
            finalBase64 = mixed.wavBase64;
            finalMime = "audio/wav";
            finalDuration = mixed.durationSec;
            finalPeaks = mixed.peaks;
            musicTag = secondTrack
              ? ` + ${selectedMusicTrack.title} ⇄ ${secondTrack.title}`
              : ` + ${selectedMusicTrack.title}`;
          }

          const asset: AudioAsset = {
            id: `vo-${Date.now()}`,
            title:
              (activeClone
                ? `קריינות משובטת (${activeClone.name})`
                : `קריינות · ${selectedVoice.displayName}`) + musicTag,
            type: activeClone ? "cloned_voiceover" : "voiceover",
            audioBase64: finalBase64,
            mimeType: finalMime,
            durationSec: finalDuration,
            peaks: finalPeaks,
            createdAt: Date.now(),
            subtitle: text.trim().slice(0, 70),
            defaultPitchSemitones: activeClone
              ? activeClone.pitchSemitones
              : selectedVoice.pitchOffset,
            defaultEq: activeClone
              ? { low: activeClone.eqLowDb, mid: activeClone.eqMidDb, high: activeClone.eqHighDb }
              : undefined,
          };

          onConsumeQuota();
          await onAssetCreated(asset);
          setLatestAsset(asset);
          playAsset(asset);
        }
      } else {
        const cleanLines = dialogueLines.filter((l) => l.text.trim());
        if (cleanLines.length === 0) {
          throw new Error("יש להזין לפחות שורה אחת בדיאלוג.");
        }

        const res = await fetch("/api/tts/dialogue", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lines: cleanLines.map((l) => ({ speakerKey: l.speakerKey, text: l.text })),
            speakerA: {
              name: speakerAName || "דובר א",
              voiceName: speakerAVoice.baseVoice,
              stylePrompt: speakerAVoice.stylePrompt,
            },
            speakerB: {
              name: speakerBName || "דובר ב",
              voiceName: speakerBVoice.baseVoice,
              stylePrompt: speakerBVoice.stylePrompt,
            },
          }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "שגיאה בהפקת הדיאלוג");

        const buffer = await decodeBase64ToAudioBuffer(data.audioBase64);
        const peaks = extractWaveformPeaks(buffer, 100);
        const asset: AudioAsset = {
          id: `dlg-${Date.now()}`,
          title: `דיאלוג · ${speakerAName} ו${speakerBName}`,
          type: "dialogue",
          audioBase64: data.audioBase64,
          mimeType: data.mimeType || "audio/wav",
          durationSec: buffer.duration,
          peaks,
          createdAt: Date.now(),
          subtitle: `${cleanLines.length} שורות תסריט`,
        };

        onConsumeQuota();
        await onAssetCreated(asset);
        setLatestAsset(asset);
        playAsset(asset);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "אירעה שגיאה בהפקת השמע");
    } finally {
      setIsGenerating(false);
      setGenerationProgress(null);
    }
  };

  const insertExpressionIntoLine = (lineId: string, token: string) => {
    setDialogueLines((prev) =>
      prev.map((l) => (l.id === lineId ? { ...l, text: `${l.text.trim()} ${token}` } : l))
    );
  };

  return (
    <div className="space-y-6">
      {/* Studio Header & Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#272C37] pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            קרינקי — סטודיו קריינות חכמה בעברית
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            מעל {TOTAL_VOICE_PERSONAS.toLocaleString("he-IL")} פרסונות קול · דוגמאות מוכנות · התאמת מילים לקריינות והעלאה ישירה לימות המשיח
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-[#272C37] bg-[#161920] p-1">
          <button
            type="button"
            onClick={() => setMode("single")}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
              mode === "single"
                ? "bg-amber-500 text-slate-950 font-semibold"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <Mic2 className="h-4 w-4" />
            <span>קריין יחיד</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("dialogue")}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
              mode === "dialogue"
                ? "bg-amber-500 text-slate-950 font-semibold"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <Users className="h-4 w-4" />
            <span>דיאלוג דו-קולי</span>
          </button>
        </div>
      </div>

      {/* Ready Examples Strip */}
      <section className="space-y-2.5" aria-label="דוגמאות מוכנות לקריינות">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
          <BookOpen className="h-4 w-4 text-amber-400" />
          <span>דוגמאות מוכנות — לחץ כדי לטעון נוסח מקצועי מיידית:</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {VOICEOVER_EXAMPLES.map((ex) => (
            <button
              key={ex.id}
              type="button"
              onClick={() => applyExample(ex)}
              className="rounded-lg border border-[#272C37] bg-[#161920] p-3 text-right hover:border-amber-500/70 hover:bg-[#1A1E27] transition-colors cursor-pointer"
            >
              <div className="text-xs font-bold text-white truncate">{ex.title}</div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">{ex.category}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Right Column (7 cols): Wording Adapter + Script & Generation */}
        <div className="lg:col-span-7 space-y-5">
          {/* Smart Hebrew Wording Generator for Voiceover & Yemot HaMashiach */}
          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-amber-400">
                מחולל מילים מתאימות לקריינות ולנתב שיחות (AI)
              </label>
              {mode === "single" && (
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addNikud}
                    onChange={(e) => setAddNikud(e.target.checked)}
                    className="h-3.5 w-3.5 accent-amber-500"
                  />
                  <span>הוסף ניקוד עזר להגייה מושלמת</span>
                </label>
              )}
            </div>

            {mode === "single" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={wordingCategory}
                  onChange={(e) => setWordingCategory(e.target.value)}
                  aria-label="סוג הקריינות"
                  className="rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
                >
                  {YEMOT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="שם העסק / הקו (אופציונלי, לדוגמה: קו המידע)"
                  className="rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={scriptTopic}
                onChange={(e) => setScriptTopic(e.target.value)}
                placeholder={
                  mode === "single"
                    ? "תאר בקצרה מה תרצה לומר (לדוגמה: שלוחה 1 הזמנות, שלוחה 2 שירות לקוחות, סגור בשישי)..."
                    : "נושא לשיחה בין שני הדוברים..."
                }
                className="flex-1 rounded-lg border border-[#272C37] bg-[#0F1115] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleAdaptWording(false)}
                disabled={isAdaptingWords}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>{isAdaptingWords ? "מנסח מילים..." : "צור מילים לקריינות"}</span>
              </button>
            </div>

            {wordingTips.length > 0 && (
              <div className="rounded-lg border border-sky-400/25 bg-[#0F1115] px-3 py-2 text-[11px] text-sky-300 space-y-0.5">
                {wordingTips.map((tip, i) => (
                  <div key={i}>• {tip}</div>
                ))}
              </div>
            )}
          </div>

          {mode === "single" ? (
            <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-sm font-semibold text-white">טקסט להקראה</label>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={isAdaptingWords || !text.trim()}
                    onClick={() => handleAdaptWording(true)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300 disabled:opacity-40 cursor-pointer"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    <span>שפר והתאם טקסט זה</span>
                  </button>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {scriptWords.length} מילים
                  </span>
                </div>
              </div>

              <textarea
                rows={wordVoiceMode === "per_word" ? 4 : 6}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="הקלד או הדבק כאן כל טקסט בעברית או בכל שפה אחרת..."
                className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] p-4 text-sm leading-relaxed text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none resize-y"
              />

              {/* 30 Vocal Expressions Panel (Always Visible) */}
              <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-amber-400">
                    הוסף הבעה לטקסט ({EXPRESSION_CHIPS.length} הבעות קוליות):
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {EXPRESSION_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setExpressionCategory(cat.id)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          expressionCategory === cat.id
                            ? "bg-amber-500 text-slate-950 font-semibold"
                            : "bg-[#161920] text-slate-400 hover:text-white"
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-[140px] overflow-y-auto pt-0.5">
                  {visibleExpressions.map((chip) => (
                    <button
                      key={chip.token}
                      type="button"
                      onClick={() => setText((prev) => `${prev.trim()} ${chip.token}`)}
                      className="rounded-md border border-[#272C37] bg-[#161920] px-2.5 py-1 text-xs text-slate-200 hover:border-amber-500/60 hover:text-amber-300 transition-colors cursor-pointer"
                    >
                      + {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Voice Selection Per Word — Placed Directly Underneath Expressions */}
              <div className="rounded-lg border border-sky-400/35 bg-[#0F1115] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white">
                      בחירת קול לכל מילה או אותו קול
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {wordVoiceMode === "per_word"
                        ? "לחץ על כל מילה למטה כדי לבחור ולהשמיע לה קול אישי מתוך 10,000 הקולות"
                        : "כרגע כל הטקסט מוקרא באותו קול — החלף ל\"קול אחר לכל מילה\" כדי לבחור קול לכל מילה"}
                    </div>
                  </div>

                  {/* Same Voice vs Different Voice Per Word Toggle */}
                  <div className="flex items-center gap-1 rounded-lg border border-[#272C37] bg-[#161920] p-0.5">
                    <button
                      type="button"
                      onClick={() => setWordVoiceMode("same")}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        wordVoiceMode === "same"
                          ? "bg-amber-500 text-slate-950"
                          : "text-slate-300 hover:text-white"
                      }`}
                    >
                      אותו קול
                    </button>
                    <button
                      type="button"
                      onClick={() => setWordVoiceMode("per_word")}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        wordVoiceMode === "per_word"
                          ? "bg-sky-400 text-slate-950"
                          : "text-slate-300 hover:text-white"
                      }`}
                    >
                      קול אחר לכל מילה
                    </button>
                  </div>
                </div>

                {wordVoiceMode === "per_word" && (
                  <div className="space-y-3 pt-2 border-t border-[#272C37]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={applyDifferentVoiceToEveryWord}
                          className="inline-flex items-center gap-1.5 rounded-md border border-sky-400/50 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/25 cursor-pointer"
                        >
                          <Shuffle className="h-3.5 w-3.5" />
                          <span>קול שונה לכל מילה</span>
                        </button>
                        <button
                          type="button"
                          onClick={applySameVoiceToAllWords}
                          className="rounded-md border border-[#272C37] bg-[#161920] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
                        >
                          אחד הכל לקול הפעיל ({selectedVoice.displayName})
                        </button>
                      </div>

                      {/* Word Gap Slider */}
                      <div className="flex items-center gap-2.5 text-[11px] text-slate-400">
                        <span className="whitespace-nowrap">רווח בין מילים:</span>
                        <input
                          type="range"
                          min={0}
                          max={220}
                          step={5}
                          value={wordGapMs}
                          onChange={(e) => setWordGapMs(Number(e.target.value))}
                          className="studio-slider studio-slider-cyan w-28"
                        />
                        <span className="font-mono text-sky-300 tabular-nums">{wordGapMs}ms</span>
                      </div>
                    </div>

                    {scriptWords.length === 0 ? (
                      <div className="py-4 text-center text-xs text-slate-500">
                        הקלד מילים למעלה כדי לבחור קול לכל מילה.
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2 max-h-[220px] overflow-y-auto pt-1">
                        {scriptWords.map((word, idx) => {
                          const assigned = getVoiceForWord(idx);
                          const colorStyles =
                            assigned.baseVoice === "Charon"
                              ? "border-amber-500/50 bg-amber-500/10 hover:border-amber-400"
                              : assigned.baseVoice === "Fenrir"
                                ? "border-sky-400/50 bg-sky-500/10 hover:border-sky-300"
                                : "border-emerald-400/50 bg-emerald-500/10 hover:border-emerald-300";
                          return (
                            <button
                              key={`${idx}-${word}`}
                              type="button"
                              onClick={() => setLibraryTarget({ wordIndex: idx })}
                              title={`לחץ להחלפת הקול של המילה "${word}"`}
                              className={`rounded-lg border px-2.5 py-1.5 text-right transition-colors cursor-pointer ${colorStyles}`}
                            >
                              <div className="text-xs font-bold text-white leading-tight">
                                {word}
                              </div>
                              <div className="text-[10px] text-slate-300 mt-0.5 flex items-center gap-1">
                                <span>{assigned.displayName}</span>
                                <span className="font-mono text-slate-400">
                                  #{assigned.voiceNumber}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Background Music Mix Section — Placed Directly Underneath Per-Word Voice Selector */}
              <div className="rounded-lg border border-emerald-500/35 bg-[#0F1115] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Music className="h-4 w-4 text-emerald-400" />
                    <div>
                      <div className="text-xs font-bold text-white">
                        הוספת מוזיקת רקע לקריינות (כולל שירים מיוצר השירים)
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {enableBgMusic && selectedMusicTrack
                          ? `ישולב אוטומטית: ${selectedMusicTrack.title}`
                          : "בחר שיר שיצרת ביוצר השירים, צור מנגינת רקע כאן או העלה קובץ מוזיקה"}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setEnableBgMusic((v) => !v)}
                    className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      enableBgMusic
                        ? "bg-emerald-500 text-slate-950"
                        : "border border-[#272C37] bg-[#161920] text-slate-300 hover:text-white"
                    }`}
                  >
                    {enableBgMusic ? "מוזיקת רקע פעילה" : "הוסף מוזיקת רקע"}
                  </button>
                </div>

                {enableBgMusic && (
                  <div className="space-y-3 pt-2 border-t border-[#272C37]">
                    {/* Pre-made Music Loops Library for quick one-click selection */}
                    <MusicLoopLibraryPanel
                      selectedMusicId={selectedMusicTrack?.id || ""}
                      onSelectLoopAsset={async (loopAsset) => {
                        stopPreview();
                        await onAssetCreated(loopAsset);
                        setSelectedMusicId(loopAsset.id);
                        setEnableBgMusic(true);
                      }}
                    />

                    {/* Choose from Song Creator / Library OR Upload OR Open Song Creator */}
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedMusicTrack?.id || ""}
                        onChange={(e) => setSelectedMusicId(e.target.value)}
                        aria-label="בחר מוזיקת רקע מיוצר השירים או מהספרייה"
                        className="flex-1 min-w-[200px] rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
                      >
                        {musicTracks.length === 0 ? (
                          <option value="">
                            בחר לופ מוכן למעלה, צור למטה, העלה מהמחשב או פתח את יוצר השירים
                          </option>
                        ) : (
                          musicTracks.map((track) => (
                            <option key={track.id} value={track.id}>
                              {track.id.startsWith("preset-loop-")
                                ? "🔁 [לופ מוכן] "
                                : track.type === "music"
                                  ? "🎵 [יוצר שירים] "
                                  : "📁 [קובץ] "}
                              {track.title} ({formatTimecode(track.durationSec)})
                            </option>
                          ))
                        )}
                      </select>

                      {selectedMusicTrack && (
                        <button
                          type="button"
                          onClick={() => playAsset(selectedMusicTrack)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#272C37] bg-[#161920] px-2.5 py-2 text-xs font-medium text-amber-400 hover:bg-[#1E232D] cursor-pointer"
                        >
                          {playingId === selectedMusicTrack.id ? (
                            <Square className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                          <span>{playingId === selectedMusicTrack.id ? "עצור" : "שמע"}</span>
                        </button>
                      )}

                      <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 text-xs font-medium text-sky-300 hover:bg-[#1E232D] cursor-pointer whitespace-nowrap">
                        <Upload className="h-3.5 w-3.5" />
                        <span>העלה שיר</span>
                        <input
                          type="file"
                          accept="audio/*"
                          className="hidden"
                          onChange={(e) => handleUploadBgMusicFile(e.target.files?.[0])}
                        />
                      </label>

                      <button
                        type="button"
                        onClick={onGoToMusic}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 cursor-pointer whitespace-nowrap"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>פתח את יוצר השירים</span>
                      </button>
                    </div>

                    {/* Quick Instant Song Creator Bar right inside Voiceover */}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={quickMusicPrompt}
                        onChange={(e) => setQuickMusicPrompt(e.target.value)}
                        placeholder="או תאר סגנון ליצירת מנגינת רקע חדשה מיוצר השירים (לדוגמה: פסנתר מרגש / ביט אנרגטי לפרסומת)..."
                        className="flex-1 rounded-lg border border-[#272C37] bg-[#161920] px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                      />
                      <label className="inline-flex items-center gap-1 rounded-lg border border-[#272C37] bg-[#161920] px-2.5 py-1.5 text-[11px] text-slate-300 whitespace-nowrap">
                        <span>אורך:</span>
                        <input
                          type="number"
                          min={5}
                          max={180}
                          value={quickMusicDurationSec}
                          aria-label="אורך מוזיקת רקע בשניות"
                          onChange={(e) =>
                            setQuickMusicDurationSec(
                              Math.max(5, Math.min(180, Number(e.target.value) || 5))
                            )
                          }
                          className="w-12 rounded border border-[#272C37] bg-[#0F1115] px-1 py-0.5 text-center font-mono text-xs text-white focus:border-emerald-400 focus:outline-none tabular-nums"
                        />
                        <span>שנ׳</span>
                      </label>
                      <button
                        type="button"
                        disabled={isComposingQuickMusic}
                        onClick={handleQuickCreateMusicTrack}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        {isComposingQuickMusic ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Music className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {isComposingQuickMusic ? "יוצר מנגינה..." : "צור מוזיקת רקע כאן"}
                        </span>
                      </button>
                    </div>

                    {/* Voice vs Music Volume & Auto-Ducking */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-md border border-[#272C37] bg-[#161920] px-3 py-2 space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-amber-400 font-semibold">עוצמת הקריינות</span>
                          <span className="font-mono text-slate-300 tabular-nums">
                            {Math.round(bgVoiceVol * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.4}
                          max={1.5}
                          step={0.05}
                          value={bgVoiceVol}
                          onChange={(e) => setBgVoiceVol(Number(e.target.value))}
                          className="studio-slider w-full"
                        />
                      </div>

                      <div className="rounded-md border border-[#272C37] bg-[#161920] px-3 py-2 space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-emerald-400 font-semibold">עוצמת המוזיקה</span>
                          <span className="font-mono text-slate-300 tabular-nums">
                            {Math.round(bgMusicVol * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.05}
                          max={1.0}
                          step={0.05}
                          value={bgMusicVol}
                          onChange={(e) => setBgMusicVol(Number(e.target.value))}
                          className="studio-slider studio-slider-cyan w-full"
                        />
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bgAutoDuck}
                        onChange={(e) => setBgAutoDuck(e.target.checked)}
                        className="h-3.5 w-3.5 accent-emerald-500"
                      />
                      <span>הנמכה אוטומטית של המוזיקה בזמן הדיבור (Auto-Ducking)</span>
                    </label>

                    {/* Dynamic Music Transitions: Rise, Fall, Fade In/Out & Mid-Voiceover Track Switch */}
                    <div className="rounded-lg border border-sky-400/25 bg-[#161920] p-3 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">
                          דינמיקה, עלייה/ירידה והחלפת מנגינת רקע
                        </span>
                        <span className="text-[10.5px] text-sky-300">
                          פתיח {bgIntroSec.toFixed(1)}ש׳ · סיום {bgOutroSec.toFixed(1)}ש׳
                        </span>
                      </div>

                      {/* Volume Curve Modes */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {(
                          [
                            { id: "steady", label: "עוצמה קבועה" },
                            { id: "swell_end", label: "עולה בסיום" },
                            { id: "swell_wave", label: "גלים (עולה ויורד)" },
                            { id: "up_down_up", label: "גבוה ← נמוך ← גבוה" },
                          ] as Array<{ id: MusicCurveMode; label: string }>
                        ).map((modeBtn) => (
                          <button
                            key={modeBtn.id}
                            type="button"
                            onClick={() => setBgCurveMode(modeBtn.id)}
                            className={`rounded-md border px-2 py-1.5 text-[10.5px] font-semibold transition-colors cursor-pointer ${
                              bgCurveMode === modeBtn.id
                                ? "border-sky-400 bg-sky-500/20 text-sky-200 font-bold"
                                : "border-[#272C37] bg-[#0F1115] text-slate-300 hover:text-white"
                            }`}
                          >
                            {modeBtn.label}
                          </button>
                        ))}
                      </div>

                      {/* Fade In / Fade Out / Intro / Outro */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10.5px]">
                            <span className="text-slate-300">עלייה (Fade In)</span>
                            <span className="font-mono text-emerald-300 tabular-nums">{bgFadeInSec.toFixed(1)}s</span>
                          </div>
                          <input
                            type="range"
                            min={0.1}
                            max={4}
                            step={0.1}
                            value={bgFadeInSec}
                            onChange={(e) => setBgFadeInSec(Number(e.target.value))}
                            className="studio-slider studio-slider-cyan w-full"
                          />
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-[10.5px]">
                            <span className="text-slate-300">ירידה (Fade Out)</span>
                            <span className="font-mono text-emerald-300 tabular-nums">{bgFadeOutSec.toFixed(1)}s</span>
                          </div>
                          <input
                            type="range"
                            min={0.2}
                            max={5}
                            step={0.1}
                            value={bgFadeOutSec}
                            onChange={(e) => setBgFadeOutSec(Number(e.target.value))}
                            className="studio-slider studio-slider-cyan w-full"
                          />
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-[10.5px]">
                            <span className="text-slate-300">פתיח מוזיקה</span>
                            <span className="font-mono text-amber-300 tabular-nums">{bgIntroSec.toFixed(1)}s</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={3.5}
                            step={0.1}
                            value={bgIntroSec}
                            onChange={(e) => setBgIntroSec(Number(e.target.value))}
                            className="studio-slider w-full"
                          />
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-[10.5px]">
                            <span className="text-slate-300">סיומת מוזיקה</span>
                            <span className="font-mono text-amber-300 tabular-nums">{bgOutroSec.toFixed(1)}s</span>
                          </div>
                          <input
                            type="range"
                            min={0.4}
                            max={5}
                            step={0.1}
                            value={bgOutroSec}
                            onChange={(e) => setBgOutroSec(Number(e.target.value))}
                            className="studio-slider w-full"
                          />
                        </div>
                      </div>

                      {/* Switch Track Mid-Voiceover */}
                      <div className="border-t border-[#272C37] pt-2.5 space-y-2">
                        <label className="inline-flex items-center gap-2 text-xs text-white font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={bgEnableSwitch}
                            onChange={(e) => setBgEnableSwitch(e.target.checked)}
                            className="h-3.5 w-3.5 accent-sky-400"
                          />
                          <span>החלף למנגינת רקע שנייה באמצע הקריינות (Crossfade חלק)</span>
                        </label>

                        {bgEnableSwitch && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                            <select
                              value={bgSecondMusicId}
                              onChange={(e) => setBgSecondMusicId(e.target.value)}
                              aria-label="בחר מנגינת רקע שנייה להחלפה"
                              className="rounded-lg border border-[#272C37] bg-[#0F1115] px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                            >
                              <option value="">בחר מנגינה שנייה מהספרייה...</option>
                              {musicTracks.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.title} ({formatTimecode(t.durationSec)})
                                </option>
                              ))}
                            </select>

                            <div className="space-y-1">
                              <div className="flex justify-between text-[10.5px]">
                                <span className="text-slate-300">נקודת החלפה</span>
                                <span className="font-mono text-sky-300 tabular-nums">{bgSwitchAtPct}%</span>
                              </div>
                              <input
                                type="range"
                                min={20}
                                max={80}
                                step={5}
                                value={bgSwitchAtPct}
                                onChange={(e) => setBgSwitchAtPct(Number(e.target.value))}
                                className="studio-slider studio-slider-cyan w-full"
                              />
                            </div>

                            <div className="space-y-1">
                              <div className="flex justify-between text-[10.5px]">
                                <span className="text-slate-300">משך מעבר (Crossfade)</span>
                                <span className="font-mono text-sky-300 tabular-nums">{bgCrossfadeSec.toFixed(1)}s</span>
                              </div>
                              <input
                                type="range"
                                min={0.5}
                                max={4.0}
                                step={0.1}
                                value={bgCrossfadeSec}
                                onChange={(e) => setBgCrossfadeSec(Number(e.target.value))}
                                className="studio-slider studio-slider-cyan w-full"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Optional Custom Voice Design Style */}
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  הנחיית סגנון חופשית (אופציונלי — דורס את סגנון ברירת המחדל של הקול)
                </label>
                <input
                  type="text"
                  value={customStyleOverride}
                  onChange={(e) => setCustomStyleOverride(e.target.value)}
                  placeholder="לדוגמה: טון חם ומכובד לנתב שיחות, או קריין פרסומות נלהב..."
                  className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] px-3.5 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">תסריט דיאלוג דו-קולי</h2>
                <button
                  type="button"
                  onClick={() =>
                    setDialogueLines((prev) => [
                      ...prev,
                      {
                        id: `line-${Date.now()}`,
                        speakerKey: prev[prev.length - 1]?.speakerKey === "A" ? "B" : "A",
                        text: "",
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#1E232D] px-3 py-1.5 text-xs font-medium text-amber-400 hover:bg-[#262C38] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>הוסף שורה</span>
                </button>
              </div>

              <div className="space-y-3 max-h-[380px] overflow-y-auto pl-1">
                {dialogueLines.map((line) => (
                  <div
                    key={line.id}
                    className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setDialogueLines((prev) =>
                              prev.map((item) =>
                                item.id === line.id ? { ...item, speakerKey: "A" } : item
                              )
                            )
                          }
                          className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                            line.speakerKey === "A"
                              ? "bg-amber-500 text-slate-950 font-semibold"
                              : "bg-[#1A1E27] text-slate-400 hover:text-white"
                          }`}
                        >
                          {speakerAName || "דובר א"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDialogueLines((prev) =>
                              prev.map((item) =>
                                item.id === line.id ? { ...item, speakerKey: "B" } : item
                              )
                            )
                          }
                          className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                            line.speakerKey === "B"
                              ? "bg-sky-400 text-slate-950 font-semibold"
                              : "bg-[#1A1E27] text-slate-400 hover:text-white"
                          }`}
                        >
                          {speakerBName || "דובר ב"}
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        {EXPRESSION_CHIPS.slice(0, 3).map((chip) => (
                          <button
                            key={chip.token}
                            type="button"
                            onClick={() => insertExpressionIntoLine(line.id, chip.token)}
                            className="rounded bg-[#1A1E27] px-2 py-1 text-[11px] text-slate-400 hover:text-amber-300 cursor-pointer"
                          >
                            +{chip.label}
                          </button>
                        ))}
                        {dialogueLines.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setDialogueLines((prev) => prev.filter((item) => item.id !== line.id))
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
                        setDialogueLines((prev) =>
                          prev.map((item) =>
                            item.id === line.id ? { ...item, text: e.target.value } : item
                          )
                        )
                      }
                      placeholder="הקלד את דברי הדובר..."
                      className="w-full rounded-md border border-[#272C37] bg-[#161920] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
              {errorMsg}
            </div>
          )}

          {/* Generate Action Button + Quota & Pre-Creation Backup */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleGenerateVoiceover}
                disabled={isGenerating || remainingQuota <= 0}
                className="inline-flex items-center justify-center gap-2.5 rounded-lg studio-accent-btn px-6 py-3 text-sm font-bold transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {isGenerating
                    ? generationProgress || "מפיק קריינות באיכות אולפן..."
                    : remainingQuota <= 0
                      ? "המכסה היומית נוצלה"
                      : mode === "single"
                        ? wordVoiceMode === "per_word"
                          ? "צור קריינות (קול לכל מילה)"
                          : "צור קריינות עכשיו"
                        : "הפק דיאלוג דו-קולי"}
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenBackup}
                title="שמור גיבוי מקומי לפני יצירה"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-3 text-xs font-semibold text-slate-200 hover:border-amber-400/60 cursor-pointer whitespace-nowrap"
              >
                <HardDrive className="h-3.5 w-3.5 studio-accent-text" />
                <span>גיבוי</span>
              </button>

              <span
                className={`text-xs font-mono font-bold tabular-nums ${
                  remainingQuota > 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                נותרו {remainingQuota}/{dailyLimit} להיום
              </span>
            </div>

            {latestAsset && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => playAsset(latestAsset)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#1D212B] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#272C37] cursor-pointer"
                >
                  {playingId === latestAsset.id ? (
                    <Square className="h-3.5 w-3.5 text-amber-400" />
                  ) : (
                    <Play className="h-3.5 w-3.5 text-amber-400" />
                  )}
                  <span>{playingId === latestAsset.id ? "עצור" : "נגן"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadAsset(latestAsset)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#1D212B] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#272C37] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>הורד</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSendToEditor(latestAsset, "voice")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500/20 border border-sky-400/40 px-3.5 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/30 cursor-pointer"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>לעורך</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSendToYemot(latestAsset)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                >
                  <PhoneOutgoing className="h-3.5 w-3.5" />
                  <span>העלה לימות המשיח</span>
                </button>
              </div>
            )}
          </div>

          {latestAsset && (
            <OutputAcousticFxPanel
              sourceAsset={latestAsset}
              targetKind="voiceover"
              onSaveProcessedAsset={async (fxAsset) => {
                await onAssetCreated(fxAsset);
              }}
            />
          )}
        </div>

        {/* Left Column (5 cols): Voice Selector + Cloned Voices + History */}
        <div className="lg:col-span-5 space-y-5">
          {mode === "single" ? (
            <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">בחירת קול ופרסונה</h2>
                <button
                  type="button"
                  onClick={() => setLibraryTarget("single")}
                  className="text-xs font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
                >
                  פתח מאגר ({TOTAL_VOICE_PERSONAS.toLocaleString("he-IL")} קולות)
                </button>
              </div>

              {/* Active Voice Summary + Audition Button */}
              <div className="rounded-lg border border-amber-500/40 bg-[#0F1115] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">
                    {activeClone ? `${activeClone.name} (קול משובט)` : selectedVoice.displayName}
                  </span>
                  {!activeClone && (
                    <span className="font-mono text-xs text-amber-400 tabular-nums">
                      #{selectedVoice.voiceNumber}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {activeClone
                    ? activeClone.hebrewSummary
                    : `${selectedVoice.languageLabel} · ${selectedVoice.archetypeLabel} · ${selectedVoice.emotionLabel} · ${selectedVoice.ageLabel}`}
                </p>
                <button
                  type="button"
                  disabled={isAuditioning}
                  onClick={handleAuditionCurrentVoice}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#272C37] bg-[#1A1E27] px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-[#242935] disabled:opacity-50 cursor-pointer"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>{isAuditioning ? "טוען דוגמת קול..." : "האזן לדוגמת קול קצרה"}</span>
                </button>
              </div>

              {/* Cloned Voices Quick Pick */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">קולות משובטים אישיים</span>
                  <button
                    type="button"
                    onClick={onGoToClone}
                    className="text-[11px] text-sky-400 hover:underline cursor-pointer"
                  >
                    + שבט קול מקובץ 30 שניות
                  </button>
                </div>
                {clones.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    עדיין לא שיבטת קול אישי. תוכל להעלות קובץ או לבחור דוגמה בלשונית שיבוט קול.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2">
                    {clones.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCloneId(c.id === selectedCloneId ? "" : c.id)}
                        className={`flex items-center justify-between rounded-lg border px-3 py-2 text-right text-xs transition-colors cursor-pointer ${
                          selectedCloneId === c.id
                            ? "border-sky-400 bg-sky-500/15 text-white"
                            : "border-[#272C37] bg-[#1A1E27] text-slate-300 hover:border-slate-500"
                        }`}
                      >
                        <span className="font-semibold">{c.name}</span>
                        <span className="text-slate-400">
                          {c.detectedGender} · {c.detectedLanguage}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Featured Hebrew Presets */}
              <div className="space-y-2 pt-2 border-t border-[#272C37]">
                <span className="block text-xs font-medium text-slate-300">
                  קולות מומלצים בעברית
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {FEATURED_VOICES.map((v) => {
                    const isPicked = !activeClone && selectedVoice.id === v.id;
                    const isPreviewPlaying = playingId === `featured-${v.id}`;
                    const isPreviewLoading = auditioningVoiceId === v.id;
                    return (
                      <div
                        key={v.id}
                        className={`flex items-center justify-between gap-1.5 rounded-lg border p-2.5 transition-colors ${
                          isPicked
                            ? "border-amber-500 bg-amber-500/15"
                            : "border-[#272C37] bg-[#1A1E27] hover:border-slate-500"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCloneId("");
                            onSelectVoice(v);
                          }}
                          className="min-w-0 flex-1 text-right cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-white truncate">
                            {v.displayName}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {v.archetypeLabel}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePreviewFeaturedVoice(v)}
                          aria-label={`השמע את הקול של ${v.displayName}`}
                          title="השמע דוגמת קול"
                          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                            isPreviewPlaying
                              ? "border-sky-400 bg-sky-500/20 text-sky-300"
                              : "border-[#272C37] bg-[#0F1115] text-sky-300 hover:border-sky-400/60"
                          }`}
                        >
                          {isPreviewLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                          ) : isPreviewPlaying ? (
                            <Square className="h-3 w-3" />
                          ) : (
                            <Volume2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
              <h2 className="text-sm font-semibold text-white">בחירת שני דוברים לדיאלוג</h2>

              {/* Speaker A */}
              <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-amber-400">דובר א&apos;</span>
                  <button
                    type="button"
                    onClick={() => setLibraryTarget("A")}
                    className="text-xs text-slate-300 hover:text-amber-400 cursor-pointer"
                  >
                    החלף קול מהמאגר
                  </button>
                </div>
                <input
                  type="text"
                  value={speakerAName}
                  onChange={(e) => setSpeakerAName(e.target.value)}
                  placeholder="שם דובר א"
                  className="w-full rounded-md border border-[#272C37] bg-[#161920] px-3 py-1.5 text-xs text-white"
                />
                <div className="text-[11px] text-slate-400">
                  {speakerAVoice.displayName} · {speakerAVoice.archetypeLabel} · {speakerAVoice.emotionLabel}
                </div>
              </div>

              {/* Speaker B */}
              <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-sky-400">דובר ב&apos;</span>
                  <button
                    type="button"
                    onClick={() => setLibraryTarget("B")}
                    className="text-xs text-slate-300 hover:text-sky-400 cursor-pointer"
                  >
                    החלף קול מהמאגר
                  </button>
                </div>
                <input
                  type="text"
                  value={speakerBName}
                  onChange={(e) => setSpeakerBName(e.target.value)}
                  placeholder="שם דובר ב"
                  className="w-full rounded-md border border-[#272C37] bg-[#161920] px-3 py-1.5 text-xs text-white"
                />
                <div className="text-[11px] text-slate-400">
                  {speakerBVoice.displayName} · {speakerBVoice.archetypeLabel} · {speakerBVoice.emotionLabel}
                </div>
              </div>
            </div>
          )}

          {/* Recent Voiceovers Library */}
          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">הקלטות קריינות שנוצרו</h2>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {voiceAssets.length} קבצים
              </span>
            </div>

            {voiceAssets.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                <AudioLines className="mx-auto h-6 w-6 mb-2 text-slate-600" />
                עדיין לא נוצרו קריינות. בחר דוגמה מוכנה למעלה או כתוב טקסט ולחץ על &quot;צור קריינות עכשיו&quot;.
              </div>
            ) : (
              <div className="space-y-2 max-h-[280px] overflow-y-auto pl-1">
                {voiceAssets.slice(0, 12).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-white truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5 tabular-nums">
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
                      <button
                        type="button"
                        onClick={() => onSendToEditor(item, "voice")}
                        title="שלח לעורך האודיו"
                        className="rounded-md bg-sky-500/15 px-2 py-1 text-[11px] font-medium text-sky-300 hover:bg-sky-500/25 cursor-pointer"
                      >
                        לעורך
                      </button>
                      <button
                        type="button"
                        onClick={() => onSendToYemot(item)}
                        title="העלה לימות המשיח"
                        className="rounded-md bg-emerald-500/15 px-2 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                      >
                        ימות
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Voice Library Modal */}
      <VoiceLibraryModal
        isOpen={libraryTarget !== null}
        onClose={() => setLibraryTarget(null)}
        selectedVoiceId={
          libraryTarget === "A"
            ? speakerAVoice.id
            : libraryTarget === "B"
              ? speakerBVoice.id
              : libraryTarget && typeof libraryTarget === "object"
                ? getVoiceForWord(libraryTarget.wordIndex).id
                : selectedVoice.id
        }
        onSelectVoice={(persona) => {
          if (libraryTarget === "A") {
            setSpeakerAVoice(persona);
          } else if (libraryTarget === "B") {
            setSpeakerBVoice(persona);
          } else if (libraryTarget && typeof libraryTarget === "object") {
            const idx = libraryTarget.wordIndex;
            setWordVoiceOverrides((prev) => ({ ...prev, [idx]: persona }));
          } else {
            setSelectedCloneId("");
            onSelectVoice(persona);
          }
        }}
        favoriteIds={favoriteVoiceIds}
        onToggleFavorite={onToggleFavoriteVoice}
      />
    </div>
  );
}
