import {
  Copy,
  Download,
  HardDrive,
  Music,
  PhoneOutgoing,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { generateMelodyById, pickRandomMelodyNumber } from "../data/melodyCatalog";
import {
  AudioAsset,
  DEFAULT_EQ10,
  TimelineClip,
  TimelineProject,
  TrackFX,
  TrackId,
  VoiceEffectsConfig,
  VoicePersona,
} from "../types/studio";
import {
  buildTrackFXChain,
  computeAutoDuckingCurve,
  createImpulseResponse,
  decodeBase64ToAudioBuffer,
  decodeBlobToAudioBuffer,
  encodeAudioBufferToWav,
  extractWaveformPeaks,
  formatTimecode,
  gainToDbString,
  getAudioContext,
  renderMusicScoreToWav,
} from "../utils/audioEngine";
import AdvancedEffectsPanel from "./AdvancedEffectsPanel";
import AudioWordEditorPanel from "./AudioWordEditorPanel";
import GraphicEq10Panel from "./GraphicEq10Panel";

interface AudioEditorDAWProps {
  project: TimelineProject;
  onChangeProject: (next: TimelineProject) => void;
  assets: AudioAsset[];
  onAssetCreated: (asset: AudioAsset) => Promise<void>;
  onInsertAssetToTimeline: (asset: AudioAsset, trackId: TrackId) => void;
  defaultVoice: VoicePersona;
  defaultSpeed: number;
  defaultPitch: number;
  favoriteVoiceIds: Set<string>;
  onToggleFavoriteVoice: (voiceId: string) => void;
  onExportMix: () => void;
  onSendMixToYemot: () => void;
  onOpenBackup: () => void;
  isExporting: boolean;
}

const TRACK_META: Array<{
  id: TrackId;
  label: string;
  accentBar: string;
  waveColor: string;
}> = [
  {
    id: "voice",
    label: "ערוץ קריינות ודיבור",
    accentBar: "bg-amber-500/25 border-amber-400/70",
    waveColor: "bg-amber-400",
  },
  {
    id: "music",
    label: "שכבת מוזיקת רקע 1",
    accentBar: "bg-sky-500/20 border-sky-400/70",
    waveColor: "bg-sky-400",
  },
  {
    id: "sfx",
    label: "שכבת מוזיקה נוספת / אפקטים",
    accentBar: "bg-emerald-500/20 border-emerald-400/70",
    waveColor: "bg-emerald-400",
  },
];

export default function AudioEditorDAW({
  project,
  onChangeProject,
  assets,
  onAssetCreated,
  onInsertAssetToTimeline,
  defaultVoice,
  defaultSpeed,
  defaultPitch,
  favoriteVoiceIds,
  onToggleFavoriteVoice,
  onExportMix,
  onSendMixToYemot,
  onOpenBackup,
  isExporting,
}: AudioEditorDAWProps) {
  const [buffersMap, setBuffersMap] = useState<Map<string, AudioBuffer>>(new Map());
  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    project.clips[0]?.id || null
  );
  const [activeFxTrack, setActiveFxTrack] = useState<TrackId>("voice");
  const [pxPerSec, setPxPerSec] = useState<number>(38);
  const [playheadSec, setPlayheadSec] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [pickerTrack, setPickerTrack] = useState<TrackId | null>(null);
  const [draggingClip, setDraggingClip] = useState<{
    clipId: string;
    startX: number;
    initialStartTime: number;
  } | null>(null);

  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const rafRef = useRef<number | null>(null);
  const playStartCtxTimeRef = useRef<number>(0);
  const playOffsetRef = useRef<number>(0);

  // Decode assets needed for timeline clips
  useEffect(() => {
    let cancelled = false;
    const loadMissing = async () => {
      const missingIds = new Set(
        project.clips.map((c) => c.assetId).filter((id) => !buffersMap.has(id))
      );
      if (missingIds.size === 0) return;

      const nextMap = new Map(buffersMap);
      for (const id of missingIds) {
        const asset = assets.find((a) => a.id === id);
        if (!asset) continue;
        try {
          const buf = await decodeBase64ToAudioBuffer(asset.audioBase64);
          nextMap.set(id, buf);
        } catch {
          // ignore invalid decode
        }
      }
      if (!cancelled) {
        setBuffersMap(nextMap);
      }
    };
    loadMissing();
    return () => {
      cancelled = true;
    };
  }, [project.clips, assets, buffersMap]);

  const totalDuration = useMemo(() => {
    let maxEnd = 20;
    for (const clip of project.clips) {
      const rate = Math.pow(2, clip.pitchSemitones / 12);
      const activeLen = Math.max(0.1, (clip.sourceDuration - clip.trimStart - clip.trimEnd) / rate);
      maxEnd = Math.max(maxEnd, clip.startTime + activeLen + 2);
    }
    return maxEnd;
  }, [project.clips]);

  const duckingCurve = useMemo(() => {
    const voiceClips = project.clips.filter((c) => c.trackId === "voice");
    return computeAutoDuckingCurve(voiceClips, buffersMap, totalDuration, project.autoDucking);
  }, [project.clips, buffersMap, totalDuration, project.autoDucking]);

  const selectedClip = project.clips.find((c) => c.id === selectedClipId) || null;

  const stopTransport = () => {
    for (const s of activeSourcesRef.current) {
      try {
        s.stop();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current = [];
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsPlaying(false);
  };

  useEffect(() => {
    return () => {
      stopTransport();
    };
  }, []);

  const startTransport = async (fromSec = playheadSec) => {
    stopTransport();
    if (project.clips.length === 0) return;

    const ctx = getAudioContext();
    await ctx.resume();
    const impulse = createImpulseResponse(ctx, 1.5, 2.5);

    const masterGain = ctx.createGain();
    masterGain.gain.value = project.masterVolume;
    masterGain.connect(ctx.destination);

    const anySolo = Object.values(project.tracks).some((t) => t.solo);
    const trackNodes: Record<TrackId, { input: AudioNode; trackGain: GainNode }> = {
      voice: buildTrackFXChain(
        ctx,
        {
          ...project.tracks.voice,
          muted: project.tracks.voice.muted || (anySolo && !project.tracks.voice.solo),
        },
        masterGain,
        impulse
      ),
      music: buildTrackFXChain(
        ctx,
        {
          ...project.tracks.music,
          muted: project.tracks.music.muted || (anySolo && !project.tracks.music.solo),
        },
        masterGain,
        impulse
      ),
      sfx: buildTrackFXChain(
        ctx,
        {
          ...project.tracks.sfx,
          muted: project.tracks.sfx.muted || (anySolo && !project.tracks.sfx.solo),
        },
        masterGain,
        impulse
      ),
    };

    const now = ctx.currentTime + 0.03;

    // Schedule live auto-ducking automation
    if (
      project.autoDucking.enabled &&
      !project.tracks.music.muted &&
      !(anySolo && !project.tracks.music.solo)
    ) {
      const baseVol = project.tracks.music.volume;
      const gNode = trackNodes.music.trackGain.gain;
      gNode.setValueAtTime(baseVol, now);
      for (const pt of duckingCurve) {
        if (pt.time >= fromSec) {
          gNode.linearRampToValueAtTime(baseVol * pt.gainMultiplier, now + (pt.time - fromSec));
        }
      }
    }

    let maxScheduledEnd = fromSec;

    for (const clip of project.clips) {
      const buf = buffersMap.get(clip.assetId);
      if (!buf) continue;
      const trackPitch = project.tracks[clip.trackId]?.pitchSemitones ?? 0;
      const rate = Math.pow(2, Math.max(-12, Math.min(12, clip.pitchSemitones + trackPitch)) / 12);
      const activeSourceLen = Math.max(0.05, clip.sourceDuration - clip.trimStart - clip.trimEnd);
      const clipPlayLen = activeSourceLen / rate;
      const clipEnd = clip.startTime + clipPlayLen;
      if (clipEnd <= fromSec) continue;

      maxScheduledEnd = Math.max(maxScheduledEnd, clipEnd);

      const delayUntilStart = Math.max(0, clip.startTime - fromSec);
      const offsetIntoPlay = Math.max(0, fromSec - clip.startTime);
      const sourceOffset = clip.trimStart + offsetIntoPlay * rate;
      const remainingSourceDur = Math.max(0.02, activeSourceLen - offsetIntoPlay * rate);

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;

      const clipGain = ctx.createGain();
      const startAt = now + delayUntilStart;
      const remainingPlayDur = remainingSourceDur / rate;

      if (offsetIntoPlay < clip.fadeIn && clip.fadeIn > 0.02) {
        clipGain.gain.setValueAtTime(0.001, startAt);
        clipGain.gain.linearRampToValueAtTime(
          clip.clipGain,
          startAt + (clip.fadeIn - offsetIntoPlay)
        );
      } else {
        clipGain.gain.setValueAtTime(clip.clipGain, startAt);
      }

      if (clip.fadeOut > 0.02) {
        const fadeOutStartFromClip = clipPlayLen - clip.fadeOut;
        const fadeOutStartAt = now + Math.max(0, fadeOutStartFromClip - fromSec + clip.startTime);
        if (fadeOutStartAt < startAt + remainingPlayDur) {
          clipGain.gain.setValueAtTime(clip.clipGain, Math.max(startAt, fadeOutStartAt));
          clipGain.gain.linearRampToValueAtTime(0.0001, startAt + remainingPlayDur);
        }
      }

      src.connect(clipGain);
      clipGain.connect(trackNodes[clip.trackId].input);
      src.start(startAt, sourceOffset, remainingSourceDur);
      activeSourcesRef.current.push(src);
    }

    playStartCtxTimeRef.current = now;
    playOffsetRef.current = fromSec;
    setIsPlaying(true);

    const tick = () => {
      const elapsed = ctx.currentTime - playStartCtxTimeRef.current;
      const currentPos = playOffsetRef.current + Math.max(0, elapsed);
      setPlayheadSec(currentPos);
      if (currentPos >= maxScheduledEnd + 0.1) {
        stopTransport();
        setPlayheadSec(0);
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  // Drag clip repositioning (RTL aware: dragging left increases time in RTL or right? Wait: let's keep timeline left-to-right time axis with dir="ltr" inside the ruler/tracks so audio waveforms and time flow naturally left-to-right like every DAW!)
  useEffect(() => {
    if (!draggingClip) return;
    const onMove = (e: MouseEvent) => {
      const deltaPx = e.clientX - draggingClip.startX;
      const deltaSec = deltaPx / pxPerSec;
      const nextStart = Math.max(0, Number((draggingClip.initialStartTime + deltaSec).toFixed(2)));
      onChangeProject({
        ...project,
        clips: project.clips.map((c) =>
          c.id === draggingClip.clipId ? { ...c, startTime: nextStart } : c
        ),
      });
    };
    const onUp = () => setDraggingClip(null);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [draggingClip, pxPerSec, project, onChangeProject]);

  const updateClip = (clipId: string, patch: Partial<TimelineClip>) => {
    onChangeProject({
      ...project,
      clips: project.clips.map((c) => (c.id === clipId ? { ...c, ...patch } : c)),
    });
  };

  const updateTrackFX = (trackId: TrackId, patch: Partial<TrackFX>) => {
    onChangeProject({
      ...project,
      tracks: {
        ...project.tracks,
        [trackId]: { ...project.tracks[trackId], ...patch },
      },
    });
  };

  const handleSplitAtPlayhead = () => {
    // Prefer selectedClip if playhead falls inside it; otherwise find any clip under playhead
    const target =
      (selectedClip &&
      playheadSec > selectedClip.startTime + 0.08 &&
      playheadSec <
        selectedClip.startTime +
          (selectedClip.sourceDuration - selectedClip.trimStart - selectedClip.trimEnd) /
            Math.pow(2, selectedClip.pitchSemitones / 12) -
          0.08
        ? selectedClip
        : project.clips.find((c) => {
            const rate = Math.pow(2, c.pitchSemitones / 12);
            const len = (c.sourceDuration - c.trimStart - c.trimEnd) / rate;
            return playheadSec > c.startTime + 0.08 && playheadSec < c.startTime + len - 0.08;
          })) || null;

    if (!target) return;

    const rate = Math.pow(2, target.pitchSemitones / 12);
    const offsetPlay = playheadSec - target.startTime;
    const splitSourcePoint = target.trimStart + offsetPlay * rate;

    const leftClip: TimelineClip = {
      ...target,
      trimEnd: Math.max(0, target.sourceDuration - splitSourcePoint),
      fadeOut: Math.min(target.fadeOut, 0.05),
    };

    const rightClip: TimelineClip = {
      ...target,
      id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `${target.title} (חלק ב')`,
      startTime: playheadSec,
      trimStart: splitSourcePoint,
      fadeIn: 0.04,
    };

    onChangeProject({
      ...project,
      clips: project.clips.flatMap((c) => (c.id === target.id ? [leftClip, rightClip] : [c])),
    });
    setSelectedClipId(rightClip.id);
  };

  const handleDuplicateClip = (clip: TimelineClip) => {
    const rate = Math.pow(2, clip.pitchSemitones / 12);
    const len = (clip.sourceDuration - clip.trimStart - clip.trimEnd) / rate;
    const clone: TimelineClip = {
      ...clip,
      id: `clip-${Date.now()}`,
      startTime: Number((clip.startTime + len + 0.25).toFixed(2)),
    };
    onChangeProject({ ...project, clips: [...project.clips, clone] });
    setSelectedClipId(clone.id);
  };

  const handleDeleteClip = (clipId: string) => {
    onChangeProject({
      ...project,
      clips: project.clips.filter((c) => c.id !== clipId),
    });
    if (selectedClipId === clipId) setSelectedClipId(null);
  };

  const handleAddAssetToTrack = (asset: AudioAsset, trackId: TrackId) => {
    const trackClips = project.clips.filter((c) => c.trackId === trackId);
    let nextStart = 0;
    for (const c of trackClips) {
      const rate = Math.pow(2, c.pitchSemitones / 12);
      const len = (c.sourceDuration - c.trimStart - c.trimEnd) / rate;
      nextStart = Math.max(nextStart, c.startTime + len + 0.3);
    }

    const newClip: TimelineClip = {
      id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      assetId: asset.id,
      trackId,
      title: asset.title,
      startTime: trackId === "voice" ? Number(nextStart.toFixed(2)) : 0,
      sourceDuration: asset.durationSec,
      trimStart: 0,
      trimEnd: 0,
      fadeIn: trackId === "voice" ? 0.02 : 0.4,
      fadeOut: trackId === "voice" ? 0.05 : 0.8,
      clipGain: 1,
      pitchSemitones: asset.defaultPitchSemitones ?? 0,
    };

    onChangeProject({
      ...project,
      clips: [...project.clips, newClip],
    });
    setSelectedClipId(newClip.id);
    setPickerTrack(null);
  };

  const handleUploadDirectToTrack = async (file: File | undefined, trackId: TrackId) => {
    if (!file) return;
    const buffer = await decodeBlobToAudioBuffer(file);
    const peaks = extractWaveformPeaks(buffer, 140);
    const { wavBase64, durationSec } = encodeAudioBufferToWav(buffer);
    const asset: AudioAsset = {
      id: `ed-upl-${Date.now()}`,
      title: file.name.replace(/\.[^/.]+$/, ""),
      type: "uploaded",
      audioBase64: wavBase64,
      mimeType: "audio/wav",
      durationSec,
      peaks,
      createdAt: Date.now(),
      subtitle: "הועלה ישירות לעורך",
    };
    await onAssetCreated(asset);
    handleAddAssetToTrack(asset, trackId);
  };

  const applyBalancePreset = (voiceVol: number, musicVol: number, duckEnabled: boolean) => {
    onChangeProject({
      ...project,
      autoDucking: { ...project.autoDucking, enabled: duckEnabled },
      tracks: {
        ...project.tracks,
        voice: { ...project.tracks.voice, volume: voiceVol },
        music: { ...project.tracks.music, volume: musicVol },
      },
    });
  };

  const timelineWidthPx = Math.max(760, Math.ceil(totalDuration * pxPerSec));

  return (
    <div className="space-y-5">
      {/* Top Transport & Cutting Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#272C37] bg-[#161920] px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => (isPlaying ? stopTransport() : startTransport(playheadSec))}
            disabled={project.clips.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40 cursor-pointer"
          >
            {isPlaying ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlaying ? "עצור" : "נגן מיקס"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopTransport();
              setPlayheadSec(0);
            }}
            aria-label="חזור להתחלה"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#1D212B] px-3 py-2 text-xs font-medium text-slate-200 hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>התחלה</span>
          </button>

          <div className="rounded-lg border border-[#272C37] bg-[#0F1115] px-3.5 py-2 font-mono text-xs text-amber-400 tabular-nums">
            {formatTimecode(playheadSec)} / {formatTimecode(totalDuration)}
          </div>

          <button
            type="button"
            onClick={handleSplitAtPlayhead}
            disabled={project.clips.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 disabled:opacity-40 cursor-pointer"
          >
            <Scissors className="h-3.5 w-3.5" />
            <span>חתוך קליפ בסמן</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>זום ציר:</span>
            <input
              type="range"
              min={18}
              max={90}
              value={pxPerSec}
              onChange={(e) => setPxPerSec(Number(e.target.value))}
              className="studio-slider w-24"
            />
          </div>

          <button
            type="button"
            onClick={onOpenBackup}
            className="inline-flex items-center gap-2 rounded-lg border border-[#272C37] bg-[#1D212B] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-amber-500/50 hover:text-amber-300 transition-colors cursor-pointer"
          >
            <HardDrive className="h-3.5 w-3.5 text-amber-400" />
            <span>שמור / טען פרויקט</span>
          </button>

          <button
            type="button"
            onClick={onSendMixToYemot}
            disabled={isExporting || project.clips.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
          >
            <PhoneOutgoing className="h-3.5 w-3.5" />
            <span>שלח מיקס לימות המשיח</span>
          </button>

          <button
            type="button"
            onClick={onExportMix}
            disabled={isExporting || project.clips.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isExporting ? "מרנדר מיקס..." : "ייצא מיקס מלא (WAV)"}</span>
          </button>
        </div>
      </div>

      {/* Audio-to-Words Transcription, Word Editing & Voice/Speed Replacement Panel */}
      <AudioWordEditorPanel
        assets={assets}
        defaultVoice={defaultVoice}
        defaultSpeed={defaultSpeed}
        defaultPitch={defaultPitch}
        favoriteVoiceIds={favoriteVoiceIds}
        onToggleFavoriteVoice={onToggleFavoriteVoice}
        onCreateAndInsertAsset={async (asset) => {
          await onAssetCreated(asset);
          onInsertAssetToTimeline(asset, "voice");
        }}
      />

      {/* Voice vs Music Volume Balance + Auto-Ducking Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-xl border border-[#272C37] bg-[#161920] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">
              איזון עוצמות — קריינות מול מוזיקת רקע
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyBalancePreset(1.1, 0.32, true)}
                className="rounded-md border border-[#272C37] bg-[#0F1115] px-2.5 py-1 text-[11px] text-slate-300 hover:border-amber-500/60 hover:text-white cursor-pointer"
              >
                קריינות בולטת
              </button>
              <button
                type="button"
                onClick={() => applyBalancePreset(1.0, 0.5, true)}
                className="rounded-md border border-[#272C37] bg-[#0F1115] px-2.5 py-1 text-[11px] text-slate-300 hover:border-amber-500/60 hover:text-white cursor-pointer"
              >
                פודקאסט מאוזן
              </button>
              <button
                type="button"
                onClick={() => applyBalancePreset(0.95, 0.78, false)}
                className="rounded-md border border-[#272C37] bg-[#0F1115] px-2.5 py-1 text-[11px] text-slate-300 hover:border-amber-500/60 hover:text-white cursor-pointer"
              >
                מוזיקה מודגשת
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
            <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-amber-400">עוצמת קריינות</span>
                <span className="font-mono text-slate-300 tabular-nums">
                  {Math.round(project.tracks.voice.volume * 100)}% ({gainToDbString(project.tracks.voice.volume)})
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.02}
                value={project.tracks.voice.volume}
                onChange={(e) => updateTrackFX("voice", { volume: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>

            <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-sky-400">עוצמת מוזיקת רקע 1</span>
                <span className="font-mono text-slate-300 tabular-nums">
                  {Math.round(project.tracks.music.volume * 100)}% ({gainToDbString(project.tracks.music.volume)})
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.02}
                value={project.tracks.music.volume}
                onChange={(e) => updateTrackFX("music", { volume: Number(e.target.value) })}
                className="studio-slider studio-slider-cyan w-full"
              />
            </div>

            <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-emerald-400">עוצמת שכבה 2</span>
                <span className="font-mono text-slate-300 tabular-nums">
                  {Math.round(project.tracks.sfx.volume * 100)}% ({gainToDbString(project.tracks.sfx.volume)})
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.02}
                value={project.tracks.sfx.volume}
                onChange={(e) => updateTrackFX("sfx", { volume: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>
          </div>
        </div>

        {/* Auto-Ducking Control */}
        <div className="lg:col-span-5 rounded-xl border border-[#272C37] bg-[#161920] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-white">הנמכת מוזיקה אוטומטית בדיבור</h2>
              <p className="text-[11px] text-slate-400">
                מנמיך אוטומטית את מוזיקת הרקע בכל רגע שהקריין מדבר
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onChangeProject({
                  ...project,
                  autoDucking: {
                    ...project.autoDucking,
                    enabled: !project.autoDucking.enabled,
                  },
                })
              }
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                project.autoDucking.enabled
                  ? "bg-sky-400 text-slate-950"
                  : "border border-[#272C37] bg-[#0F1115] text-slate-400"
              }`}
            >
              {project.autoDucking.enabled ? "פעיל" : "כבוי"}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">עומק הנמכה</span>
                <span className="font-mono text-sky-400 tabular-nums">
                  {project.autoDucking.depthDb} dB
                </span>
              </div>
              <input
                type="range"
                min={-24}
                max={-3}
                step={1}
                value={project.autoDucking.depthDb}
                onChange={(e) =>
                  onChangeProject({
                    ...project,
                    autoDucking: {
                      ...project.autoDucking,
                      depthDb: Number(e.target.value),
                    },
                  })
                }
                className="studio-slider studio-slider-cyan w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">זמן חזרת מוזיקה</span>
                <span className="font-mono text-slate-300 tabular-nums">
                  {project.autoDucking.releaseMs}ms
                </span>
              </div>
              <input
                type="range"
                min={120}
                max={1200}
                step={40}
                value={project.autoDucking.releaseMs}
                onChange={(e) =>
                  onChangeProject({
                    ...project,
                    autoDucking: {
                      ...project.autoDucking,
                      releaseMs: Number(e.target.value),
                    },
                  })
                }
                className="studio-slider w-full"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Multi-Track Timeline Canvas */}
      <div className="rounded-xl border border-[#272C37] bg-[#161920] overflow-hidden">
        <div className="flex flex-col md:flex-row">
          {/* Track Headers Column (RTL right side) */}
          <div className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-l border-[#272C37] bg-[#12151B]">
            <div className="h-9 border-b border-[#272C37] px-3 flex items-center justify-between text-[11px] text-slate-400">
              <span>שכבות עריכה</span>
              <span className="font-mono tabular-nums">{project.clips.length} קליפים</span>
            </div>

            {TRACK_META.map((tm) => {
              const fx = project.tracks[tm.id];
              return (
                <div
                  key={tm.id}
                  className="h-28 border-b border-[#272C37] p-3 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white truncate">{tm.label}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateTrackFX(tm.id, { muted: !fx.muted })}
                        title={fx.muted ? "בטל השתקה" : "השתק ערוץ"}
                        className={`p-1 rounded text-[11px] cursor-pointer ${
                          fx.muted
                            ? "bg-rose-500/20 text-rose-400"
                            : "bg-[#1D212B] text-slate-400 hover:text-white"
                        }`}
                      >
                        {fx.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateTrackFX(tm.id, { solo: !fx.solo })}
                        title="סולו לערוץ"
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                          fx.solo
                            ? "bg-amber-500 text-slate-950"
                            : "bg-[#1D212B] text-slate-400 hover:text-white"
                        }`}
                      >
                        S
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPickerTrack(tm.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-[#272C37] bg-[#1A1E27] py-1.5 text-[11px] font-medium text-slate-200 hover:border-amber-500/60 hover:text-white cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      <span>הוסף מהספרייה</span>
                    </button>

                    {tm.id === "music" && (
                      <button
                        type="button"
                        title="הוסף מנגינה אקראית ממעל 9,999,999,999 מנגינות"
                        onClick={async () => {
                          const id = pickRandomMelodyNumber();
                          const meta = generateMelodyById(id);
                          const rendered = await renderMusicScoreToWav(
                            meta.score,
                            Math.max(20, Math.ceil(totalDuration))
                          );
                          const newAsset: AudioAsset = {
                            id: `daw-mel-${Date.now()}`,
                            title: meta.title,
                            type: "music",
                            audioBase64: rendered.wavBase64,
                            mimeType: "audio/wav",
                            durationSec: rendered.durationSec,
                            peaks: rendered.peaks,
                            createdAt: Date.now(),
                            subtitle: `${meta.styleLabel} · ${meta.bpm} BPM`,
                          };
                          await onAssetCreated(newAsset);
                          handleAddAssetToTrack(newAsset, "music");
                        }}
                        className="inline-flex items-center justify-center rounded-md border border-sky-400/40 bg-sky-500/15 px-2 py-1.5 text-sky-300 hover:bg-sky-500/25 cursor-pointer"
                      >
                        <Music className="h-3 w-3" />
                      </button>
                    )}

                    <label
                      title="העלה קובץ מהמחשב לערוץ"
                      className="inline-flex items-center justify-center rounded-md border border-[#272C37] bg-[#1A1E27] px-2 py-1.5 text-slate-300 hover:text-white cursor-pointer"
                    >
                      <Upload className="h-3 w-3" />
                      <input
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        onChange={(e) => handleUploadDirectToTrack(e.target.files?.[0], tm.id)}
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Scrollable LTR Audio Timeline (standard DAW left-to-right time progression) */}
          <div className="flex-1 overflow-x-auto bg-[#0F1115]" dir="ltr">
            <div className="relative" style={{ width: `${timelineWidthPx}px` }}>
              {/* Clickable Time Ruler */}
              <div
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const clickX = e.clientX - rect.left;
                  const nextTime = Math.max(0, Math.min(totalDuration, clickX / pxPerSec));
                  setPlayheadSec(nextTime);
                  if (isPlaying) {
                    startTransport(nextTime);
                  }
                }}
                className="relative h-9 border-b border-[#272C37] bg-[#13161D] cursor-pointer select-none"
              >
                {Array.from({ length: Math.ceil(totalDuration) + 1 }).map((_, sec) => {
                  if (sec % 2 !== 0 && pxPerSec < 32) return null;
                  return (
                    <div
                      key={sec}
                      style={{ left: `${sec * pxPerSec}px` }}
                      className="absolute top-0 bottom-0 border-l border-[#272C37]/80 pl-1 text-[10px] font-mono text-slate-500 tabular-nums flex items-center"
                    >
                      {sec}s
                    </div>
                  );
                })}
              </div>

              {/* Playhead Line */}
              <div
                style={{ left: `${playheadSec * pxPerSec}px` }}
                className="pointer-events-none absolute top-0 bottom-0 z-20 w-0.5 bg-amber-400"
              >
                <div className="h-2.5 w-2.5 -translate-x-1 rounded-full bg-amber-400" />
              </div>

              {/* 3 Track Lanes */}
              {TRACK_META.map((tm) => {
                const trackClips = project.clips.filter((c) => c.trackId === tm.id);
                return (
                  <div
                    key={tm.id}
                    className="relative h-28 border-b border-[#272C37] bg-[#0F1115]"
                  >
                    {/* Visual Auto-Ducking Curve Overlay on Music Track */}
                    {tm.id === "music" && project.autoDucking.enabled && duckingCurve.length > 1 && (
                      <svg
                        className="pointer-events-none absolute inset-0 z-10 h-full w-full"
                        viewBox={`0 0 ${totalDuration} 100`}
                        preserveAspectRatio="none"
                      >
                        <polyline
                          fill="none"
                          stroke="#38BDF8"
                          strokeWidth="1.5"
                          strokeOpacity="0.65"
                          vectorEffect="non-scaling-stroke"
                          points={duckingCurve
                            .map((pt) => `${pt.time},${(1 - pt.gainMultiplier) * 75 + 15}`)
                            .join(" ")}
                        />
                      </svg>
                    )}

                    {trackClips.length === 0 && (
                      <div
                        dir="rtl"
                        className="flex h-full items-center justify-center text-xs text-slate-600 pointer-events-none"
                      >
                        גרור לכאן או לחץ על &quot;הוסף מהספרייה&quot; להוספת {tm.label}
                      </div>
                    )}

                    {trackClips.map((clip) => {
                      const asset = assets.find((a) => a.id === clip.assetId);
                      const trackPitch = project.tracks[clip.trackId]?.pitchSemitones ?? 0;
                      const rate = Math.pow(
                        2,
                        Math.max(-12, Math.min(12, clip.pitchSemitones + trackPitch)) / 12
                      );
                      const activeSourceLen = Math.max(
                        0.1,
                        clip.sourceDuration - clip.trimStart - clip.trimEnd
                      );
                      const playLen = activeSourceLen / rate;
                      const widthPx = Math.max(24, playLen * pxPerSec);
                      const leftPx = clip.startTime * pxPerSec;
                      const isSelected = clip.id === selectedClipId;
                      const peaks = asset?.peaks || [0.4, 0.7, 0.5, 0.8, 0.3];

                      const startRatio = clip.trimStart / Math.max(0.1, clip.sourceDuration);
                      const endRatio =
                        (clip.sourceDuration - clip.trimEnd) / Math.max(0.1, clip.sourceDuration);
                      const startIdx = Math.floor(startRatio * peaks.length);
                      const endIdx = Math.max(startIdx + 1, Math.ceil(endRatio * peaks.length));
                      const visiblePeaks = peaks.slice(startIdx, endIdx);

                      return (
                        <div
                          key={clip.id}
                          style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            setSelectedClipId(clip.id);
                            setDraggingClip({
                              clipId: clip.id,
                              startX: e.clientX,
                              initialStartTime: clip.startTime,
                            });
                          }}
                          className={`absolute top-2.5 bottom-2.5 rounded-lg border px-2 py-1.5 flex flex-col justify-between cursor-grab active:cursor-grabbing select-none overflow-hidden transition-shadow ${
                            tm.accentBar
                          } ${isSelected ? "ring-2 ring-white/80 z-10" : "opacity-90"}`}
                        >
                          <div dir="rtl" className="flex items-center justify-between gap-1 text-[11px]">
                            <span className="font-semibold text-white truncate">{clip.title}</span>
                            <span className="font-mono text-[10px] text-slate-300 tabular-nums shrink-0">
                              {playLen.toFixed(1)}s
                            </span>
                          </div>

                          <div className="flex h-12 items-center gap-[1px] overflow-hidden">
                            {visiblePeaks.map((p, idx) => (
                              <div
                                key={idx}
                                className={`flex-1 rounded-full ${tm.waveColor}`}
                                style={{ height: `${Math.max(12, p * 100)}%`, opacity: 0.75 }}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Half: Selected Clip Cutter/Trimmer + Per-Track FX Rack */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Selected Clip Inspector: Cut, Trim, Fades, Pitch */}
        <div className="lg:col-span-6 rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">
              עריכת קליפ נבחר — חיתוך, קיצור, פייד וגובה צליל
            </h3>
            {selectedClip && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleDuplicateClip(selectedClip)}
                  title="שכפל קליפ"
                  className="p-1.5 rounded-md border border-[#272C37] bg-[#0F1115] text-slate-300 hover:text-white cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteClip(selectedClip.id)}
                  title="מחק קליפ"
                  className="p-1.5 rounded-md border border-[#272C37] bg-[#0F1115] text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {!selectedClip ? (
            <p className="py-6 text-center text-xs text-slate-500">
              לחץ על קליפ בציר הזמן כדי לחתוך התחלה/סיום, לשנות Fade In/Out, Pitch או למחוק.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2">
                <span className="font-semibold text-white truncate">{selectedClip.title}</span>
                <span className="font-mono text-amber-400 tabular-nums">
                  מיקום התחלה: {selectedClip.startTime.toFixed(2)}s
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">חיתוך מההתחלה</span>
                    <span className="font-mono text-slate-300 tabular-nums">
                      {selectedClip.trimStart.toFixed(2)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, selectedClip.sourceDuration - selectedClip.trimEnd - 0.2)}
                    step={0.05}
                    value={selectedClip.trimStart}
                    onChange={(e) => updateClip(selectedClip.id, { trimStart: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">חיתוך מהסיום</span>
                    <span className="font-mono text-slate-300 tabular-nums">
                      {selectedClip.trimEnd.toFixed(2)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, selectedClip.sourceDuration - selectedClip.trimStart - 0.2)}
                    step={0.05}
                    value={selectedClip.trimEnd}
                    onChange={(e) => updateClip(selectedClip.id, { trimEnd: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">כניסה הדרגתית</span>
                    <span className="font-mono text-sky-400 tabular-nums">
                      {selectedClip.fadeIn.toFixed(2)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={4}
                    step={0.05}
                    value={selectedClip.fadeIn}
                    onChange={(e) => updateClip(selectedClip.id, { fadeIn: Number(e.target.value) })}
                    className="studio-slider studio-slider-cyan w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">יציאה הדרגתית</span>
                    <span className="font-mono text-sky-400 tabular-nums">
                      {selectedClip.fadeOut.toFixed(2)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={5}
                    step={0.05}
                    value={selectedClip.fadeOut}
                    onChange={(e) => updateClip(selectedClip.id, { fadeOut: Number(e.target.value) })}
                    className="studio-slider studio-slider-cyan w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">גובה צליל ומהירות</span>
                    <span className="font-mono text-amber-400 tabular-nums">
                      {selectedClip.pitchSemitones >= 0
                        ? `+${selectedClip.pitchSemitones}`
                        : selectedClip.pitchSemitones}{" "}
                      חצאי-טון
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-6}
                    max={6}
                    step={0.5}
                    value={selectedClip.pitchSemitones}
                    onChange={(e) =>
                      updateClip(selectedClip.id, { pitchSemitones: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">עוצמת הקליפ הספציפי</span>
                    <span className="font-mono text-slate-300 tabular-nums">
                      {Math.round(selectedClip.clipGain * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={2}
                    step={0.05}
                    value={selectedClip.clipGain}
                    onChange={(e) => updateClip(selectedClip.id, { clipGain: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Pro Advanced FX Rack per Track (Reverb, Delay, Pitch Shift, EQ, Compressor, Presets) */}
        <div className="lg:col-span-6">
          <AdvancedEffectsPanel
            title="פאנל אפקטים מתקדם לערוץ (Reverb · Delay · Pitch Shift)"
            compact
            value={{
              pitchSemitones: project.tracks[activeFxTrack].pitchSemitones ?? 0,
              reverbMix: project.tracks[activeFxTrack].reverbMix,
              reverbDecaySec: project.tracks[activeFxTrack].reverbDecaySec ?? 1.6,
              delayMix: project.tracks[activeFxTrack].delayMix,
              delayTimeSec: project.tracks[activeFxTrack].delayTimeSec ?? 0.28,
              delayFeedback: project.tracks[activeFxTrack].delayFeedback ?? 0.28,
              eqLowDb: project.tracks[activeFxTrack].eqLowDb,
              eqMidDb: project.tracks[activeFxTrack].eqMidDb,
              eqHighDb: project.tracks[activeFxTrack].eqHighDb,
              compressorEnabled: project.tracks[activeFxTrack].compressorEnabled,
            }}
            onChange={(nextFx: VoiceEffectsConfig) =>
              updateTrackFX(activeFxTrack, {
                pitchSemitones: nextFx.pitchSemitones,
                reverbMix: nextFx.reverbMix,
                reverbDecaySec: nextFx.reverbDecaySec,
                delayMix: nextFx.delayMix,
                delayTimeSec: nextFx.delayTimeSec,
                delayFeedback: nextFx.delayFeedback,
                eqLowDb: nextFx.eqLowDb,
                eqMidDb: nextFx.eqMidDb,
                eqHighDb: nextFx.eqHighDb,
                compressorEnabled: nextFx.compressorEnabled,
              })
            }
            headerRight={
              <div className="flex items-center gap-1 rounded-lg border border-[#272C37] bg-[#0F1115] p-0.5">
                {TRACK_META.map((tm) => (
                  <button
                    key={tm.id}
                    type="button"
                    onClick={() => setActiveFxTrack(tm.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer ${
                      activeFxTrack === tm.id
                        ? "bg-amber-500 text-slate-950 font-bold"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {tm.id === "voice" ? "קריינות" : tm.id === "music" ? "מוזיקה 1" : "שכבה 2"}
                  </button>
                ))}
              </div>
            }
          />
        </div>
      </div>

      {/* 10-Band Advanced Graphic EQ per Track */}
      <GraphicEq10Panel
        activeTrack={activeFxTrack}
        onSelectTrack={setActiveFxTrack}
        values={project.tracks[activeFxTrack].eq10 ?? DEFAULT_EQ10}
        onChangeValues={(nextEq10) => updateTrackFX(activeFxTrack, { eq10: nextEq10 })}
      />

      {/* Asset Picker Modal for Adding to Any Layer */}
      {pickerTrack && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                בחר שמע להוספה אל {TRACK_META.find((t) => t.id === pickerTrack)?.label}
              </h3>
              <button
                type="button"
                onClick={() => setPickerTrack(null)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                סגור
              </button>
            </div>

            {assets.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                אין עדיין קבצי שמע בספרייה. צור קריינות, שיר רקע או העלה קובץ אודיו מהמחשב.
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-2">
                {assets.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => handleAddAssetToTrack(asset, pickerTrack)}
                    className="w-full flex items-center justify-between rounded-lg border border-[#272C37] bg-[#0F1115] px-3.5 py-2.5 text-right hover:border-amber-500 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{asset.title}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                        {formatTimecode(asset.durationSec)} {asset.subtitle ? `· ${asset.subtitle}` : ""}
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-amber-400 shrink-0 mr-2">
                      + הוסף
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
