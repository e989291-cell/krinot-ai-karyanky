import {
  CheckCircle2,
  Download,
  Layers,
  PhoneOutgoing,
  Play,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CLONE_DEMO_PRESETS, CloneDemoPreset } from "../data/examples";
import { AudioAsset, ClonedVoiceProfile } from "../types/studio";
import {
  decodeBase64ToAudioBuffer,
  decodeBlobToAudioBuffer,
  encodeAudioBufferToWav,
  extractWaveformPeaks,
  formatTimecode,
  getAudioContext,
} from "../utils/audioEngine";

interface VoiceCloneStudioProps {
  clones: ClonedVoiceProfile[];
  onSaveClone: (profile: ClonedVoiceProfile) => Promise<void>;
  onDeleteClone: (id: string) => Promise<void>;
  onAssetCreated: (asset: AudioAsset) => Promise<void>;
  onSendToEditor: (asset: AudioAsset, targetTrack: "voice" | "music" | "sfx") => void;
  onSendToYemot: (asset: AudioAsset) => void;
}

// No duration cap: supports audio files of any length (seconds to hours)
async function buildCloneAnalysisWav(
  buffer: AudioBuffer,
  startSec: number,
  endSec: number
): Promise<{ wavBase64: string; totalDurationSec: number; wasCondensed: boolean }> {
  const safeStart = Math.max(0, Math.min(startSec, buffer.duration));
  const safeEnd = Math.max(safeStart + 0.2, Math.min(endSec, buffer.duration));
  const totalDurationSec = safeEnd - safeStart;
  const targetRate = 16000;
  // Compact payload limit (~240s @ 16kHz mono 16-bit PCM ≈ 7.6MB raw / ~10MB base64)
  // For longer recordings, evenly sample across the ENTIRE file so every part informs the clone.
  const MAX_ANALYSIS_SEC = 240;
  const srcRate = buffer.sampleRate;
  const numCh = buffer.numberOfChannels;

  const mixSample = (idx: number): number => {
    let sum = 0;
    for (let ch = 0; ch < numCh; ch++) {
      sum += buffer.getChannelData(ch)[idx] || 0;
    }
    return sum / numCh;
  };

  let outFrames: number;
  let monoData: Float32Array;
  let wasCondensed = false;

  if (totalDurationSec <= MAX_ANALYSIS_SEC) {
    outFrames = Math.max(1, Math.floor(totalDurationSec * targetRate));
    monoData = new Float32Array(outFrames);
    const ratio = srcRate / targetRate;
    const baseOffset = Math.floor(safeStart * srcRate);
    for (let i = 0; i < outFrames; i++) {
      const sIdx = Math.min(buffer.length - 1, baseOffset + Math.floor(i * ratio));
      monoData[i] = mixSample(sIdx);
    }
  } else {
    wasCondensed = true;
    const numSlices = 8;
    const sliceSec = MAX_ANALYSIS_SEC / numSlices;
    const sliceFrames = Math.floor(sliceSec * targetRate);
    outFrames = sliceFrames * numSlices;
    monoData = new Float32Array(outFrames);
    const ratio = srcRate / targetRate;
    const usableSpan = Math.max(0, totalDurationSec - sliceSec);

    for (let s = 0; s < numSlices; s++) {
      const sliceStartSec = safeStart + (usableSpan * s) / Math.max(1, numSlices - 1);
      const baseOffset = Math.floor(sliceStartSec * srcRate);
      const dstOffset = s * sliceFrames;
      for (let i = 0; i < sliceFrames; i++) {
        const sIdx = Math.min(buffer.length - 1, baseOffset + Math.floor(i * ratio));
        monoData[dstOffset + i] = mixSample(sIdx);
      }
    }
  }

  const ctx = getAudioContext();
  const compactBuf = ctx.createBuffer(1, monoData.length, targetRate);
  compactBuf.getChannelData(0).set(monoData);
  const encoded = encodeAudioBufferToWav(compactBuf);
  return { wavBase64: encoded.wavBase64, totalDurationSec, wasCondensed };
}

