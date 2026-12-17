import {
  AudioLines,
  BookOpen,
  Download,
  Layers,
  Mic2,
  PhoneOutgoing,
  Play,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Users,
  Volume2,
  Wand2,
} from "lucide-react";
import { useState } from "react";
import { ScriptExample, VOICEOVER_EXAMPLES, YEMOT_CATEGORIES } from "../data/examples";
import { getFeaturedHebrewVoices, TOTAL_VOICE_PERSONAS } from "../data/voiceMatrix";
import { AudioAsset, ClonedVoiceProfile, VoicePersona } from "../types/studio";
import {
  decodeBase64ToAudioBuffer,
  extractWaveformPeaks,
  formatTimecode,
  getAudioContext,
} from "../utils/audioEngine";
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
}

interface DialogueLine {
  id: string;
  speakerKey: "A" | "B";
  text: string;
}

const FEATURED_VOICES = getFeaturedHebrewVoices();

const EXPRESSION_CHIPS = [
  { label: "צחוק טבעי", token: "<laugh>" },
  { label: "נשימה", token: "<breath>" },
  { label: "הפתעה", token: "<gasp>" },
  { label: "אישור (כן)", token: "|yeah|" },
  { label: "הנהון (אממ)", token: "|mhm|" },
];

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

  // Library Modal target
  const [libraryTarget, setLibraryTarget] = useState<"single" | "A" | "B" | null>(null);

  // Generation & Playback state
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestAsset, setLatestAsset] = useState<AudioAsset | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);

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
    setErrorMsg(null);
    setIsGenerating(true);

    try {
      await getAudioContext().resume().catch(() => {});

      if (mode === "single") {
        if (!text.trim()) {
          throw new Error("יש להזין טקסט להקראה.");
        }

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

        const buffer = await decodeBase64ToAudioBuffer(data.audioBase64);
        const peaks = extractWaveformPeaks(buffer, 100);
        const asset: AudioAsset = {
          id: `vo-${Date.now()}`,
          title: activeClone
            ? `קריינות משובטת (${activeClone.name})`
            : `קריינות · ${selectedVoice.displayName}`,
          type: activeClone ? "cloned_voiceover" : "voiceover",
          audioBase64: data.audioBase64,
          mimeType: data.mimeType || "audio/wav",
          durationSec: buffer.duration,
          peaks,
          createdAt: Date.now(),
          subtitle: text.trim().slice(0, 70),
          defaultPitchSemitones: activeClone
            ? activeClone.pitchSemitones
            : selectedVoice.pitchOffset,
          defaultEq: activeClone
            ? { low: activeClone.eqLowDb, mid: activeClone.eqMidDb, high: activeClone.eqHighDb }
            : undefined,
        };

        await onAssetCreated(asset);
        setLatestAsset(asset);
        playAsset(asset);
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

        await onAssetCreated(asset);
        setLatestAsset(asset);
        playAsset(asset);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "אירעה שגיאה בהפקת השמע");
    } finally {
      setIsGenerating(false);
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
                    <span>שפר והתאם טקסט זה לקריינות</span>
                  </button>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {text.length} תווים
                  </span>
                </div>
              </div>

              <textarea
                rows={7}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="הקלד או הדבק כאן כל טקסט בעברית או בכל שפה אחרת..."
                className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] p-4 text-sm leading-relaxed text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none resize-y"
              />

              {/* Quick Expression Tags */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-400">הוסף הבעה לטקסט:</span>
                {EXPRESSION_CHIPS.map((chip) => (
                  <button
                    key={chip.token}
                    type="button"
                    onClick={() => setText((prev) => `${prev.trim()} ${chip.token}`)}
                    className="rounded-md border border-[#272C37] bg-[#1D212B] px-2.5 py-1 text-xs text-slate-300 hover:border-amber-500/50 hover:text-amber-300 transition-colors cursor-pointer"
                  >
                    + {chip.label}
                  </button>
                ))}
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

          {/* Generate Action Button + Output Actions */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={handleGenerateVoiceover}
              disabled={isGenerating}
              className="inline-flex items-center justify-center gap-2.5 rounded-lg bg-amber-500 px-6 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {isGenerating
                  ? "מפיק קריינות באיכות אולפן..."
                  : mode === "single"
                    ? "צור קריינות עכשיו"
                    : "הפק דיאלוג דו-קולי"}
              </span>
            </button>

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
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          setSelectedCloneId("");
                          onSelectVoice(v);
                        }}
                        className={`rounded-lg border p-2.5 text-right transition-colors cursor-pointer ${
                          isPicked
                            ? "border-amber-500 bg-amber-500/15"
                            : "border-[#272C37] bg-[#1A1E27] hover:border-slate-500"
                        }`}
                      >
                        <div className="text-xs font-semibold text-white truncate">
                          {v.displayName}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {v.archetypeLabel}
                        </div>
                      </button>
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
              : selectedVoice.id
        }
        onSelectVoice={(persona) => {
          if (libraryTarget === "A") {
            setSpeakerAVoice(persona);
          } else if (libraryTarget === "B") {
            setSpeakerBVoice(persona);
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
