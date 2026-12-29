export type StudioTab =
  | "voiceover"
  | "podcast"
  | "clone"
  | "music"
  | "stories"
  | "editor"
  | "narrators"
  | "ai_hub"
  | "yemot";

export type BaseGeminiVoice = "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";

export type VoiceTierId = "basic" | "pro" | "studio" | "ultra";

export type VoiceUseCaseId =
  | "commercial"
  | "news"
  | "podcast"
  | "story"
  | "ivr"
  | "dramatic"
  | "youth";

export type StudioThemeId =
  | "royal-sapphire"
  | "emerald-studio"
  | "sunset-plum"
  | "obsidian-gold"
  | "sky-pearl"
  | "sunset-light"
  | "aurora-light";

export const LIGHT_THEMES = new Set<StudioThemeId>([
  "sky-pearl",
  "sunset-light",
  "aurora-light",
]);

export type QuotaKind = "voiceover" | "podcast" | "music" | "story";

export interface DailyQuotaUsage {
  date: string; // YYYY-MM-DD
  counts: Record<QuotaKind, number>;
}

export type ColorFlowSpeed = "slow" | "normal" | "fast";

export interface ColorFlowStage {
  id: string;
  label: string;
  swatch: string;
  secondary: string;
}

export const COLOR_FLOW_STAGES: ColorFlowStage[] = [
  { id: "flow-purple", label: "סגול", swatch: "#7C3AED", secondary: "#C084FC" },
  { id: "flow-emerald", label: "ירוק", swatch: "#10B981", secondary: "#6EE7B7" },
  { id: "flow-sapphire", label: "כחול", swatch: "#2563EB", secondary: "#60A5FA" },
  { id: "flow-amber", label: "כתום זהב", swatch: "#F59E0B", secondary: "#FCD34D" },
  { id: "flow-rose", label: "ורוד", swatch: "#EC4899", secondary: "#F9A8D4" },
  { id: "flow-teal", label: "טורקיז", swatch: "#06B6D4", secondary: "#67E8F9" },
];

export interface UserSettings {
  defaultVoiceId: string;
  defaultSpeed: number; // 0.6 to 1.8
  defaultPitchSemitones: number; // -6 to +6
  defaultStartupTab: StudioTab;
  theme: StudioThemeId;
  colorFlowEnabled: boolean;
  colorFlowSpeed: ColorFlowSpeed;
  autoEnhanceBeforeEditor: boolean;
  defaultAutoDucking: boolean;
  defaultMusicVolume: number; // 0.05 to 1.0
  defaultExpressionIntensity: "subtle" | "balanced" | "expressive";
  defaultExportProfile: "studio-wav" | "yemot-ivr";
  showQuickTips: boolean;
  quotaMultiplier: number; // 1 = 20/5/5/5, 2 = 40/10/10/10, etc.
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  defaultVoiceId: "deep-baritone-he-il-ivr-confident-adult",
  defaultSpeed: 1.0,
  defaultPitchSemitones: 0,
  defaultStartupTab: "voiceover",
  theme: "royal-sapphire",
  colorFlowEnabled: true,
  colorFlowSpeed: "normal",
  autoEnhanceBeforeEditor: true,
  defaultAutoDucking: true,
  defaultMusicVolume: 0.28,
  defaultExpressionIntensity: "balanced",
  defaultExportProfile: "studio-wav",
  showQuickTips: true,
  quotaMultiplier: 1,
};

export const EQ10_FREQUENCIES = [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;
export const EQ10_LABELS = ["31", "63", "125", "250", "500", "1K", "2K", "4K", "8K", "16K"] as const;
export const DEFAULT_EQ10: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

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
  tierId: VoiceTierId;
  tierLabel: string;
  useCaseId: VoiceUseCaseId;
  useCaseLabel: string;
  bestForSummary: string;
  stylePrompt: string;
  pitchOffset: number;
}

