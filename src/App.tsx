import { useCallback, useEffect, useState } from "react";
import AudioEditorDAW from "./components/AudioEditorDAW";
import AudioQualityModal from "./components/AudioQualityModal";
import MusicStudio from "./components/MusicStudio";
import PodcastStudio from "./components/PodcastStudio";
import TopBar from "./components/TopBar";
import VoiceCloneStudio from "./components/VoiceCloneStudio";
import VoiceLibraryModal from "./components/VoiceLibraryModal";
import VoiceoverStudio from "./components/VoiceoverStudio";
import YemotUploadStudio from "./components/YemotUploadStudio";
import { getFeaturedHebrewVoices } from "./data/voiceMatrix";
import {
  AudioAsset,
  ClonedVoiceProfile,
  StudioTab,
  TimelineClip,
  TimelineProject,
  TrackId,
  VoicePersona,
} from "./types/studio";
import {
  decodeBase64ToAudioBuffer,
  extractWaveformPeaks,
  renderTimelineMixToWav,
} from "./utils/audioEngine";
import {
  DEFAULT_PROJECT,
  deleteCloneById,
  getAllAssets,
  getAllClones,
  getMetaValue,
  saveAsset,
  saveClone,
  setMetaValue,
} from "./utils/storage";

const DEFAULT_MALE_VOICE = getFeaturedHebrewVoices()[0];