export default function VoiceCloneStudio({
  clones,
  onSaveClone,
  onDeleteClone,
  onAssetCreated,
  onSendToEditor,
  onSendToYemot,
}: VoiceCloneStudioProps) {
  // Step 1: Unlimited-length sample upload or built-in demo sample (zero microphone permission requests)
  const [sampleBuffer, setSampleBuffer] = useState<AudioBuffer | null>(null);
  const [samplePeaks, setSamplePeaks] = useState<number[]>([]);
  const [sampleFileName, setSampleFileName] = useState<string>("");
  const [windowStartSec, setWindowStartSec] = useState<number>(0);
  const [windowEndSec, setWindowEndSec] = useState<number>(0);
  const [profileName, setProfileName] = useState<string>("הקול המשובט שלי");
  const [loadingDemoId, setLoadingDemoId] = useState<string | null>(null);

  // Cloning process
  const [isCloning, setIsCloning] = useState(false);
  const [cloneError, setCloneError] = useState<string | null>(null);
  const [activeCloneId, setActiveCloneId] = useState<string>(clones[0]?.id || "");

  // Step 2: Speak text with cloned voice
  const [speakText, setSpeakText] = useState<string>(
    "שלום וברכה! זהו הקול המשובט שלי בקרינקי. הקלידו כאן כל טקסט ואני אקריא אותו עבורכם בצורה טבעית וברורה."
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakError, setSpeakError] = useState<string | null>(null);
  const [generatedAsset, setGeneratedAsset] = useState<AudioAsset | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);

  useEffect(() => {
    if (!activeCloneId && clones.length > 0) {
      setActiveCloneId(clones[0].id);
    }
  }, [clones, activeCloneId]);

  const activeClone = clones.find((c) => c.id === activeCloneId) || clones[0] || null;

  const stopAnyPlayback = () => {
    if (activeSourceRef.current) {
      try {
        activeSourceRef.current.stop();
      } catch {
        // ignore
      }
      activeSourceRef.current = null;
    }
    setPlayingAudioId(null);
  };

  const applySampleBuffer = (buffer: AudioBuffer, label: string) => {
    const peaks = extractWaveformPeaks(buffer, 140);
    setSampleBuffer(buffer);
    setSamplePeaks(peaks);
    setSampleFileName(label);
    setWindowStartSec(0);
    setWindowEndSec(buffer.duration);
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setCloneError(null);
    try {
      const buffer = await decodeBlobToAudioBuffer(file);
      applySampleBuffer(buffer, file.name);
    } catch {
      setCloneError("לא ניתן היה לפענח את קובץ השמע. נסה קובץ MP3, WAV או M4A תקין.");
    }
  };

  const handleLoadDemoSample = async (preset: CloneDemoPreset) => {
    setCloneError(null);
    setLoadingDemoId(preset.id);
    try {
      const res = await fetch("/api/tts/single", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: preset.sampleText,
          voiceName: preset.voiceName,
          stylePrompt: preset.stylePrompt,
          model: "gemini-3.8-flash-tts",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בטעינת דוגמת הקול");

      const buffer = await decodeBase64ToAudioBuffer(data.audioBase64);
      applySampleBuffer(buffer, preset.label);
      setProfileName(preset.label.replace("דוגמת ", ""));
    } catch (err) {
      setCloneError(err instanceof Error ? err.message : "שגיאה בטעינת הדוגמה");
    } finally {
      setLoadingDemoId(null);
    }
  };

  const playSampleSlice = async () => {
    if (!sampleBuffer) return;
    if (playingAudioId === "sample") {
      stopAnyPlayback();
      return;
    }
    stopAnyPlayback();
    const ctx = getAudioContext();
    await ctx.resume();
    const src = ctx.createBufferSource();
    src.buffer = sampleBuffer;
    src.connect(ctx.destination);
    const dur = Math.max(0.2, windowEndSec - windowStartSec);
    src.onended = () => setPlayingAudioId(null);
    src.start(0, windowStartSec, dur);
    activeSourceRef.current = src;
    setPlayingAudioId("sample");
  };

  const handleCloneVoice = async () => {
    if (!sampleBuffer) {
      setCloneError("יש להעלות קובץ קול או לבחור אחת מדוגמאות הקול המוכנות תחילה.");
      return;
    }
    setCloneError(null);
    setIsCloning(true);

    try {
      const clampedEnd = Math.min(sampleBuffer.duration, Math.max(windowStartSec + 0.5, windowEndSec));
      const { wavBase64, totalDurationSec } = await buildCloneAnalysisWav(
        sampleBuffer,
        windowStartSec,
        clampedEnd
      );

      const res = await fetch("/api/voice/clone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64: wavBase64,
          mimeType: "audio/wav",
          profileName: profileName.trim() || "קול משובט אישי",
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בתהליך שיבוט הקול");

      const newProfile: ClonedVoiceProfile = {
        id: `clone-${Date.now()}`,
        name: data.profileName,
        createdAt: Date.now(),
        sampleDurationSec: totalDurationSec,
        sampleAudioBase64: wavBase64,
        sampleMimeType: "audio/wav",
        recommendedVoiceName: data.recommendedVoiceName,
        detectedGender: data.detectedGender,
        detectedLanguage: data.detectedLanguage,
        pitchSemitones: data.pitchSemitones,
        speakingRate: data.speakingRate,
        eqLowDb: data.eqLowDb,
        eqMidDb: data.eqMidDb,
        eqHighDb: data.eqHighDb,
        hebrewSummary: data.hebrewSummary,
        stylePrompt: data.stylePrompt,
        transcriptSnippet: data.transcriptSnippet,
      };

      await onSaveClone(newProfile);
      setActiveCloneId(newProfile.id);
    } catch (err) {
      setCloneError(err instanceof Error ? err.message : "שגיאה בשיבוט הקול");
    } finally {
      setIsCloning(false);
    }
  };

  const playClonedAudioWithDsp = async (
    base64: string,
    id: string,
    pitchSemitones: number,
    eq: { low: number; mid: number; high: number }
  ) => {
    if (playingAudioId === id) {
      stopAnyPlayback();
      return;
    }
    stopAnyPlayback();
    const ctx = getAudioContext();
    await ctx.resume();
    const buf = await decodeBase64ToAudioBuffer(base64);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.pow(2, pitchSemitones / 12);

    const low = ctx.createBiquadFilter();
    low.type = "lowshelf";
    low.frequency.value = 130;
    low.gain.value = eq.low;

    const mid = ctx.createBiquadFilter();
    mid.type = "peaking";
    mid.frequency.value = 1600;
    mid.gain.value = eq.mid;

    const high = ctx.createBiquadFilter();
    high.type = "highshelf";
    high.frequency.value = 5500;
    high.gain.value = eq.high;

    src.connect(low);
    low.connect(mid);
    mid.connect(high);
    high.connect(ctx.destination);
    src.onended = () => setPlayingAudioId(null);
    src.start(0);
    activeSourceRef.current = src;
    setPlayingAudioId(id);
  };

  const handleSpeakWithClone = async () => {
    if (!activeClone) return;
    if (!speakText.trim()) {
      setSpeakError("יש להקליד טקסט להקראה בקול המשובט.");
      return;
    }
    setSpeakError(null);
    setIsSpeaking(true);

    try {
      const res = await fetch("/api/tts/single", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: speakText.trim(),
          voiceName: activeClone.recommendedVoiceName,
          stylePrompt: activeClone.stylePrompt,
          model: "gemini-3.8-flash-tts",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בהקראת הטקסט בקול המשובט");

      const buffer = await decodeBase64ToAudioBuffer(data.audioBase64);
      const peaks = extractWaveformPeaks(buffer, 100);

      const asset: AudioAsset = {
        id: `clone-vo-${Date.now()}`,
        title: `הקראה בקול משובט · ${activeClone.name}`,
        type: "cloned_voiceover",
        audioBase64: data.audioBase64,
        mimeType: data.mimeType || "audio/wav",
        durationSec: buffer.duration,
        peaks,
        createdAt: Date.now(),
        subtitle: speakText.trim().slice(0, 70),
        defaultPitchSemitones: activeClone.pitchSemitones,
        defaultEq: {
          low: activeClone.eqLowDb,
          mid: activeClone.eqMidDb,
          high: activeClone.eqHighDb,
        },
      };

      await onAssetCreated(asset);
      setGeneratedAsset(asset);
      await playClonedAudioWithDsp(
        asset.audioBase64,
        asset.id,
        activeClone.pitchSemitones,
        {
          low: activeClone.eqLowDb,
          mid: activeClone.eqMidDb,
          high: activeClone.eqHighDb,
        }
      );
    } catch (err) {
      setSpeakError(err instanceof Error ? err.message : "שגיאה ביצירת הדיבור");
    } finally {
      setIsSpeaking(false);
    }
  };

  const downloadGenerated = (asset: AudioAsset) => {
    const a = document.createElement("a");
    a.href = `data:${asset.mimeType};base64,${asset.audioBase64}`;
    a.download = `${asset.title.replace(/[^\u0590-\u05FFa-zA-Z0-9_-]+/g, "_")}.wav`;
    a.click();
  };

  const sampleWindowLength = sampleBuffer
    ? Math.max(0, windowEndSec - windowStartSec)
    : 0;

  return (
    <div className="space-y-6">
      <div className="border-b border-[#272C37] pb-5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
          שיבוט קול — ללא הגבלת אורך קובץ
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          העלה קובץ אודיו בכל אורך (גם הקלטות של דקות רבות או שעות) או טען דוגמה מוכנה — ללא צורך בהרשאת מיקרופון
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Right Column (6 cols): Upload unlimited sample or Pick Demo & Create Clone */}
        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">
                שלב 1: העלאת דגימת קול (ללא הגבלת אורך)
              </h2>
              <span className="font-mono text-xs text-emerald-400 tabular-nums font-semibold">
                ללא הגבלה ∞
              </span>
            </div>

            {/* Clean File Upload Dropzone — No Mic Permission Request */}
            <label className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#363D4D] bg-[#0F1115] p-6 text-center hover:border-amber-500/70 transition-colors cursor-pointer">
              <Upload className="h-7 w-7 text-amber-400 mb-2" />
              <span className="text-sm font-semibold text-white">
                לחץ להעלאת קובץ קול בכל אורך מהמחשב או מהטלפון
              </span>
              <span className="text-xs text-slate-400 mt-1">
                תומך ב-MP3, WAV, M4A, OGG · כל האורך נתמך במלואו עם אפשרות חיתוך ידני
              </span>
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => handleFileUpload(e.target.files?.[0])}
              />
            </label>

            {/* Built-in Ready Voice Sample Demos */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-300">
                או נסה מיד עם דוגמת קול מוכנה:
              </span>
              <div className="grid grid-cols-1 gap-2">
                {CLONE_DEMO_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={loadingDemoId !== null}
                    onClick={() => handleLoadDemoSample(preset)}
                    className="flex items-center justify-between rounded-lg border border-[#272C37] bg-[#0F1115] px-3.5 py-2.5 text-right hover:border-sky-400/60 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">{preset.label}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{preset.description}</div>
                    </div>
                    <span className="text-xs font-semibold text-sky-400 shrink-0 mr-2">
                      {loadingDemoId === preset.id ? "טוען..." : "טען דוגמה"}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Loaded Sample Waveform & 30s Window Trimmer */}
            {sampleBuffer && (
              <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white truncate max-w-[200px]">
                    {sampleFileName}
                  </span>
                  <span className="font-mono text-sky-400 tabular-nums">
                    חלון נבחר: {formatTimecode(sampleWindowLength)} מתוך {formatTimecode(sampleBuffer.duration)}
                  </span>
                </div>

                {/* Mini Waveform Visualizer */}
                <div className="relative flex h-16 items-end gap-0.5 rounded-md bg-[#161920] px-2 py-2 overflow-hidden">
                  {samplePeaks.map((peak, idx) => {
                    const ratio = idx / Math.max(1, samplePeaks.length - 1);
                    const timeAtBar = ratio * sampleBuffer.duration;
                    const inWindow = timeAtBar >= windowStartSec && timeAtBar <= windowEndSec;
                    return (
                      <div
                        key={idx}
                        className={`flex-1 rounded-sm transition-colors ${
                          inWindow ? "bg-amber-400" : "bg-slate-700/60"
                        }`}
                        style={{ height: `${Math.max(12, peak * 100)}%` }}
                      />
                    );
                  })}
                </div>

                {sampleBuffer.duration > 1 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                      <span>בחירת טווח מתוך הקובץ (ברירת מחדל: כל הקובץ המלא):</span>
                      <div className="flex items-center gap-2">
                        <span>
                          {formatTimecode(windowStartSec)} – {formatTimecode(windowEndSec)}
                        </span>
                        {(windowStartSec > 0.1 || windowEndSec < sampleBuffer.duration - 0.1) && (
                          <button
                            type="button"
                            onClick={() => {
                              setWindowStartSec(0);
                              setWindowEndSec(sampleBuffer.duration);
                            }}
                            className="text-sky-300 hover:underline cursor-pointer"
                          >
                            בחר את כולו
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <span className="text-[10px] text-slate-400">התחלה</span>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0, windowEndSec - 0.5)}
                          step={0.5}
                          value={windowStartSec}
                          onChange={(e) => setWindowStartSec(Number(e.target.value))}
                          className="studio-slider w-full"
                        />
                      </div>
                      <div className="space-y-1">
                        <span className="text-[10px] text-slate-400">סיום</span>
                        <input
                          type="range"
                          min={Math.min(sampleBuffer.duration, windowStartSec + 0.5)}
                          max={sampleBuffer.duration}
                          step={0.5}
                          value={windowEndSec}
                          onChange={(e) => setWindowEndSec(Number(e.target.value))}
                          className="studio-slider studio-slider-cyan w-full"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={playSampleSlice}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#272C37] bg-[#1A1E27] px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white cursor-pointer"
                  >
                    {playingAudioId === "sample" ? (
                      <Square className="h-3.5 w-3.5 text-amber-400" />
                    ) : (
                      <Play className="h-3.5 w-3.5 text-amber-400" />
                    )}
                    <span>{playingAudioId === "sample" ? "עצור דגימה" : "האזן לדגימה שנבחרה"}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Profile Name & Clone Action */}
            <div className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  שם לקול המשובט
                </label>
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="לדוגמה: הקול שלי — קריין ראשי"
                  className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] px-3.5 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                />
              </div>

              {cloneError && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                  {cloneError}
                </div>
              )}

              <button
                type="button"
                onClick={handleCloneVoice}
                disabled={isCloning || !sampleBuffer}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {isCloning
                    ? "מנתח את הקובץ המלא ומשבט קול..."
                    : "שבט קול מכל אורך הקובץ שנבחר"}
                </span>
              </button>
            </div>
          </div>

          {/* Saved Cloned Voices List */}
          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">הקולות המשובטים שלי</h2>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {clones.length} פרופילים
              </span>
            </div>

            {clones.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                עדיין אין קולות משובטים שמורים. העלה קובץ או בחר דוגמה מוכנה למעלה כדי ליצור את הקול הראשון שלך.
              </p>
            ) : (
              <div className="space-y-2.5">
                {clones.map((profile) => {
                  const isActive = activeClone?.id === profile.id;
                  return (
                    <div
                      key={profile.id}
                      onClick={() => setActiveCloneId(profile.id)}
                      className={`rounded-lg border p-3.5 transition-colors cursor-pointer ${
                        isActive
                          ? "border-sky-400 bg-sky-500/10"
                          : "border-[#272C37] bg-[#0F1115] hover:border-slate-500"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-white">
                              {profile.name}
                            </span>
                            {isActive && (
                              <CheckCircle2 className="h-4 w-4 text-sky-400" />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                            {profile.detectedGender} · {profile.detectedLanguage} · דגימה {profile.sampleDurationSec.toFixed(1)} שנ&apos; · התאמת גובה {profile.pitchSemitones >= 0 ? `+${profile.pitchSemitones}` : profile.pitchSemitones} חצאי-טון
                          </p>
                          <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                            {profile.hebrewSummary}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteClone(profile.id);
                          }}
                          aria-label="מחק פרופיל משובט"
                          className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Left Column (6 cols): Speak Text in Cloned Voice */}
        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">
                שלב 2: הקלד טקסט והקרא בקול המשובט
              </h2>
              {activeClone && (
                <span className="text-xs font-semibold text-sky-400">
                  פעיל: {activeClone.name}
                </span>
              )}
            </div>

            {!activeClone ? (
              <div className="rounded-lg border border-dashed border-[#272C37] bg-[#0F1115] p-10 text-center">
                <p className="text-sm font-medium text-slate-300">
                  בחר קול משובט או צור שיבוט מקובץ / דוגמה מוכנה בצד ימין
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  מיד לאחר השיבוט תוכל להקליד כאן כל משפט או פסקה ולשמוע אותם בקול המשובט
                </p>
              </div>
            ) : (
              <>
                <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3.5 text-xs text-slate-300 leading-relaxed">
                  <span className="font-semibold text-white">פרופיל קול מזוהה: </span>
                  {activeClone.hebrewSummary}
                  {activeClone.transcriptSnippet && (
                    <div className="mt-1.5 text-slate-400">
                      תוכן שזוהה בדגימה: &quot;{activeClone.transcriptSnippet}&quot;
                    </div>
                  )}
                </div>

                <textarea
                  rows={6}
                  value={speakText}
                  onChange={(e) => setSpeakText(e.target.value)}
                  placeholder="הקלד כאן את הטקסט שיוקרא בקול המשובט..."
                  className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] p-4 text-sm leading-relaxed text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />

                {speakError && (
                  <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                    {speakError}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleSpeakWithClone}
                  disabled={isSpeaking || !speakText.trim()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-sky-400 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-sky-300 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {isSpeaking
                      ? "מפיק דיבור בקול המשובט..."
                      : `הקרא את הטקסט בקול של ${activeClone.name}`}
                  </span>
                </button>

                {generatedAsset && (
                  <div className="rounded-lg border border-sky-400/40 bg-[#0F1115] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">
                        {generatedAsset.title}
                      </span>
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        {formatTimecode(generatedAsset.durationSec)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          playClonedAudioWithDsp(
                            generatedAsset.audioBase64,
                            generatedAsset.id,
                            activeClone.pitchSemitones,
                            {
                              low: activeClone.eqLowDb,
                              mid: activeClone.eqMidDb,
                              high: activeClone.eqHighDb,
                            }
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                      >
                        {playingAudioId === generatedAsset.id ? (
                          <Square className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {playingAudioId === generatedAsset.id ? "עצור נגינה" : "נגן קול משובט"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => downloadGenerated(generatedAsset)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#1A1E27] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#242935] cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>הורד WAV</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSendToEditor(generatedAsset, "voice")}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 cursor-pointer"
                      >
                        <Layers className="h-3.5 w-3.5" />
                        <span>לעורך האודיו</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSendToYemot(generatedAsset)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                      >
                        <PhoneOutgoing className="h-3.5 w-3.5" />
                        <span>העלה לימות המשיח</span>
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
