import { AudioAsset, ClonedVoiceProfile, TimelineProject, TrackFX, TrackId } from "../types/studio";
import { DEFAULT_PROJECT } from "./storage";

export const BACKUP_FORMAT = "krinky-project-backup" as const;
export const BACKUP_VERSION = 1 as const;

export interface ProjectBackupData {
  format: typeof BACKUP_FORMAT;
  version: number;
  projectName: string;
  savedAt: string;
  selectedVoiceId?: string;
  favoriteVoiceIds: string[];
  project: TimelineProject;
  assets: AudioAsset[];
  clones: ClonedVoiceProfile[];
}

export interface BackupSelectionOptions {
  includeAssets: boolean;
  includeClones: boolean;
  includeFavorites: boolean;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function sanitizeBackupFilename(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[^\u0590-\u05FFa-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || "פרויקט_קרינקי";
}

export function buildProjectBackupBlob(input: {
  projectName: string;
  project: TimelineProject;
  assets: AudioAsset[];
  clones: ClonedVoiceProfile[];
  favoriteVoiceIds: string[];
  selectedVoiceId: string;
  options: BackupSelectionOptions;
}): { blob: Blob; backup: ProjectBackupData; byteSize: number } {
  const safeName = input.projectName.trim() || "פרויקט קרינקי";

  // Keep any asset referenced by timeline clips even if includeAssets is toggled off,
  // unless user explicitly excluded assets (we warn in UI if clips reference assets).
  const assetsToSave = input.options.includeAssets ? input.assets : [];
  const clonesToSave = input.options.includeClones ? input.clones : [];
  const favsToSave = input.options.includeFavorites ? input.favoriteVoiceIds : [];

  const backup: ProjectBackupData = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    projectName: safeName,
    savedAt: new Date().toISOString(),
    selectedVoiceId: input.selectedVoiceId,
    favoriteVoiceIds: favsToSave,
    project: input.project,
    assets: assetsToSave,
    clones: clonesToSave,
  };

  const json = JSON.stringify(backup);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  return { blob, backup, byteSize: blob.size };
}

export function triggerBackupDownload(blob: Blob, projectName: string): string {
  const datePart = new Date().toISOString().slice(0, 10);
  const fileName = `${sanitizeBackupFilename(projectName)}_${datePart}.krinky.json`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
  return fileName;
}

function isObject(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function normalizeTrackFx(raw: unknown, fallback: TrackFX): TrackFX {
  if (!isObject(raw)) return { ...fallback };
  return {
    volume: typeof raw.volume === "number" ? raw.volume : fallback.volume,
    muted: Boolean(raw.muted),
    solo: Boolean(raw.solo),
    eqLowDb: typeof raw.eqLowDb === "number" ? raw.eqLowDb : fallback.eqLowDb,
    eqMidDb: typeof raw.eqMidDb === "number" ? raw.eqMidDb : fallback.eqMidDb,
    eqHighDb: typeof raw.eqHighDb === "number" ? raw.eqHighDb : fallback.eqHighDb,
    reverbMix: typeof raw.reverbMix === "number" ? raw.reverbMix : fallback.reverbMix,
    reverbDecaySec:
      typeof raw.reverbDecaySec === "number" ? raw.reverbDecaySec : fallback.reverbDecaySec,
    delayMix: typeof raw.delayMix === "number" ? raw.delayMix : fallback.delayMix,
    delayTimeSec:
      typeof raw.delayTimeSec === "number" ? raw.delayTimeSec : fallback.delayTimeSec,
    delayFeedback:
      typeof raw.delayFeedback === "number" ? raw.delayFeedback : fallback.delayFeedback,
    pitchSemitones:
      typeof raw.pitchSemitones === "number" ? raw.pitchSemitones : fallback.pitchSemitones,
    compressorEnabled:
      typeof raw.compressorEnabled === "boolean"
        ? raw.compressorEnabled
        : fallback.compressorEnabled,
  };
}

function isValidTrackId(id: unknown): id is TrackId {
  return id === "voice" || id === "music" || id === "sfx";
}

function isValidAsset(val: unknown): val is AudioAsset {
  return (
    isObject(val) &&
    typeof val.id === "string" &&
    typeof val.title === "string" &&
    typeof val.audioBase64 === "string" &&
    typeof val.mimeType === "string" &&
    typeof val.durationSec === "number" &&
    Array.isArray(val.peaks) &&
    typeof val.createdAt === "number"
  );
}

function isValidClone(val: unknown): val is ClonedVoiceProfile {
  return (
    isObject(val) &&
    typeof val.id === "string" &&
    typeof val.name === "string" &&
    typeof val.sampleAudioBase64 === "string" &&
    typeof val.recommendedVoiceName === "string" &&
    typeof val.stylePrompt === "string"
  );
}

export function parseAndValidateBackup(rawText: string): ProjectBackupData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("הקובץ אינו קובץ JSON תקין. ודא שבחרת קובץ גיבוי של קרינקי.");
  }