export default function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>("voiceover");
  const [selectedVoice, setSelectedVoice] = useState<VoicePersona>(DEFAULT_MALE_VOICE);
  const [isTopVoicePickerOpen, setIsTopVoicePickerOpen] = useState(false);
  const [yemotSelectedAssetId, setYemotSelectedAssetId] = useState<string | null>(null);
  const [pendingEditorTransfer, setPendingEditorTransfer] = useState<{
    asset: AudioAsset;
    targetTrack: TrackId;
  } | null>(null);

  const [assets, setAssets] = useState<AudioAsset[]>([]);
  const [clones, setClones] = useState<ClonedVoiceProfile[]>([]);
  const [favoriteVoiceIds, setFavoriteVoiceIds] = useState<Set<string>>(new Set());
  const [project, setProject] = useState<TimelineProject>(DEFAULT_PROJECT);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  useEffect(() => {
    let mounted = true;
    const hydrate = async () => {
      try {
        const [loadedAssets, loadedClones, favList, savedProject] = await Promise.all([
          getAllAssets(),
          getAllClones(),
          getMetaValue<string[]>("favoriteVoices", []),
          getMetaValue<TimelineProject>("timelineProject", DEFAULT_PROJECT),
        ]);
        if (!mounted) return;
        setAssets(loadedAssets);
        setClones(loadedClones);
        setFavoriteVoiceIds(new Set(favList));
        setProject(savedProject);
      } finally {
        if (mounted) setIsHydrated(true);
      }
    };
    hydrate();
    return () => {
      mounted = false;
    };
  }, []);

  const handleChangeProject = useCallback((next: TimelineProject) => {
    setProject(next);
    setMetaValue("timelineProject", next).catch(() => {});
  }, []);

  const handleAssetCreated = useCallback(async (asset: AudioAsset) => {
    await saveAsset(asset);
    setAssets((prev) => [asset, ...prev.filter((a) => a.id !== asset.id)]);
  }, []);

  const handleSaveClone = useCallback(
    async (profile: ClonedVoiceProfile) => {
      await saveClone(profile);
      setClones((prev) => [profile, ...prev.filter((c) => c.id !== profile.id)]);
      showToast(`הקול "${profile.name}" שובט ונשמר בהצלחה`);
    },
    [showToast]
  );

  const handleDeleteClone = useCallback(async (id: string) => {
    await deleteCloneById(id);
    setClones((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const handleToggleFavoriteVoice = useCallback((voiceId: string) => {
    setFavoriteVoiceIds((prev) => {
      const next = new Set(prev);
      if (next.has(voiceId)) {
        next.delete(voiceId);
      } else {
        next.add(voiceId);
      }
      setMetaValue("favoriteVoices", Array.from(next)).catch(() => {});
      return next;
    });
  }, []);

  const commitAssetToEditor = useCallback(
    (asset: AudioAsset, targetTrack: TrackId) => {
      setProject((prev) => {
        const trackClips = prev.clips.filter((c) => c.trackId === targetTrack);
        let nextStart = 0;
        for (const c of trackClips) {
          const rate = Math.pow(2, c.pitchSemitones / 12);
          const len = (c.sourceDuration - c.trimStart - c.trimEnd) / rate;
          nextStart = Math.max(nextStart, c.startTime + len + 0.3);
        }

        const clip: TimelineClip = {
          id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          assetId: asset.id,
          trackId: targetTrack,
          title: asset.title,
          startTime: targetTrack === "voice" ? Number(nextStart.toFixed(2)) : 0,
          sourceDuration: asset.durationSec,
          trimStart: 0,
          trimEnd: 0,
          fadeIn: targetTrack === "voice" ? 0.02 : 0.4,
          fadeOut: targetTrack === "voice" ? 0.05 : 0.8,
          clipGain: 1,
          pitchSemitones: asset.defaultPitchSemitones ?? 0,
        };

        const nextProject: TimelineProject = {
          ...prev,
          clips: [...prev.clips, clip],
          tracks: asset.defaultEq
            ? {
                ...prev.tracks,
                [targetTrack]: {
                  ...prev.tracks[targetTrack],
                  eqLowDb: asset.defaultEq.low,
                  eqMidDb: asset.defaultEq.mid,
                  eqHighDb: asset.defaultEq.high,
                },
              }
            : prev.tracks,
        };
        setMetaValue("timelineProject", nextProject).catch(() => {});
        return nextProject;
      });
      setActiveTab("editor");
      showToast(`"${asset.title}" נוסף לעורך האודיו`);
    },
    [showToast]
  );

  const handleSendToEditor = useCallback((asset: AudioAsset, targetTrack: TrackId) => {
    setPendingEditorTransfer({ asset, targetTrack });
  }, []);

  const handleSendToYemot = useCallback(
    (asset: AudioAsset) => {
      setYemotSelectedAssetId(asset.id);
      setActiveTab("yemot");
      showToast(`"${asset.title}" מוכן להעלאה למערכת ימות המשיח`);
    },
    [showToast]
  );

  const renderEditorMixAsAsset = useCallback(async (): Promise<AudioAsset | null> => {
    if (project.clips.length === 0) {
      return null;
    }

    const assetsMap = new Map(assets.map((a) => [a.id, a]));
    const buffersMap = new Map<string, AudioBuffer>();
    for (const clip of project.clips) {
      if (!buffersMap.has(clip.assetId)) {
        const asset = assetsMap.get(clip.assetId);
        if (asset) {
          buffersMap.set(clip.assetId, await decodeBase64ToAudioBuffer(asset.audioBase64));
        }
      }
    }

    const { wavBase64, durationSec } = await renderTimelineMixToWav(
      project,
      assetsMap,
      buffersMap
    );
    const decodedMix = await decodeBase64ToAudioBuffer(wavBase64);
    const peaks = extractWaveformPeaks(decodedMix, 120);

    const mixAsset: AudioAsset = {
      id: `daw-mix-${Date.now()}`,
      title: `מיקס מלא מעורך האודיו (${project.clips.length} שכבות)`,
      type: "voiceover",
      audioBase64: wavBase64,
      mimeType: "audio/wav",
      durationSec,
      peaks,
      createdAt: Date.now(),
      subtitle: "מיקס רב-ערוצי מהעורך",
    };

    await handleAssetCreated(mixAsset);
    return mixAsset;
  }, [project, assets, handleAssetCreated]);

  const handleSendMixToYemot = useCallback(async () => {
    if (project.clips.length === 0) {
      showToast("יש להוסיף לפחות קליפ אחד לעורך האודיו לפני השליחה.");
      return;
    }

    setIsExporting(true);
    try {
      const mixAsset = await renderEditorMixAsAsset();
      if (mixAsset) {
        handleSendToYemot(mixAsset);
      }
    } catch {
      showToast("אירעה שגיאה ברינדור המיקס. ודא שכל הקליפים תקינים.");
    } finally {
      setIsExporting(false);
    }
  }, [project.clips.length, renderEditorMixAsAsset, handleSendToYemot, showToast]);

  const handleExportMix = useCallback(async () => {
    if (project.clips.length === 0) {
      setActiveTab("editor");
      showToast("יש להוסיף לפחות קליפ אחד לעורך האודיו לפני הייצוא.");
      return;
    }

    setIsExporting(true);
    try {
      const assetsMap = new Map(assets.map((a) => [a.id, a]));
      const buffersMap = new Map<string, AudioBuffer>();
      for (const clip of project.clips) {
        if (!buffersMap.has(clip.assetId)) {
          const asset = assetsMap.get(clip.assetId);
          if (asset) {
            buffersMap.set(clip.assetId, await decodeBase64ToAudioBuffer(asset.audioBase64));
          }
        }
      }
      const { wavBlob } = await renderTimelineMixToWav(project, assetsMap, buffersMap);
      const url = URL.createObjectURL(wavBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `קרינקי_מיקס_${new Date().toISOString().slice(0, 10)}.wav`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("המיקס המלא יוצא והורד בהצלחה");
    } catch {
      showToast("אירעה שגיאה ברינדור המיקס. ודא שכל הקליפים תקינים.");
    } finally {
      setIsExporting(false);
    }
  }, [project, assets, showToast]);

  return (
    <div dir="rtl" className="min-h-screen bg-[#0F1115] text-[#F1F5F9] flex flex-col">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        selectedVoice={selectedVoice}
        onOpenVoicePicker={() => setIsTopVoicePickerOpen(true)}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {!isHydrated ? (
          <div className="space-y-4 py-8">
            <div className="h-10 w-64 animate-pulse rounded-lg bg-[#161920]" />
            <div className="h-72 w-full animate-pulse rounded-xl bg-[#161920]" />
          </div>
        ) : (
          <>
            {activeTab === "voiceover" && (
              <VoiceoverStudio
                selectedVoice={selectedVoice}
                onSelectVoice={setSelectedVoice}
                clones={clones}
                assets={assets}
                favoriteVoiceIds={favoriteVoiceIds}
                onToggleFavoriteVoice={handleToggleFavoriteVoice}
                onAssetCreated={handleAssetCreated}
                onSendToEditor={handleSendToEditor}
                onSendToYemot={handleSendToYemot}
                onGoToClone={() => setActiveTab("clone")}
                onGoToMusic={() => setActiveTab("music")}
              />
            )}

            {activeTab === "podcast" && (
              <PodcastStudio
                assets={assets}
                favoriteVoiceIds={favoriteVoiceIds}
                onToggleFavoriteVoice={handleToggleFavoriteVoice}
                onAssetCreated={handleAssetCreated}
                onSendToEditor={handleSendToEditor}
                onSendToYemot={handleSendToYemot}
              />
            )}

            {activeTab === "clone" && (
              <VoiceCloneStudio
                clones={clones}
                onSaveClone={handleSaveClone}
                onDeleteClone={handleDeleteClone}
                onAssetCreated={handleAssetCreated}
                onSendToEditor={handleSendToEditor}
                onSendToYemot={handleSendToYemot}
              />
            )}

            {activeTab === "music" && (
              <MusicStudio
                assets={assets}
                onAssetCreated={handleAssetCreated}
                onSendToEditor={handleSendToEditor}
                onSendToYemot={handleSendToYemot}
              />
            )}

            {activeTab === "editor" && (
              <AudioEditorDAW
                project={project}
                onChangeProject={handleChangeProject}
                assets={assets}
                onAssetCreated={handleAssetCreated}
                onExportMix={handleExportMix}
                onSendMixToYemot={handleSendMixToYemot}
                isExporting={isExporting}
              />
            )}

            {activeTab === "yemot" && (
              <YemotUploadStudio
                assets={assets}
                initialAssetId={yemotSelectedAssetId}
                selectedVoice={selectedVoice}
                onOpenVoicePicker={() => setIsTopVoicePickerOpen(true)}
                onAssetCreated={handleAssetCreated}
                hasEditorMix={project.clips.length > 0}
                onRenderEditorMixAsset={renderEditorMixAsAsset}
              />
            )}
          </>
        )}
      </main>

      {/* Pre-Export Audio Quality Check & Automatic Sound Enhancer Modal */}
      <AudioQualityModal
        isOpen={pendingEditorTransfer !== null}
        asset={pendingEditorTransfer?.asset || null}
        targetTrack={pendingEditorTransfer?.targetTrack || "voice"}
        onClose={() => setPendingEditorTransfer(null)}
        onProceedOriginal={(asset, targetTrack) => {
          commitAssetToEditor(asset, targetTrack);
        }}
        onProceedEnhanced={async (enhancedAsset, targetTrack) => {
          await handleAssetCreated(enhancedAsset);
          commitAssetToEditor(enhancedAsset, targetTrack);
        }}
      />

      {/* Global Top-Bar Voice Picker Modal (10,000 Male Voices) */}
      <VoiceLibraryModal
        isOpen={isTopVoicePickerOpen}
        onClose={() => setIsTopVoicePickerOpen(false)}
        selectedVoiceId={selectedVoice.id}
        onSelectVoice={(voice) => {
          setSelectedVoice(voice);
          showToast(`נבחר הקול: ${voice.displayName} (#${voice.voiceNumber})`);
        }}
        favoriteIds={favoriteVoiceIds}
        onToggleFavorite={handleToggleFavoriteVoice}
      />

      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-5 left-5 z-50 rounded-lg border border-amber-500/40 bg-[#161920] px-4 py-2.5 text-xs font-semibold text-amber-300 shadow-lg"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
