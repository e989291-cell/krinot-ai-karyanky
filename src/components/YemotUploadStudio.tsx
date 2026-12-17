import {
  CheckCircle2,
  Download,
  Music,
  PhoneOutgoing,
  Play,
  Sliders,
  Sparkles,
  Square,
  Upload,
  UploadCloud,
  Wand2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  YEMOT_CATEGORIES,
  YEMOT_MESSAGE_TYPES,
  YEMOT_PATH_PRESETS,
} from "../data/examples";
import { AudioAsset, VoicePersona } from "../types/studio";
import {
  decodeBase64ToAudioBuffer,
  decodeBlobToAudioBuffer,
  encodeAudioBufferToWav,
  encodeBase64ToYemotWav,
  extractWaveformPeaks,
  formatTimecode,
  mixVoiceAndMusicToWav,
} from "../utils/audioEngine";

interface YemotUploadStudioProps {
  assets: AudioAsset[];
  initialAssetId: string | null;
  selectedVoice: VoicePersona;
  onOpenVoicePicker: () => void;
  onAssetCreated: (asset: AudioAsset) => Promise<void>;
  hasEditorMix: boolean;
  onRenderEditorMixAsset: () => Promise<AudioAsset | null>;
}

export default function YemotUploadStudio({
  assets,
  initialAssetId,
  selectedVoice,
  onOpenVoicePicker,
  onAssetCreated,
  hasEditorMix,
  onRenderEditorMixAsset,
}: YemotUploadStudioProps) {
  // Selected primary voiceover / audio to upload
  const [selectedAssetId, setSelectedAssetId] = useState<string>(
    initialAssetId || assets[0]?.id || ""
  );

  // Built-in Music Mix Layer right inside Yemot studio!
  const [enableMusicMix, setEnableMusicMix] = useState<boolean>(false);
  const [selectedMusicId, setSelectedMusicId] = useState<string>("");
  const [mixVoiceVol, setMixVoiceVol] = useState<number>(1.05);
  const [mixMusicVol, setMixMusicVol] = useState<number>(0.38);
  const [mixAutoDuck, setMixAutoDuck] = useState<boolean>(true);
  const [mixIntroSec, setMixIntroSec] = useState<number>(0.6);
  const [mixOutroSec, setMixOutroSec] = useState<number>(1.4);
  const [isBuildingMix, setIsBuildingMix] = useState<boolean>(false);
  const [previewMixAsset, setPreviewMixAsset] = useState<AudioAsset | null>(null);

  // Built-in IVR Wording & Quick Voiceover Generator
  const [ivrCategory, setIvrCategory] = useState<string>(YEMOT_CATEGORIES[0]);
  const [systemTitle, setSystemTitle] = useState<string>("");
  const [rawDetails, setRawDetails] = useState<string>("");
  const [ivrText, setIvrText] = useState<string>(
    "שלום וברכה, הגעתם למערכת הטלפונית שלנו. להודעות ועדכונים הקישו 1. לשיעורים ותכנים הקישו 2. להשארת הודעה הקישו 3."
  );
  const [addNikud, setAddNikud] = useState<boolean>(true);
  const [isCraftingWords, setIsCraftingWords] = useState<boolean>(false);
  const [isGeneratingIvrAudio, setIsGeneratingIvrAudio] = useState<boolean>(false);
  const [wordTips, setWordTips] = useState<string[]>([]);
  const [craftError, setCraftError] = useState<string | null>(null);

  // Yemot Message Picker + Extension + Editable File Name
  const [selectedMessageId, setSelectedMessageId] = useState<string>("M0000");
  const [fileNameInput, setFileNameInput] = useState<string>("M0000.wav");
  const [extensionPath, setExtensionPath] = useState<string>("");

  // Yemot HaMashiach Connection Settings (System Number + Password only — no token!)
  const [serverType, setServerType] = useState<"standard" | "private">("standard");
  const [username, setUsername] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [convertAudio, setConvertAudio] = useState<boolean>(true);

  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isDownloading8k, setIsDownloading8k] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);

  const musicCandidates = useMemo(
    () => assets.filter((a) => a.type === "music" || a.type === "uploaded"),
    [assets]
  );

  useEffect(() => {
    if (initialAssetId) {
      setSelectedAssetId(initialAssetId);
      setPreviewMixAsset(null);
    } else if (!selectedAssetId && assets.length > 0) {
      setSelectedAssetId(assets[0].id);
    }
  }, [initialAssetId, assets, selectedAssetId]);

  useEffect(() => {
    if (!selectedMusicId && musicCandidates.length > 0) {
      setSelectedMusicId(musicCandidates[0].id);
    }
  }, [musicCandidates, selectedMusicId]);

  const selectedAsset = assets.find((a) => a.id === selectedAssetId) || assets[0] || null;
  const selectedMusic = musicCandidates.find((m) => m.id === selectedMusicId) || null;
  const selectedMessageDef =
    YEMOT_MESSAGE_TYPES.find((m) => m.id === selectedMessageId) || YEMOT_MESSAGE_TYPES[0];

  const resolvedFileName = useMemo(() => {
    const raw = fileNameInput.trim() || "M0000.wav";
    return raw.toLowerCase().endsWith(".wav") ? raw : `${raw}.wav`;
  }, [fileNameInput]);

  const computedTargetPath = useMemo(() => {
    const cleanExt = extensionPath.trim().replace(/^\/+|\/+$/g, "");
    return cleanExt ? `ivr2:/${cleanExt}/${resolvedFileName}` : `ivr2:/${resolvedFileName}`;
  }, [extensionPath, resolvedFileName]);

  const stopPlay = () => {
    if (audioEl) {
      audioEl.pause();
      audioEl.currentTime = 0;
    }
    setPlayingId(null);
  };

  const togglePlayBase64 = (id: string, base64: string, mimeType = "audio/wav") => {
    if (playingId === id) {
      stopPlay();
      return;
    }
    stopPlay();
    const audio = new Audio(`data:${mimeType};base64,${base64}`);
    audio.onended = () => setPlayingId(null);
    audio.play().catch(() => setPlayingId(null));
    setAudioEl(audio);
    setPlayingId(id);
  };

  const handleCraftIvrWords = async () => {
    setCraftError(null);
    setWordTips([]);
    if (!rawDetails.trim() && !systemTitle.trim() && !ivrText.trim()) {
      setCraftError("יש להזין שם מערכת או תיאור קצר של השלוחות כדי לנסח מילים מתאימות.");
      return;
    }
    setIsCraftingWords(true);
    try {
      const res = await fetch("/api/script/adapt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawText: rawDetails.trim() || ivrText.trim(),
          category: ivrCategory,
          style: "מכובד, ברור, מדויק וקל להבנה בטלפון",
          addNikud,
          businessName: systemTitle.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בניסוח המילים");
      if (data.adaptedText) setIvrText(data.adaptedText);
      if (Array.isArray(data.tips)) setWordTips(data.tips);
    } catch (err) {
      setCraftError(err instanceof Error ? err.message : "שגיאה בהתאמת המילים");
    } finally {
      setIsCraftingWords(false);
    }
  };

  const handleGenerateIvrVoiceover = async () => {
    if (!ivrText.trim()) {
      setCraftError("יש להזין מילים לקריינות לפני ההפקה.");
      return;
    }
    setCraftError(null);
    setIsGeneratingIvrAudio(true);
    try {
      const res = await fetch("/api/tts/single", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: ivrText.trim(),
          voiceName: selectedVoice.baseVoice,
          stylePrompt: selectedVoice.stylePrompt,
          model: "gemini-3.8-flash-tts",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בהפקת קריינות לנתב");

      const buffer = await decodeBase64ToAudioBuffer(data.audioBase64);
      const peaks = extractWaveformPeaks(buffer, 100);
      const asset: AudioAsset = {
        id: `yemot-vo-${Date.now()}`,
        title: `נתב ימות המשיח · ${systemTitle.trim() || selectedVoice.displayName}`,
        type: "voiceover",
        audioBase64: data.audioBase64,
        mimeType: data.mimeType || "audio/wav",
        durationSec: buffer.duration,
        peaks,
        createdAt: Date.now(),
        subtitle: ivrText.trim().slice(0, 65),
      };

      await onAssetCreated(asset);
      setSelectedAssetId(asset.id);
      setPreviewMixAsset(null);
      togglePlayBase64(asset.id, asset.audioBase64, asset.mimeType);
    } catch (err) {
      setCraftError(err instanceof Error ? err.message : "שגיאה בהפקת הקריינות");
    } finally {
      setIsGeneratingIvrAudio(false);
    }
  };

  const handleUploadMusicForMix = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    try {
      const buffer = await decodeBlobToAudioBuffer(file);
      const peaks = extractWaveformPeaks(buffer, 120);
      const { wavBase64, durationSec } = encodeAudioBufferToWav(buffer);
      const musicAsset: AudioAsset = {
        id: `ym-mus-${Date.now()}`,
        title: file.name.replace(/\.[^/.]+$/, ""),
        type: "uploaded",
        audioBase64: wavBase64,
        mimeType: "audio/wav",
        durationSec,
        peaks,
        createdAt: Date.now(),
        subtitle: "מוזיקת רקע למיקס ימות המשיח",
      };
      await onAssetCreated(musicAsset);
      setSelectedMusicId(musicAsset.id);
      setEnableMusicMix(true);
      setPreviewMixAsset(null);
    } catch {
      setUploadError("לא ניתן לפענח את קובץ המוזיקה שנבחר.");
    }
  };

  const handlePullEditorMix = async () => {
    setUploadError(null);
    setIsBuildingMix(true);
    try {
      const renderedAsset = await onRenderEditorMixAsset();
      if (renderedAsset) {
        setSelectedAssetId(renderedAsset.id);
        setEnableMusicMix(false);
        setPreviewMixAsset(null);
        togglePlayBase64(renderedAsset.id, renderedAsset.audioBase64, renderedAsset.mimeType);
      }
    } catch {
      setUploadError("שגיאה ברינדור המיקס מעורך האודיו.");
    } finally {
      setIsBuildingMix(false);
    }
  };

  const buildActiveAudioBase64 = async (): Promise<{ base64: string; title: string }> => {
    if (!selectedAsset) {
      throw new Error("יש לבחור או להפיק קובץ קריינות תחילה.");
    }
    if (!enableMusicMix || !selectedMusic) {
      return { base64: selectedAsset.audioBase64, title: selectedAsset.title };
    }

    const mixed = await mixVoiceAndMusicToWav({
      voiceBase64: selectedAsset.audioBase64,
      musicBase64: selectedMusic.audioBase64,
      voiceVolume: mixVoiceVol,
      musicVolume: mixMusicVol,
      autoDuck: mixAutoDuck,
      duckDepthDb: -11,
      introSec: mixIntroSec,
      outroSec: mixOutroSec,
    });

    const mixedAsset: AudioAsset = {
      id: `ym-mix-${Date.now()}`,
      title: `מיקס ימות · ${selectedAsset.title} + ${selectedMusic.title}`,
      type: "voiceover",
      audioBase64: mixed.wavBase64,
      mimeType: "audio/wav",
      durationSec: mixed.durationSec,
      peaks: mixed.peaks,
      createdAt: Date.now(),
      subtitle: "קריינות משולבת עם מיקס מוזיקת רקע",
    };
    setPreviewMixAsset(mixedAsset);
    await onAssetCreated(mixedAsset);
    return { base64: mixed.wavBase64, title: mixedAsset.title };
  };

  const handlePreviewMusicMix = async () => {
    if (playingId === "mix-preview") {
      stopPlay();
      return;
    }
    setUploadError(null);
    setIsBuildingMix(true);
    try {
      const { base64 } = await buildActiveAudioBase64();
      togglePlayBase64("mix-preview", base64, "audio/wav");
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "שגיאה בבניית מיקס המוזיקה");
    } finally {
      setIsBuildingMix(false);
    }
  };

  const handleUploadToYemot = async () => {
    setUploadError(null);
    setUploadSuccess(null);

    if (!selectedAsset) {
      setUploadError("יש לבחור או להפיק קובץ קריינות להעלאה תחילה.");
      return;
    }

    if (!username.trim() || !password.trim()) {
      setUploadError("יש להזין מספר מערכת וסיסמה של ימות המשיח.");
      return;
    }

    setIsUploading(true);
    try {
      const { base64, title } = await buildActiveAudioBase64();
      const res = await fetch("/api/yemot/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serverType,
          username: username.trim(),
          password: password.trim(),
          extension: extensionPath.trim(),
          fileName: resolvedFileName,
          targetPath: computedTargetPath,
          audioBase64: base64,
          convertAudio,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "העלאת הקובץ למערכת ימות המשיח נכשלה.");
      }

      setUploadSuccess(
        `ההודעה "${title}" הועלתה בהצלחה למערכת ימות המשיח בנתיב ${data.path}`
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "שגיאה בהעלאה לימות המשיח");
    } finally {
      setIsUploading(false);
    }
  };

  const handleDownloadYemot8kWav = async () => {
    if (!selectedAsset) return;
    setIsDownloading8k(true);
    setUploadError(null);
    try {
      const { base64 } = await buildActiveAudioBase64();
      const { wavBlob } = await encodeBase64ToYemotWav(base64);
      const url = URL.createObjectURL(wavBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = resolvedFileName;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "שגיאה בהמרת הקובץ לפורמט טלפוני 8kHz."
      );
    } finally {
      setIsDownloading8k(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#272C37] pb-5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
          ימות המשיח — פתרונות תקשורת
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          התאמת מילים לנתב שיחות, שילוב מיקס מוזיקת רקע, בחירת סוג ההודעה במערכת והעלאה ישירה לקו
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Right Column (6 cols): Craft Suitable IVR Words & Generate Voiceover */}
        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-white">
                1. יצירת מילים מתאימות לקריינות ימות המשיח
              </h2>
              <button
                type="button"
                onClick={onOpenVoicePicker}
                className="text-xs font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
              >
                קול פעיל: {selectedVoice.displayName} (החלף)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">סוג ההודעה בקו</label>
                <select
                  value={ivrCategory}
                  onChange={(e) => setIvrCategory(e.target.value)}
                  className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                >
                  {YEMOT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">שם המערכת / העסק</label>
                <input
                  type="text"
                  value={systemTitle}
                  onChange={(e) => setSystemTitle(e.target.value)}
                  placeholder="לדוגמה: קו המידע המרכזי"
                  className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={rawDetails}
                onChange={(e) => setRawDetails(e.target.value)}
                placeholder="פרט שלוחות או מסר (לדוגמה: שלוחה 1 הודעות, שלוחה 2 תרומות, שלוחה 3 השארת הודעה)..."
                className="flex-1 rounded-lg border border-[#272C37] bg-[#0F1115] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCraftIvrWords}
                disabled={isCraftingWords}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>{isCraftingWords ? "מנסח..." : "התאם מילים לקריינות"}</span>
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={addNikud}
                onChange={(e) => setAddNikud(e.target.checked)}
                className="h-3.5 w-3.5 accent-amber-500"
              />
              <span>הוסף ניקוד חלקי להגייה טלפונית ברורה ומדויקת</span>
            </label>

            <textarea
              rows={5}
              value={ivrText}
              onChange={(e) => setIvrText(e.target.value)}
              placeholder="הנוסח המוכן להקראה..."
              className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] p-3.5 text-sm leading-relaxed text-white focus:border-amber-500 focus:outline-none"
            />

            {wordTips.length > 0 && (
              <div className="rounded-lg border border-sky-400/25 bg-[#0F1115] px-3.5 py-2 text-[11px] text-sky-300 space-y-0.5">
                {wordTips.map((tip, i) => (
                  <div key={i}>• {tip}</div>
                ))}
              </div>
            )}

            {craftError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                {craftError}
              </div>
            )}

            <button
              type="button"
              onClick={handleGenerateIvrVoiceover}
              disabled={isGeneratingIvrAudio || !ivrText.trim()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {isGeneratingIvrAudio
                  ? "מפיק קריינות מוכנה לימות המשיח..."
                  : `הפק קריינות בקול של ${selectedVoice.displayName}`}
              </span>
            </button>
          </div>

          {/* Built-in Music Mix Layer Card */}
          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Music className="h-4 w-4 text-sky-400" />
                <h2 className="text-base font-bold text-white">
                  2. שילוב מיקס מוזיקת רקע (אופציונלי)
                </h2>
              </div>

              <button
                type="button"
                onClick={() => {
                  setEnableMusicMix((v) => !v);
                  setPreviewMixAsset(null);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  enableMusicMix
                    ? "bg-sky-400 text-slate-950"
                    : "border border-[#272C37] bg-[#0F1115] text-slate-300 hover:text-white"
                }`}
              >
                {enableMusicMix ? "מיקס מוזיקה פעיל" : "הפעל מיקס מוזיקה"}
              </button>
            </div>

            {hasEditorMix && (
              <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5">
                <span className="text-xs text-amber-200">
                  יש לך מיקס רב-ערוצי מוכן בעורך האודיו!
                </span>
                <button
                  type="button"
                  disabled={isBuildingMix}
                  onClick={handlePullEditorMix}
                  className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  <span>{isBuildingMix ? "מרנדר..." : "טען מיקס מעורך האודיו"}</span>
                </button>
              </div>
            )}

            {enableMusicMix ? (
              <div className="space-y-4 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedMusicId}
                    onChange={(e) => {
                      setSelectedMusicId(e.target.value);
                      setPreviewMixAsset(null);
                    }}
                    className="flex-1 min-w-[180px] rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  >
                    {musicCandidates.length === 0 ? (
                      <option value="">אין עדיין שירי רקע — העלה שיר או צור בלשונית יצירת שירים</option>
                    ) : (
                      musicCandidates.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title} ({formatTimecode(m.durationSec)})
                        </option>
                      ))
                    )}
                  </select>

                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#1D212B] px-3 py-2 text-xs font-medium text-sky-300 hover:bg-[#272C37] cursor-pointer whitespace-nowrap">
                    <Upload className="h-3.5 w-3.5" />
                    <span>העלה שיר רקע</span>
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => handleUploadMusicForMix(e.target.files?.[0])}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3 space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-amber-400 font-semibold">עוצמת הקריינות</span>
                      <span className="font-mono text-slate-300 tabular-nums">
                        {Math.round(mixVoiceVol * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={1.5}
                      step={0.05}
                      value={mixVoiceVol}
                      onChange={(e) => setMixVoiceVol(Number(e.target.value))}
                      className="studio-slider w-full"
                    />
                  </div>

                  <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3 space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-sky-400 font-semibold">עוצמת מוזיקת הרקע</span>
                      <span className="font-mono text-slate-300 tabular-nums">
                        {Math.round(mixMusicVol * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={1.0}
                      step={0.05}
                      value={mixMusicVol}
                      onChange={(e) => setMixMusicVol(Number(e.target.value))}
                      className="studio-slider studio-slider-cyan w-full"
                    />
                  </div>

                  <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3 space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-300">פתיח מוזיקה לפני הדיבור</span>
                      <span className="font-mono text-slate-300 tabular-nums">
                        {mixIntroSec.toFixed(1)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={3}
                      step={0.2}
                      value={mixIntroSec}
                      onChange={(e) => setMixIntroSec(Number(e.target.value))}
                      className="studio-slider studio-slider-cyan w-full"
                    />
                  </div>

                  <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3 space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-300">סיום מוזיקה אחרי הדיבור</span>
                      <span className="font-mono text-slate-300 tabular-nums">
                        {mixOutroSec.toFixed(1)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={4}
                      step={0.2}
                      value={mixOutroSec}
                      onChange={(e) => setMixOutroSec(Number(e.target.value))}
                      className="studio-slider studio-slider-cyan w-full"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mixAutoDuck}
                      onChange={(e) => setMixAutoDuck(e.target.checked)}
                      className="h-3.5 w-3.5 accent-sky-400"
                    />
                    <span>הנמכה אוטומטית של המוזיקה בזמן שהקריין מדבר</span>
                  </label>

                  <button
                    type="button"
                    disabled={isBuildingMix || !selectedAsset || !selectedMusic}
                    onClick={handlePreviewMusicMix}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-400 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-40 cursor-pointer"
                  >
                    {playingId === "mix-preview" ? (
                      <Square className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {isBuildingMix
                        ? "ממקסס..."
                        : playingId === "mix-preview"
                          ? "עצור מיקס"
                          : "האזן למיקס המוכן"}
                    </span>
                  </button>
                </div>

                {previewMixAsset && (
                  <div className="text-[11px] text-emerald-400">
                    המיקס מוכן ({formatTimecode(previewMixAsset.durationSec)}) ויעלה אוטומטית כשתלחץ על כפתור ההעלאה!
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                רוצה להוסיף שיר רקע מאחורי הקריינות לפני ההעלאה לימות המשיח? לחץ על &quot;הפעל מיקס מוזיקה&quot;, בחר שיר רקע או העלה מהמחשב, והמערכת תמקסס אותם אוטומטית עם הנמכת מוזיקה בדיבור.
              </p>
            )}
          </div>
        </div>

        {/* Left Column (6 cols): Pick Message Type + Direct Upload to Yemot HaMashiach */}
        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <PhoneOutgoing className="h-5 w-5 text-emerald-400" />
              <h2 className="text-base font-bold text-white">
                3. בחירת הודעה והעלאה למערכת ימות המשיח
              </h2>
            </div>

            {/* Audio Asset Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-300">
                קובץ הקריינות או המיקס שנבחר להעלאה
              </label>
              {assets.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#272C37] bg-[#0F1115] p-4 text-xs text-slate-400 text-center">
                  עדיין אין קבצי קריינות. הפק קריינות בצד ימין או בלשונית &quot;קריינות חכמה&quot;.
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <select
                    value={selectedAsset?.id || ""}
                    onChange={(e) => {
                      setSelectedAssetId(e.target.value);
                      setPreviewMixAsset(null);
                    }}
                    className="flex-1 rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
                  >
                    {assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title} ({formatTimecode(a.durationSec)})
                      </option>
                    ))}
                  </select>

                  {selectedAsset && (
                    <button
                      type="button"
                      onClick={() =>
                        togglePlayBase64(
                          selectedAsset.id,
                          selectedAsset.audioBase64,
                          selectedAsset.mimeType
                        )
                      }
                      aria-label="האזן לקובץ הנבחר"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#1D212B] px-3 py-2 text-xs font-medium text-amber-400 hover:bg-[#272C37] cursor-pointer"
                    >
                      {playingId === selectedAsset.id ? (
                        <Square className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      <span>{playingId === selectedAsset.id ? "עצור" : "האזן"}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Yemot Credentials: System Number & Password Only (No Token!) */}
            <div className="space-y-3 rounded-lg border border-[#272C37] bg-[#0F1115] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">
                  פרטי התחברות למערכת ימות המשיח
                </span>
                <div className="flex items-center gap-1 rounded-md border border-[#272C37] bg-[#161920] p-0.5">
                  <button
                    type="button"
                    onClick={() => setServerType("standard")}
                    className={`rounded px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                      serverType === "standard"
                        ? "bg-emerald-500 text-slate-950 font-bold"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    שרת רגיל (call2all)
                  </button>
                  <button
                    type="button"
                    onClick={() => setServerType("private")}
                    className={`rounded px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                      serverType === "private"
                        ? "bg-emerald-500 text-slate-950 font-bold"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    שרת פרטי (private)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    מספר מערכת (טלפון הקו)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="0771234567"
                    className="w-full rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    סיסמה
                  </label>
                  <input
                    type="password"
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="הקלד סיסמת ניהול"
                    className="w-full rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Extension + File Name + Quick Message Selector */}
            <div className="space-y-3 rounded-lg border border-[#272C37] bg-[#0F1115] p-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-white">
                  בחירה מהירה של הודעה במערכת (ממלא אוטומטית את שם הקובץ)
                </label>
                <select
                  value={selectedMessageId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedMessageId(nextId);
                    const found = YEMOT_MESSAGE_TYPES.find((m) => m.id === nextId);
                    if (found && found.fileName) {
                      setFileNameInput(found.fileName);
                    }
                  }}
                  className="w-full rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 text-xs font-medium text-white focus:border-emerald-400 focus:outline-none"
                >
                  {YEMOT_MESSAGE_TYPES.map((msg) => (
                    <option key={msg.id} value={msg.id}>
                      {msg.label} {msg.fileName ? `(${msg.fileName})` : ""}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400">
                  {selectedMessageDef.description}
                </p>
              </div>

              {/* Quick Extension buttons */}
              <div className="flex flex-wrap gap-1.5">
                {YEMOT_PATH_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setExtensionPath(p.extension)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      extensionPath === p.extension
                        ? "border-emerald-400 bg-emerald-500/15 text-emerald-300"
                        : "border-[#272C37] bg-[#161920] text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    שלוחה (ריק לתפריט ראשי, או לדוגמה: 1 או 2/1)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={extensionPath}
                    onChange={(e) => setExtensionPath(e.target.value)}
                    placeholder="ראשי (ריק) או 1"
                    className="w-full rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    שם קובץ (לדוגמה: M0000.wav או 000.wav)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={fileNameInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFileNameInput(val);
                      const matching = YEMOT_MESSAGE_TYPES.find(
                        (m) => m.fileName && m.fileName.toLowerCase() === val.trim().toLowerCase()
                      );
                      setSelectedMessageId(matching ? matching.id : "custom");
                    }}
                    placeholder="M0000.wav"
                    className="w-full rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={convertAudio}
                    onChange={(e) => setConvertAudio(e.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-500"
                  />
                  <span>המר שמע אוטומטית בשרת ימות המשיח לפורמט טלפוני</span>
                </label>
                <span dir="ltr" className="font-mono text-emerald-400">
                  {computedTargetPath}
                </span>
              </div>
            </div>

            {uploadError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                {uploadError}
              </div>
            )}

            {uploadSuccess && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{uploadSuccess}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handleUploadToYemot}
                disabled={isUploading || !selectedAsset}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
              >
                <UploadCloud className="h-4 w-4" />
                <span>
                  {isUploading
                    ? "מעלה לימות המשיח..."
                    : enableMusicMix && selectedMusic
                      ? "העלה קריינות + מיקס מוזיקה לימות המשיח"
                      : "העלה הודעה למערכת ימות המשיח"}
                </span>
              </button>

              <button
                type="button"
                onClick={handleDownloadYemot8kWav}
                disabled={isDownloading8k || !selectedAsset}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#272C37] bg-[#1D212B] px-4 py-3 text-xs font-semibold text-white hover:bg-[#272C37] disabled:opacity-50 cursor-pointer"
              >
                <Download className="h-4 w-4 text-sky-400" />
                <span>{isDownloading8k ? "ממיר..." : `הורד ${resolvedFileName}`}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