  if (!isObject(parsed)) {
    throw new Error("מבנה קובץ הגיבוי אינו תקין.");
  }

  if (parsed.format !== BACKUP_FORMAT) {
    throw new Error("זהו אינו קובץ גיבוי תקני של אולפן קרינקי (.krinky.json).");
  }

  if (!isObject(parsed.project)) {
    throw new Error("קובץ הגיבוי חסר את נתוני הפרויקט וציר הזמן.");
  }

  const rawProj = parsed.project;
  const rawTracks = isObject(rawProj.tracks) ? rawProj.tracks : {};
  const rawDuck = isObject(rawProj.autoDucking) ? rawProj.autoDucking : {};

  const clips = Array.isArray(rawProj.clips)
    ? rawProj.clips.filter(
        (c): c is TimelineProject["clips"][number] =>
          isObject(c) &&
          typeof c.id === "string" &&
          typeof c.assetId === "string" &&
          isValidTrackId(c.trackId) &&
          typeof c.startTime === "number" &&
          typeof c.sourceDuration === "number"
      )
    : [];

  const normalizedProject: TimelineProject = {
    id: typeof rawProj.id === "string" ? rawProj.id : DEFAULT_PROJECT.id,
    clips: clips.map((c) => ({
      ...c,
      title: typeof c.title === "string" ? c.title : "קליפ שמע",
      trimStart: typeof c.trimStart === "number" ? Math.max(0, c.trimStart) : 0,
      trimEnd: typeof c.trimEnd === "number" ? Math.max(0, c.trimEnd) : 0,
      fadeIn: typeof c.fadeIn === "number" ? Math.max(0, c.fadeIn) : 0,
      fadeOut: typeof c.fadeOut === "number" ? Math.max(0, c.fadeOut) : 0,
      clipGain: typeof c.clipGain === "number" ? c.clipGain : 1,
      pitchSemitones: typeof c.pitchSemitones === "number" ? c.pitchSemitones : 0,
    })),
    masterVolume:
      typeof rawProj.masterVolume === "number"
        ? rawProj.masterVolume
        : DEFAULT_PROJECT.masterVolume,
    autoDucking: {
      enabled:
        typeof rawDuck.enabled === "boolean"
          ? rawDuck.enabled
          : DEFAULT_PROJECT.autoDucking.enabled,
      depthDb:
        typeof rawDuck.depthDb === "number"
          ? rawDuck.depthDb
          : DEFAULT_PROJECT.autoDucking.depthDb,
      attackMs:
        typeof rawDuck.attackMs === "number"
          ? rawDuck.attackMs
          : DEFAULT_PROJECT.autoDucking.attackMs,
      releaseMs:
        typeof rawDuck.releaseMs === "number"
          ? rawDuck.releaseMs
          : DEFAULT_PROJECT.autoDucking.releaseMs,
    },
    tracks: {
      voice: normalizeTrackFx(rawTracks.voice, DEFAULT_PROJECT.tracks.voice),
      music: normalizeTrackFx(rawTracks.music, DEFAULT_PROJECT.tracks.music),
      sfx: normalizeTrackFx(rawTracks.sfx, DEFAULT_PROJECT.tracks.sfx),
    },
  };

  const assets = Array.isArray(parsed.assets) ? parsed.assets.filter(isValidAsset) : [];
  const clones = Array.isArray(parsed.clones) ? parsed.clones.filter(isValidClone) : [];
  const favoriteVoiceIds = Array.isArray(parsed.favoriteVoiceIds)
    ? parsed.favoriteVoiceIds.filter((v): v is string => typeof v === "string")
    : [];

  return {
    format: BACKUP_FORMAT,
    version: typeof parsed.version === "number" ? parsed.version : BACKUP_VERSION,
    projectName:
      typeof parsed.projectName === "string" && parsed.projectName.trim()
        ? parsed.projectName.trim()
        : "פרויקט משוחזר",
    savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : new Date().toISOString(),
    selectedVoiceId:
      typeof parsed.selectedVoiceId === "string" ? parsed.selectedVoiceId : undefined,
    favoriteVoiceIds,
    project: normalizedProject,
    assets,
    clones,
  };
}