export interface VoiceFilterState {
  search: string;
  languageId: string;
  archetypeId: string;
  emotionId: string;
  ageId: string;
  tierId: "all" | VoiceTierId;
  useCaseId: "all" | VoiceUseCaseId;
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
  | "story"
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
  eq10?: number[]; // 10-band graphic EQ gains (-12 to +12 dB)
  reverbMix: number; // 0 to 0.85
  reverbDecaySec?: number; // 0.4 to 4.0
  reverbRoomSize?: number; // 0.1 to 1.0
  reverbWetDry?: number; // 0 to 1.0
  reverbPreDelayMs?: number; // 0 to 120
  reverbDampingHz?: number; // 1200 to 12000
  delayMix: number; // 0 to 0.7
  delayTimeSec?: number; // 0.08 to 0.75
  delayFeedback?: number; // 0.05 to 0.7
  pitchSemitones?: number; // -12 to +12
  compressorEnabled: boolean;
}

export interface VoiceEffectsConfig {
  pitchSemitones: number; // -12 to +12
  reverbMix: number; // 0 to 0.85
  reverbDecaySec: number; // 0.4 to 4.0
  reverbRoomSize?: number; // 0.1 to 1.0
  reverbWetDry?: number; // 0 to 1.0
  reverbPreDelayMs?: number; // 0 to 120
  reverbDampingHz?: number; // 1200 to 12000
  delayMix: number; // 0 to 0.7
  delayTimeSec: number; // 0.08 to 0.75
  delayFeedback: number; // 0.05 to 0.7
  eqLowDb: number; // -12 to +12
  eqMidDb: number; // -12 to +12
  eqHighDb: number; // -12 to +12
  compressorEnabled: boolean;
}

export const DEFAULT_VOICE_EFFECTS: VoiceEffectsConfig = {
  pitchSemitones: 0,
  reverbMix: 0,
  reverbDecaySec: 1.6,
  delayMix: 0,
  delayTimeSec: 0.28,
  delayFeedback: 0.28,
  eqLowDb: 0,
  eqMidDb: 0,
  eqHighDb: 0,
  compressorEnabled: true,
};

export interface VoiceEffectPreset {
  id: string;
  label: string;
  fx: VoiceEffectsConfig;
}

export const VOICE_EFFECT_PRESETS: VoiceEffectPreset[] = [
  {
    id: "clean",
    label: "נקי / אולפן",
    fx: { ...DEFAULT_VOICE_EFFECTS },
  },
  {
    id: "radio",
    label: "רדיו חם ומודגש",
    fx: {
      pitchSemitones: -0.5,
      reverbMix: 0.08,
      reverbDecaySec: 1.0,
      delayMix: 0,
      delayTimeSec: 0.24,
      delayFeedback: 0.2,
      eqLowDb: 4,
      eqMidDb: 2,
      eqHighDb: 3,
      compressorEnabled: true,
    },
  },
  {
    id: "hall",
    label: "אולם קונצרטים (Reverb)",
    fx: {
      pitchSemitones: 0,
      reverbMix: 0.45,
      reverbDecaySec: 2.8,
      delayMix: 0.08,
      delayTimeSec: 0.22,
      delayFeedback: 0.2,
      eqLowDb: 1,
      eqMidDb: 0,
      eqHighDb: 2,
      compressorEnabled: true,
    },
  },
  {
    id: "echo",
    label: "אקו דרמטי (Delay)",
    fx: {
      pitchSemitones: 0,
      reverbMix: 0.2,
      reverbDecaySec: 1.8,
      delayMix: 0.38,
      delayTimeSec: 0.36,
      delayFeedback: 0.45,
      eqLowDb: 2,
      eqMidDb: 1,
      eqHighDb: 2,
      compressorEnabled: true,
    },
  },
  {
    id: "deep-bass",
    label: "בס עמוק (-3 Pitch)",
    fx: {
      pitchSemitones: -3,
      reverbMix: 0.16,
      reverbDecaySec: 1.6,
      delayMix: 0,
      delayTimeSec: 0.28,
      delayFeedback: 0.25,
      eqLowDb: 5,
      eqMidDb: 1,
      eqHighDb: 1,
      compressorEnabled: true,
    },
  },
  {
    id: "bright-high",
    label: "אנרגטי גבוה (+3 Pitch)",
    fx: {
      pitchSemitones: 3,
      reverbMix: 0.12,
      reverbDecaySec: 1.2,
      delayMix: 0.1,
      delayTimeSec: 0.2,
      delayFeedback: 0.22,
      eqLowDb: -1,
      eqMidDb: 2,
      eqHighDb: 4,
      compressorEnabled: true,
    },
  },
];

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
