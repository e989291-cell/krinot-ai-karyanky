export type StudioTab = "voiceover" | "clone" | "music" | "editor" | "yemot";

export type BaseGeminiVoice = "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";

export interface VoicePersona {
  id: string;
  voiceNumber: number;
  displayName: string;
  baseVoice: BaseGeminiVoice;
  genderLabel: string;
  languageId: string;
  languageLabel: string;
  archetypeId: string;
  archetypeLabel: string;
  emotionId: string;
  emotionLabel: string;
  ageId: string;
  ageLabel: string;
  paceId: string;
  paceLabel: string;
  stylePrompt: string;
  pitchOffset: number;
}

export interface VoiceFilterState {
  search: string;
  languageId: string;
  archetypeId: string;
  emotionId: string;
  ageId: string;
  genderFilter: "all" | "male" | "female";
  onlyFavorites: boolean;
}

export interface ClonedVoiceProfile {
  id: string;
  name: string;
  createdAt: number;
  sampleDurationSec: number;
  sampleAudioBase64: string;
  sampleMimeType: string;
  recommendedVoiceName: BaseGeminiVoice;
  detectedGender: string;
  detectedLanguage: string;
  pitchSemitones: number;
  speakingRate: number;
  eqLowDb: number;
  eqMidDb: number;
  eqHighDb: number;
  hebrewSummary: string;
  stylePrompt: string;
  transcriptSnippet: string;
}

export type AudioAssetType =
  | "voiceover"
  | "cloned_voiceover"
  | "dialogue"
  | "music"
  | "uploaded";

export interface AudioAsset {
  id: string;
  title: string;
  type: AudioAssetType;
  audioBase64: string;
  mimeType: string;
  durationSec: number;
  peaks: number[];
  createdAt: number;
  subtitle?: string;
  lyrics?: string;
  defaultPitchSemitones?: number;
  defaultEq?: { low: number; mid: number; high: number };
}

export type TrackId = "voice" | "music" | "sfx";

export interface TimelineClip {
  id: string;
  assetId: string;
  trackId: TrackId;
  title: string;
  startTime: number; // position on timeline (seconds)
  sourceDuration: number; // full source duration (seconds)
  trimStart: number; // cut from start (seconds)
  trimEnd: number; // cut from end (seconds) — active length = sourceDuration - trimStart - trimEnd
  fadeIn: number; // seconds
  fadeOut: number; // seconds
  clipGain: number; // 0 to 2.0
  pitchSemitones: number; // -6 to +6
}

export interface TrackFX {
  volume: number; // 0 to 1.5
  muted: boolean;
  solo: boolean;
  eqLowDb: number; // -12 to +12
  eqMidDb: number; // -12 to +12
  eqHighDb: number; // -12 to +12
  reverbMix: number; // 0 to 0.8
  delayMix: number; // 0 to 0.6
  compressorEnabled: boolean;
}

export interface AutoDuckingConfig {
  enabled: boolean;
  depthDb: number; // -24 to -3
  attackMs: number; // 30 to 400
  releaseMs: number; // 120 to 1200
}

export interface TimelineProject {
  id: string;
  clips: TimelineClip[];
  tracks: Record<TrackId, TrackFX>;
  autoDucking: AutoDuckingConfig;
  masterVolume: number;
}

export interface MusicScore {
  title: string;
  bpm: number;
  padPatch: string;
  leadPatch: string;
  bassPatch: string;
  chordProgression: Array<{
    midiNotes: number[];
    bassNote: number;
  }>;
  melodyPattern: Array<{
    step: number;
    midiNote: number;
    durationSteps: number;
    velocity: number;
  }>;
  drumPattern: {
    kick: number[];
    snare: number[];
    hihat: number[];
  };
  hebrewLyrics: string;
}
