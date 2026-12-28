import { useCallback, useEffect, useState } from "react";
import AIHubStudio from "./components/AIHubStudio";
import ApiKeyGuideModal, { ApiKeySlotStatus } from "./components/ApiKeyGuideModal";
import AudioEditorDAW from "./components/AudioEditorDAW";
import AudioQualityModal from "./components/AudioQualityModal";
import MusicStudio from "./components/MusicStudio";
import NarratorsCatalogStudio from "./components/NarratorsCatalogStudio";
import PodcastStudio from "./components/PodcastStudio";
import ProjectBackupModal, { RestoreMode } from "./components/ProjectBackupModal";
import StoriesStudio from "./components/StoriesStudio";
import TopBar from "./components/TopBar";
import UserSettingsModal from "./components/UserSettingsModal";
import VoiceCloneStudio from "./components/VoiceCloneStudio";
import VoiceLibraryModal from "./components/VoiceLibraryModal";
import VoiceoverStudio from "./components/VoiceoverStudio";
import YemotUploadStudio from "./components/YemotUploadStudio";
import { getFeaturedHebrewVoices, getVoiceById } from "./data/voiceMatrix";
import {
  AudioAsset,
  ClonedVoiceProfile,
  COLOR_FLOW_STAGES,
  DailyQuotaUsage,
  DEFAULT_USER_SETTINGS,
  LIGHT_THEMES,
  QuotaKind,
  StudioTab,
  TimelineClip,
  TimelineProject,
  TrackId,
  UserSettings,
  VoicePersona,
} from "./types/studio";
import {
  decodeBase64ToAudioBuffer,
  extractWaveformPeaks,
  renderTimelineMixToWav,
} from "./utils/audioEngine";
import { ProjectBackupData } from "./utils/projectBackup";
import {
  canConsumeQuota,
  getEffectiveLimit,
  getRemainingQuota,
  incrementQuotaUsage,
  loadDailyUsage,
} from "./utils/quotaManager";
import {
  bulkSaveAssets,
  bulkSaveClones,
  DEFAULT_PROJECT,
  deleteCloneById,
  getAllAssets,
  getAllClones,
  getMetaValue,
  replaceAllAssets,
  replaceAllClones,
  saveAsset,
  saveClone,
  setMetaValue,
} from "./utils/storage";

const DEFAULT_MALE_VOICE = getFeaturedHebrewVoices()[0];

export default function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>("voiceover");
  const [selectedVoice, setSelectedVoice] = useState<VoicePersona>(DEFAULT_MALE_VOICE);
  const [isTopVoicePickerOpen, setIsTopVoicePickerOpen] = useState(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isApiKeyGuideOpen, setIsApiKeyGuideOpen] = useState(false);
  const [userSettings, setUserSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const [quotaUsage, setQuotaUsage] = useState<DailyQuotaUsage>(() => loadDailyUsage());
  const [projectName, setProjectName] = useState("פרויקט קרינקי");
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

  const [flowStageIndex, setFlowStageIndex] = useState(0);

  useEffect(() => {
    const mode = userSettings.colorFlowEnabled
      ? "dark"
      : LIGHT_THEMES.has(userSettings.theme)
        ? "light"
        : "dark";
    const stageId = COLOR_FLOW_STAGES[flowStageIndex % COLOR_FLOW_STAGES.length].id;
    document.documentElement.setAttribute("data-theme", userSettings.theme);
    document.documentElement.setAttribute("data-theme-mode", mode);
    document.documentElement.setAttribute(
      "data-color-flow",
      userSettings.colorFlowEnabled ? "on" : "off"
    );
    document.documentElement.setAttribute("data-flow-speed", userSettings.colorFlowSpeed || "normal");
    document.documentElement.setAttribute("data-flow-theme", stageId);
  }, [userSettings.theme, userSettings.colorFlowEnabled, userSettings.colorFlowSpeed, flowStageIndex]);

  useEffect(() => {
    if (!userSettings.colorFlowEnabled) return;
    const intervalMs =
      userSettings.colorFlowSpeed === "fast"
        ? 4000
        : userSettings.colorFlowSpeed === "slow"
          ? 12000
          : 7000;
    const timer = window.setInterval(() => {
      setFlowStageIndex((prev) => (prev + 1) % COLOR_FLOW_STAGES.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [userSettings.colorFlowEnabled, userSettings.colorFlowSpeed]);

  const [supportingKeysCount, setSupportingKeysCount] = useState(1);
  const [maxAllowedMultiplier, setMaxAllowedMultiplier] = useState(1);
  const [keySlots, setKeySlots] = useState<ApiKeySlotStatus[]>([]);
  const [extraKeysCount, setExtraKeysCount] = useState(0);
  const [isCheckingKeys, setIsCheckingKeys] = useState(false);

  const refreshKeysStatus = useCallback(async () => {
    setIsCheckingKeys(true);
    try {
      const res = await fetch("/api/quota/keys-status");
      if (!res.ok) return;
      const data = await res.json();
      const count = Math.max(0, Number(data.supportingKeysCount) || 0);
      const maxMult = Math.max(1, Math.min(10, Number(data.maxAllowedMultiplier) || 1));
      setSupportingKeysCount(count);
      setMaxAllowedMultiplier(maxMult);
      if (Array.isArray(data.slots)) {
        setKeySlots(data.slots);
      }
      setExtraKeysCount(Math.max(0, Number(data.extraKeysCount) || 0));
    } catch {
      // keep safe default of 1
    } finally {
      setIsCheckingKeys(false);
    }
  }, []);

  useEffect(() => {
    refreshKeysStatus();
  }, [refreshKeysStatus]);

  const effectiveQuotaMultiplier = Math.max(
    1,
    Math.min(userSettings.quotaMultiplier || 1, maxAllowedMultiplier)
  );

  const handleConsumeQuota = useCallback(
    (kind: QuotaKind): boolean => {
      if (!canConsumeQuota(quotaUsage, kind, effectiveQuotaMultiplier)) {
        return false;
      }
      const next = incrementQuotaUsage(quotaUsage, kind);
      setQuotaUsage(next);
      return true;
    },
    [quotaUsage, effectiveQuotaMultiplier]
  );

  useEffect(() => {
    let mounted = true;
    const hydrate = async () => {
      try {
        const [loadedAssets, loadedClones, favList, savedProject, savedName, savedSettings] =
          await Promise.all([
            getAllAssets(),
            getAllClones(),
            getMetaValue<string[]>("favoriteVoices", []),
            getMetaValue<TimelineProject>("timelineProject", DEFAULT_PROJECT),
            getMetaValue<string>("projectName", "פרויקט קרינקי"),
            getMetaValue<UserSettings>("userSettings", DEFAULT_USER_SETTINGS),
          ]);
        if (!mounted) return;
        setAssets(loadedAssets);
        setClones(loadedClones);
        setFavoriteVoiceIds(new Set(favList));
        setProject(savedProject);
        if (savedName && savedName.trim()) {
          setProjectName(savedName);
        }
        const mergedSettings: UserSettings = { ...DEFAULT_USER_SETTINGS, ...(savedSettings || {}) };
        setUserSettings(mergedSettings);
        const defaultVoiceMatch = getVoiceById(mergedSettings.defaultVoiceId);
        if (defaultVoiceMatch) {
          setSelectedVoice(defaultVoiceMatch);
        }
        if (mergedSettings.defaultStartupTab) {
          setActiveTab(mergedSettings.defaultStartupTab);
        }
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

  const handleChangeProjectName = useCallback((name: string) => {
    setProjectName(name);
    setMetaValue("projectName", name).catch(() => {});
  }, []);

  const handleChangeUserSettings = useCallback((next: UserSettings) => {
    setUserSettings(next);
    setMetaValue("userSettings", next).catch(() => {});
    const resolved = getVoiceById(next.defaultVoiceId);
    if (resolved) {
      setSelectedVoice(resolved);
    }
  }, []);

  const defaultVoicePersona = getVoiceById(userSettings.defaultVoiceId) || selectedVoice;

  const handleRestoreBackup = useCallback(
    async (backup: ProjectBackupData, mode: RestoreMode) => {
      if (mode === "replace") {
        await Promise.all([
          replaceAllAssets(backup.assets),
          replaceAllClones(backup.clones),
          setMetaValue("timelineProject", backup.project),
          setMetaValue("favoriteVoices", backup.favoriteVoiceIds),
          setMetaValue("projectName", backup.projectName),
        ]);

        setAssets([...backup.assets].sort((a, b) => b.createdAt - a.createdAt));
        setClones([...backup.clones].sort((a, b) => b.createdAt - a.createdAt));
        setProject(backup.project);
        setFavoriteVoiceIds(new Set(backup.favoriteVoiceIds));
        setProjectName(backup.projectName);

        if (backup.selectedVoiceId) {
          const match = getFeaturedHebrewVoices().find((v) => v.id === backup.selectedVoiceId);
          if (match) setSelectedVoice(match);
        }

        setActiveTab("editor");
        showToast(`הפרויקט "${backup.projectName}" שוחזר בהצלחה`);
        return;
      }

      // Merge mode: combine assets, clones, favorite voices, and append non-duplicate clips
      const mergedAssetsMap = new Map(assets.map((a) => [a.id, a]));
      for (const a of backup.assets) {
        mergedAssetsMap.set(a.id, a);
      }
      const mergedAssets = Array.from(mergedAssetsMap.values()).sort(
        (a, b) => b.createdAt - a.createdAt
      );

      const mergedClonesMap = new Map(clones.map((c) => [c.id, c]));
      for (const c of backup.clones) {
        mergedClonesMap.set(c.id, c);
      }
      const mergedClones = Array.from(mergedClonesMap.values()).sort(
        (a, b) => b.createdAt - a.createdAt
      );

      const mergedFavs = Array.from(
        new Set([...Array.from(favoriteVoiceIds), ...backup.favoriteVoiceIds])
      );

      const existingClipIds = new Set(project.clips.map((c) => c.id));
      const incomingClips = backup.project.clips.filter((c) => !existingClipIds.has(c.id));
      const nextProject: TimelineProject =
        incomingClips.length > 0
          ? { ...project, clips: [...project.clips, ...incomingClips] }
          : project;

      await Promise.all([
        bulkSaveAssets(backup.assets),
        bulkSaveClones(backup.clones),
        setMetaValue("favoriteVoices", mergedFavs),
        incomingClips.length > 0 ? setMetaValue("timelineProject", nextProject) : Promise.resolve(),
      ]);

      setAssets(mergedAssets);
      setClones(mergedClones);
      setFavoriteVoiceIds(new Set(mergedFavs));
      if (incomingClips.length > 0) {
        setProject(nextProject);
      }
      showToast(`נתוני הגיבוי "${backup.projectName}" מוזגו בהצלחה`);
    },
    [assets, clones, favoriteVoiceIds, project, showToast]
  );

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

  const handleSendToEditor = useCallback(
    (asset: AudioAsset, targetTrack: TrackId) => {
      if (userSettings.autoEnhanceBeforeEditor) {
        setPendingEditorTransfer({ asset, targetTrack });
      } else {
        commitAssetToEditor(asset, targetTrack);
      }
    },
    [userSettings.autoEnhanceBeforeEditor, commitAssetToEditor]
  );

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

  const currentFlowStage = COLOR_FLOW_STAGES[flowStageIndex % COLOR_FLOW_STAGES.length];

  return (
    <div
      dir="rtl"
      data-theme={userSettings.theme}
      data-theme-mode={
        userSettings.colorFlowEnabled
          ? "dark"
          : LIGHT_THEMES.has(userSettings.theme)
            ? "light"
            : "dark"
      }
      data-color-flow={userSettings.colorFlowEnabled ? "on" : "off"}
      data-flow-speed={userSettings.colorFlowSpeed || "normal"}
      data-flow-theme={currentFlowStage.id}
      className="min-h-screen studio-shell flex flex-col"
    >
      {/* Flowing downward color curtain backdrop (purple -> green -> blue -> amber -> rose -> teal) */}
      <div className="studio-color-flow-backdrop" aria-hidden="true">
        <div className="studio-flow-curtain" />
        <div className="studio-flow-ribbon" />
      </div>

      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        selectedVoice={selectedVoice}
        onOpenVoicePicker={() => setIsTopVoicePickerOpen(true)}
        onOpenSettings={() => setIsSettingsModalOpen(true)}
        theme={userSettings.theme}
        onChangeTheme={(theme) => {
          handleChangeUserSettings({ ...userSettings, theme, colorFlowEnabled: false });
        }}
        colorFlowEnabled={userSettings.colorFlowEnabled}
        colorFlowSpeed={userSettings.colorFlowSpeed}
        flowStageIndex={flowStageIndex}
        onToggleColorFlow={(enabled) => {
          handleChangeUserSettings({ ...userSettings, colorFlowEnabled: enabled });
        }}
        onChangeFlowSpeed={(colorFlowSpeed) => {
          handleChangeUserSettings({ ...userSettings, colorFlowSpeed });
        }}
        onSelectFlowStage={(idx) => setFlowStageIndex(idx % COLOR_FLOW_STAGES.length)}
        onNextFlowColor={() => setFlowStageIndex((prev) => (prev + 1) % COLOR_FLOW_STAGES.length)}
        quotaUsage={quotaUsage}
        quotaMultiplier={effectiveQuotaMultiplier}
        maxAllowedMultiplier={maxAllowedMultiplier}
        supportingKeysCount={supportingKeysCount}
        isCheckingKeys={isCheckingKeys}
        onRefreshKeysStatus={refreshKeysStatus}
        onOpenApiKeyGuide={() => setIsApiKeyGuideOpen(true)}
        onChangeQuotaMultiplier={(next) => {
          const clamped = Math.max(1, Math.min(next, maxAllowedMultiplier));
          if (next > maxAllowedMultiplier) {
            setIsApiKeyGuideOpen(true);
            return;
          }
          handleChangeUserSettings({ ...userSettings, quotaMultiplier: clamped });
        }}
      />

      <main className="relative z-10 mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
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
                remainingQuota={getRemainingQuota(quotaUsage, "voiceover", effectiveQuotaMultiplier)}
                dailyLimit={getEffectiveLimit("voiceover", effectiveQuotaMultiplier)}
                onConsumeQuota={() => handleConsumeQuota("voiceover")}
                onOpenBackup={() => setIsBackupModalOpen(true)}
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
                remainingQuota={getRemainingQuota(quotaUsage, "podcast", effectiveQuotaMultiplier)}
                dailyLimit={getEffectiveLimit("podcast", effectiveQuotaMultiplier)}
                onConsumeQuota={() => handleConsumeQuota("podcast")}
                onOpenBackup={() => setIsBackupModalOpen(true)}
              />
            )}

            {activeTab === "stories" && (
              <StoriesStudio
                selectedVoice={selectedVoice}
                onSelectVoice={setSelectedVoice}
                defaultSpeed={userSettings.defaultSpeed}
                assets={assets}
                favoriteVoiceIds={favoriteVoiceIds}
                onToggleFavoriteVoice={handleToggleFavoriteVoice}
                onAssetCreated={handleAssetCreated}
                onSendToEditor={handleSendToEditor}
                onSendToYemot={handleSendToYemot}
                remainingQuota={getRemainingQuota(quotaUsage, "story", effectiveQuotaMultiplier)}
                dailyLimit={getEffectiveLimit("story", effectiveQuotaMultiplier)}
                onConsumeQuota={() => handleConsumeQuota("story")}
                onOpenBackup={() => setIsBackupModalOpen(true)}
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
                remainingQuota={getRemainingQuota(quotaUsage, "music", effectiveQuotaMultiplier)}
                dailyLimit={getEffectiveLimit("music", effectiveQuotaMultiplier)}
                onConsumeQuota={() => handleConsumeQuota("music")}
                onOpenBackup={() => setIsBackupModalOpen(true)}
              />
            )}

            {activeTab === "editor" && (
              <AudioEditorDAW
                project={project}
                onChangeProject={handleChangeProject}
                assets={assets}
                onAssetCreated={handleAssetCreated}
                onInsertAssetToTimeline={commitAssetToEditor}
                defaultVoice={defaultVoicePersona}
                defaultSpeed={userSettings.defaultSpeed}
                defaultPitch={userSettings.defaultPitchSemitones}
                favoriteVoiceIds={favoriteVoiceIds}
                onToggleFavoriteVoice={handleToggleFavoriteVoice}
                onExportMix={handleExportMix}
                onSendMixToYemot={handleSendMixToYemot}
                onOpenBackup={() => setIsBackupModalOpen(true)}
                isExporting={isExporting}
              />
            )}

            {activeTab === "narrators" && (
              <NarratorsCatalogStudio
                selectedVoice={selectedVoice}
                defaultVoiceId={userSettings.defaultVoiceId}
                previewSpeed={userSettings.defaultSpeed}
                favoriteIds={favoriteVoiceIds}
                onToggleFavorite={handleToggleFavoriteVoice}
                onSelectVoiceForWork={(voice) => {
                  setSelectedVoice(voice);
                  setActiveTab("voiceover");
                  showToast(`נבחר הקריין "${voice.displayName}" (${voice.tierLabel})`);
                }}
                onSetDefaultVoice={(voice) => {
                  handleChangeUserSettings({ ...userSettings, defaultVoiceId: voice.id });
                  showToast(`"${voice.displayName}" הוגדר כקריין ברירת המחדל שלך`);
                }}
                onOpenYemotUpload={() => setActiveTab("yemot")}
              />
            )}

            {activeTab === "ai_hub" && <AIHubStudio assets={assets} />}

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

      {/* Local Project Backup & Restore Modal */}
      <ProjectBackupModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
        projectName={projectName}
        onChangeProjectName={handleChangeProjectName}
        project={project}
        assets={assets}
        clones={clones}
        favoriteVoiceIds={favoriteVoiceIds}
        selectedVoiceId={selectedVoice.id}
        onRestoreBackup={handleRestoreBackup}
      />

      {/* Personal Studio Settings Modal */}
      <UserSettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        settings={userSettings}
        onChangeSettings={handleChangeUserSettings}
        defaultVoice={defaultVoicePersona}
        onSelectDefaultVoice={(voice) => {
          handleChangeUserSettings({ ...userSettings, defaultVoiceId: voice.id });
          showToast(`"${voice.displayName}" נשמר כקריין ברירת המחדל`);
        }}
        favoriteVoiceIds={favoriteVoiceIds}
        onToggleFavoriteVoice={handleToggleFavoriteVoice}
        onOpenBackup={() => setIsBackupModalOpen(true)}
        quotaUsage={quotaUsage}
        effectiveQuotaMultiplier={effectiveQuotaMultiplier}
        maxAllowedMultiplier={maxAllowedMultiplier}
        supportingKeysCount={supportingKeysCount}
        isCheckingKeys={isCheckingKeys}
        onRefreshKeysStatus={refreshKeysStatus}
        onOpenApiKeyGuide={() => setIsApiKeyGuideOpen(true)}
        onChangeQuotaMultiplier={(next) => {
          const clamped = Math.max(1, Math.min(next, maxAllowedMultiplier));
          if (next > maxAllowedMultiplier) {
            setIsSettingsModalOpen(false);
            setIsApiKeyGuideOpen(true);
            return;
          }
          handleChangeUserSettings({ ...userSettings, quotaMultiplier: clamped });
        }}
      />

      {/* Unified API Key Creation Guide & Server Slot Status Modal */}
      <ApiKeyGuideModal
        isOpen={isApiKeyGuideOpen}
        onClose={() => setIsApiKeyGuideOpen(false)}
        supportingKeysCount={supportingKeysCount}
        maxAllowedMultiplier={maxAllowedMultiplier}
        slots={keySlots}
        extraKeysCount={extraKeysCount}
        isCheckingKeys={isCheckingKeys}
        onRefreshKeysStatus={refreshKeysStatus}
      />

      {/* Global Top-Bar Voice Picker Modal (10,000 Male Voices) */}
      <VoiceLibraryModal
        isOpen={isTopVoicePickerOpen}
        onClose={() => setIsTopVoicePickerOpen(false)}
        selectedVoiceId={selectedVoice.id}
        onSelectVoice={(voice) => {
          setSelectedVoice(voice);
          showToast(`נבחר הקול: ${voice.displayName} (${voice.tierLabel} · #${voice.voiceNumber})`);
        }}
        favoriteIds={favoriteVoiceIds}
        onToggleFavorite={handleToggleFavoriteVoice}
        previewSpeed={userSettings.defaultSpeed}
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
