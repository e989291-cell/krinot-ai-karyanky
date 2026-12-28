import { AudioAsset, MusicScore } from "../types/studio";
import { renderMusicScoreToWav } from "../utils/audioEngine";

export type LoopCategoryId =
  | "all"
  | "corporate"
  | "commercial"
  | "calm"
  | "podcast"
  | "cinematic"
  | "ivr";

export interface MusicLoopCategory {
  id: LoopCategoryId;
  label: string;
  accentHex: string;
}

export const LOOP_CATEGORIES: MusicLoopCategory[] = [
  { id: "all", label: "הכל", accentHex: "#38BDF8" },
  { id: "corporate", label: "עסקי ותדמית", accentHex: "#3B82F6" },
  { id: "commercial", label: "פרסומות ואנרגיה", accentHex: "#F59E0B" },
  { id: "calm", label: "רגוע ומרגש", accentHex: "#10B981" },
  { id: "podcast", label: "פודקאסט ושיחה", accentHex: "#A855F7" },
  { id: "cinematic", label: "דרמטי וקולנועי", accentHex: "#EC4899" },
  { id: "ivr", label: "המתנה ומרכזייה", accentHex: "#06B6D4" },
];

export interface MusicLoopPreset {
  id: string;
  title: string;
  subtitle: string;
  category: Exclude<LoopCategoryId, "all">;
  bpm: number;
  bars: number;
  accentHex: string;
  score: MusicScore;
}

const SILENT_16 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

export const PRESET_MUSIC_LOOPS: MusicLoopPreset[] = [
  {
    id: "corp-clean",
    title: "פתיח תאגידי נקי",
    subtitle: "מקצב עדין ומקצועי למצגות וסרטוני תדמית",
    category: "corporate",
    bpm: 112,
    bars: 4,
    accentHex: "#3B82F6",
    score: {
      title: "פתיח תאגידי נקי",
      bpm: 112,
      padPatch: "warm_pad",
      leadPatch: "bell",
      bassPatch: "warm_bass",
      chordProgression: [
        { midiNotes: [60, 64, 67, 71], bassNote: 48 },
        { midiNotes: [55, 59, 62, 67], bassNote: 43 },
        { midiNotes: [57, 60, 64, 67], bassNote: 45 },
        { midiNotes: [53, 57, 60, 64], bassNote: 41 },
      ],
      melodyPattern: [
        { step: 0, midiNote: 72, durationSteps: 4, velocity: 0.65 },
        { step: 6, midiNote: 76, durationSteps: 4, velocity: 0.55 },
        { step: 12, midiNote: 74, durationSteps: 4, velocity: 0.5 },
        { step: 16, midiNote: 71, durationSteps: 4, velocity: 0.6 },
        { step: 22, midiNote: 74, durationSteps: 4, velocity: 0.55 },
        { step: 28, midiNote: 72, durationSteps: 4, velocity: 0.55 },
      ],
      drumPattern: {
        kick: [0.65, 0, 0, 0, 0.35, 0, 0, 0, 0.65, 0, 0, 0, 0.35, 0, 0, 0],
        snare: [0, 0, 0, 0, 0.25, 0, 0, 0, 0, 0, 0, 0, 0.25, 0, 0, 0],
        hihat: [0.35, 0, 0.25, 0, 0.35, 0, 0.25, 0, 0.35, 0, 0.25, 0, 0.35, 0, 0.25, 0],
      },
      hebrewLyrics: "",
    },
  },
  {
    id: "corp-growth",
    title: "הצלחה עסקית קצבית",
    subtitle: "אווירה בהירה ואופטימית להשקות וחדשות עסקיות",
    category: "corporate",
    bpm: 120,
    bars: 4,
    accentHex: "#60A5FA",
    score: {
      title: "הצלחה עסקית קצבית",
      bpm: 120,
      padPatch: "warm_pad",
      leadPatch: "pluck",
      bassPatch: "warm_bass",
      chordProgression: [
        { midiNotes: [55, 59, 62, 66], bassNote: 43 },
        { midiNotes: [50, 54, 57, 62], bassNote: 38 },
        { midiNotes: [52, 55, 59, 64], bassNote: 40 },
        { midiNotes: [48, 52, 55, 60], bassNote: 36 },
      ],
      melodyPattern: [
        { step: 0, midiNote: 67, durationSteps: 2, velocity: 0.7 },
        { step: 4, midiNote: 71, durationSteps: 2, velocity: 0.65 },
        { step: 8, midiNote: 74, durationSteps: 4, velocity: 0.7 },
        { step: 16, midiNote: 71, durationSteps: 2, velocity: 0.6 },
        { step: 20, midiNote: 69, durationSteps: 2, velocity: 0.65 },
        { step: 24, midiNote: 67, durationSteps: 4, velocity: 0.7 },
        { step: 30, midiNote: 66, durationSteps: 2, velocity: 0.5 },
      ],
      drumPattern: {
        kick: [0.8, 0, 0, 0, 0.75, 0, 0, 0, 0.8, 0, 0, 0, 0.75, 0, 0, 0],
        snare: [0, 0, 0, 0, 0.45, 0, 0, 0, 0, 0, 0, 0, 0.45, 0, 0, 0],
        hihat: [0.4, 0, 0.3, 0, 0.4, 0, 0.3, 0, 0.4, 0, 0.3, 0, 0.4, 0, 0.3, 0.2],
      },
      hebrewLyrics: "",
    },
  },
  {
    id: "comm-pop",
    title: "פרסומת אנרגטית",
    subtitle: "ביט פופ מודרני ומזמין לספוטים ומבצעים",
    category: "commercial",
    bpm: 126,
    bars: 4,
    accentHex: "#F59E0B",
    score: {
      title: "פרסומת אנרגטית",
      bpm: 126,
      padPatch: "warm_pad",
      leadPatch: "synth_lead",
      bassPatch: "analog_bass",
      chordProgression: [
        { midiNotes: [53, 57, 60, 65], bassNote: 41 },
        { midiNotes: [55, 59, 62, 67], bassNote: 43 },
        { midiNotes: [57, 60, 64, 69], bassNote: 45 },
        { midiNotes: [60, 64, 67, 72], bassNote: 48 },
      ],
      melodyPattern: [
        { step: 0, midiNote: 72, durationSteps: 2, velocity: 0.75 },
        { step: 3, midiNote: 74, durationSteps: 2, velocity: 0.65 },
        { step: 6, midiNote: 76, durationSteps: 3, velocity: 0.8 },
        { step: 12, midiNote: 74, durationSteps: 2, velocity: 0.65 },
        { step: 16, midiNote: 72, durationSteps: 2, velocity: 0.7 },
        { step: 20, midiNote: 79, durationSteps: 4, velocity: 0.75 },
        { step: 26, midiNote: 76, durationSteps: 4, velocity: 0.65 },
      ],
      drumPattern: {
        kick: [0.9, 0, 0, 0, 0.85, 0, 0, 0, 0.9, 0, 0, 0, 0.85, 0, 0.4, 0],
        snare: [0, 0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0, 0.7, 0, 0, 0.3],
        hihat: [0.35, 0.2, 0.5, 0.2, 0.35, 0.2, 0.5, 0.2, 0.35, 0.2, 0.5, 0.2, 0.35, 0.2, 0.5, 0.2],
      },
      hebrewLyrics: "",
    },
  },
  {
    id: "comm-upbeat",
    title: "מבצע חם ובועט",
    subtitle: "קצב מהיר ובולט לקמפיינים, רילס וסרטונים קצרים",
    category: "commercial",
    bpm: 128,
    bars: 4,
    accentHex: "#FBBF24",
    score: {
      title: "מבצע חם ובועט",
      bpm: 128,
      padPatch: "warm_pad",
      leadPatch: "synth_lead",
      bassPatch: "analog_bass",
      chordProgression: [
        { midiNotes: [57, 60, 64], bassNote: 45 },
        { midiNotes: [53, 57, 60], bassNote: 41 },
        { midiNotes: [60, 64, 67], bassNote: 48 },
        { midiNotes: [55, 59, 62], bassNote: 43 },
      ],
      melodyPattern: [
        { step: 0, midiNote: 69, durationSteps: 2, velocity: 0.8 },
        { step: 2, midiNote: 72, durationSteps: 2, velocity: 0.7 },
        { step: 4, midiNote: 76, durationSteps: 3, velocity: 0.85 },
        { step: 8, midiNote: 74, durationSteps: 2, velocity: 0.7 },
        { step: 12, midiNote: 72, durationSteps: 2, velocity: 0.65 },
        { step: 16, midiNote: 76, durationSteps: 2, velocity: 0.8 },
        { step: 20, midiNote: 79, durationSteps: 3, velocity: 0.85 },
        { step: 26, midiNote: 74, durationSteps: 4, velocity: 0.7 },
      ],
      drumPattern: {
        kick: [0.95, 0, 0, 0, 0.9, 0, 0, 0, 0.95, 0, 0, 0, 0.9, 0, 0, 0.45],
        snare: [0, 0, 0, 0, 0.78, 0, 0, 0, 0, 0, 0, 0, 0.78, 0, 0, 0],
        hihat: [0.45, 0, 0.55, 0, 0.45, 0, 0.55, 0, 0.45, 0, 0.55, 0, 0.45, 0, 0.55, 0.25],
      },
      hebrewLyrics: "",
    },
  },
  {
    id: "calm-piano",
    title: "פסנתר רך ומרגש",
    subtitle: "ללא תופים חדים — מושלם לסיפורים, הדרכה וקריינות אישית",
    category: "calm",
    bpm: 78,
    bars: 4,
    accentHex: "#10B981",
    score: {
      title: "פסנתר רך ומרגש",
      bpm: 78,
      padPatch: "lofi_keys",
      leadPatch: "bell",
      bassPatch: "warm_bass",
      chordProgression: [
        { midiNotes: [57, 60, 64, 67], bassNote: 45 },
        { midiNotes: [53, 57, 60, 64], bassNote: 41 },
        { midiNotes: [60, 64, 67, 71], bassNote: 48 },
        { midiNotes: [55, 59, 62, 67], bassNote: 43 },
      ],
      melodyPattern: [
        { step: 0, midiNote: 72, durationSteps: 6, velocity: 0.55 },
        { step: 8, midiNote: 71, durationSteps: 6, velocity: 0.48 },
        { step: 16, midiNote: 69, durationSteps: 6, velocity: 0.52 },
        { step: 24, midiNote: 67, durationSteps: 6, velocity: 0.46 },
      ],
      drumPattern: {
        kick: SILENT_16,
        snare: SILENT_16,
        hihat: SILENT_16,
      },
      hebrewLyrics: "",
    },
  },
  {
    id: "calm-zen",
    title: "אווירת זן ושקט",
    subtitle: "פעמונים וצליל פתוח למדיטציה, ברכות וקטעים מרגיעים",
    category: "calm",
    bpm: 72,
    bars: 4,
    accentHex: "#34D399",
    score: {
      title: "אווירת זן ושקט",
      bpm: 72,
      padPatch: "cinematic_strings",
      leadPatch: "bell",
      bassPatch: "warm_bass",
      chordProgression: [
        { midiNotes: [50, 57, 62, 65], bassNote: 38 },
        { midiNotes: [46, 53, 58, 62], bassNote: 34 },
        { midiNotes: [53, 57, 60, 65], bassNote: 41 },
        { midiNotes: [48, 55, 60, 64], bassNote: 36 },
      ],
      melodyPattern: [
        { step: 2, midiNote: 74, durationSteps: 8, velocity: 0.45 },
        { step: 14, midiNote: 72, durationSteps: 6, velocity: 0.4 },
        { step: 22, midiNote: 69, durationSteps: 8, velocity: 0.42 },
      ],
      drumPattern: {
        kick: SILENT_16,
        snare: SILENT_16,
        hihat: SILENT_16,
      },
      hebrewLyrics: "",
    },
  },
  {
    id: "podcast-lofi",
    title: "לו-פיי לפודקאסט",
    subtitle: "גרוב חמים ונינוח לשיחות, ראיונות ופרקי תוכן",
    category: "podcast",
    bpm: 88,
    bars: 4,
    accentHex: "#A855F7",
    score: {
      title: "לו-פיי לפודקאסט",
      bpm: 88,
      padPatch: "lofi_keys",
      leadPatch: "bell",
      bassPatch: "warm_bass",
      chordProgression: [
        { midiNotes: [50, 53, 57, 60], bassNote: 38 },
        { midiNotes: [55, 59, 62, 65], bassNote: 43 },
        { midiNotes: [48, 52, 55, 59], bassNote: 36 },
        { midiNotes: [57, 60, 64, 67], bassNote: 45 },
      ],
      melodyPattern: [
        { step: 0, midiNote: 69, durationSteps: 4, velocity: 0.5 },
        { step: 6, midiNote: 72, durationSteps: 3, velocity: 0.45 },
        { step: 14, midiNote: 67, durationSteps: 4, velocity: 0.48 },
        { step: 20, midiNote: 64, durationSteps: 4, velocity: 0.45 },
        { step: 28, midiNote: 67, durationSteps: 3, velocity: 0.42 },
      ],
      drumPattern: {
        kick: [0.7, 0, 0, 0, 0, 0, 0, 0.35, 0.65, 0, 0.3, 0, 0, 0, 0, 0],
        snare: [0, 0, 0, 0, 0.42, 0, 0, 0, 0, 0, 0, 0, 0.42, 0, 0, 0],
        hihat: [0.28, 0, 0.22, 0, 0.28, 0, 0.22, 0, 0.28, 0, 0.22, 0, 0.28, 0, 0.22, 0],
      },
      hebrewLyrics: "",
    },
  },
  {
    id: "podcast-urban",
    title: "שיחה עירונית חמה",
    subtitle: "מקצב מודרני ושקט שנותן מרחב לקריין",
    category: "podcast",
    bpm: 96,
    bars: 4,
    accentHex: "#C084FC",
    score: {
      title: "שיחה עירונית חמה",
      bpm: 96,
      padPatch: "lofi_keys",
      leadPatch: "pluck",
      bassPatch: "warm_bass",
      chordProgression: [
        { midiNotes: [52, 55, 59, 62], bassNote: 40 },
        { midiNotes: [48, 52, 55, 59], bassNote: 36 },
        { midiNotes: [55, 59, 62, 66], bassNote: 43 },
        { midiNotes: [50, 54, 57, 62], bassNote: 38 },
      ],
      melodyPattern: [
        { step: 0, midiNote: 67, durationSteps: 3, velocity: 0.5 },
        { step: 6, midiNote: 71, durationSteps: 3, velocity: 0.45 },
        { step: 16, midiNote: 69, durationSteps: 4, velocity: 0.48 },
        { step: 24, midiNote: 66, durationSteps: 4, velocity: 0.45 },
      ],
      drumPattern: {
        kick: [0.68, 0, 0, 0, 0, 0, 0.35, 0, 0.62, 0, 0, 0, 0, 0, 0, 0],
        snare: [0, 0, 0, 0, 0.38, 0, 0, 0, 0, 0, 0, 0, 0.38, 0, 0, 0],
        hihat: [0.25, 0, 0.3, 0, 0.25, 0, 0.3, 0, 0.25, 0, 0.3, 0, 0.25, 0, 0.3, 0],
      },
      hebrewLyrics: "",
    },
  },
  {
    id: "cine-tension",
    title: "מתח קולנועי עדין",
    subtitle: "מיתרים עמוקים ובס דופק לפתיחים, טריילרים וחדשות",
    category: "cinematic",
    bpm: 90,
    bars: 4,
    accentHex: "#EC4899",
    score: {
      title: "מתח קולנועי עדין",
      bpm: 90,
      padPatch: "cinematic_strings",
      leadPatch: "bell",
      bassPatch: "analog_bass",
      chordProgression: [
        { midiNotes: [45, 52, 57, 60], bassNote: 33 },
        { midiNotes: [40, 47, 52, 55], bassNote: 28 },
        { midiNotes: [41, 48, 53, 57], bassNote: 29 },
        { midiNotes: [50, 53, 57, 62], bassNote: 38 },
      ],
      melodyPattern: [
        { step: 0, midiNote: 69, durationSteps: 8, velocity: 0.5 },
        { step: 12, midiNote: 67, durationSteps: 4, velocity: 0.45 },
        { step: 16, midiNote: 65, durationSteps: 8, velocity: 0.5 },
        { step: 26, midiNote: 64, durationSteps: 6, velocity: 0.45 },
      ],
      drumPattern: {
        kick: [0.75, 0, 0, 0, 0, 0, 0, 0, 0.65, 0, 0, 0, 0.45, 0, 0, 0],
        snare: SILENT_16,
        hihat: [0, 0, 0.18, 0, 0, 0, 0.18, 0, 0, 0, 0.18, 0, 0, 0, 0.18, 0],
      },
      hebrewLyrics: "",
    },
  },
  {
    id: "cine-epic",
    title: "השראה ואפוס",
    subtitle: "פסקול רחב ומרשים לנאומים, הכרזות וסיפורים גדולים",
    category: "cinematic",
    bpm: 104,
    bars: 4,
    accentHex: "#F472B6",
    score: {
      title: "השראה ואפוס",
      bpm: 104,
      padPatch: "cinematic_strings",
      leadPatch: "synth_lead",
      bassPatch: "analog_bass",
      chordProgression: [
        { midiNotes: [48, 55, 60, 63], bassNote: 36 },
        { midiNotes: [44, 51, 56, 60], bassNote: 32 },
        { midiNotes: [51, 55, 58, 63], bassNote: 39 },
        { midiNotes: [46, 53, 58, 62], bassNote: 34 },
      ],
      melodyPattern: [
        { step: 0, midiNote: 72, durationSteps: 6, velocity: 0.6 },
        { step: 8, midiNote: 75, durationSteps: 6, velocity: 0.65 },
        { step: 16, midiNote: 74, durationSteps: 6, velocity: 0.6 },
        { step: 24, midiNote: 70, durationSteps: 6, velocity: 0.55 },
      ],
      drumPattern: {
        kick: [0.85, 0, 0, 0, 0.5, 0, 0, 0, 0.85, 0, 0, 0, 0.6, 0, 0, 0],
        snare: [0, 0, 0, 0, 0, 0, 0, 0, 0.55, 0, 0, 0, 0, 0, 0, 0],
        hihat: [0.22, 0, 0.22, 0, 0.22, 0, 0.22, 0, 0.22, 0, 0.22, 0, 0.22, 0, 0.22, 0],
      },
      hebrewLyrics: "",
    },
  },
  {
    id: "ivr-hold",
    title: "מוזיקת המתנה נעימה",
    subtitle: "צלצלני פעמון קלים ומסבירי פנים לנתב שיחות ומרכזייה",
    category: "ivr",
    bpm: 100,
    bars: 4,
    accentHex: "#06B6D4",
    score: {
      title: "מוזיקת המתנה נעימה",
      bpm: 100,
      padPatch: "warm_pad",
      leadPatch: "bell",
      bassPatch: "warm_bass",
      chordProgression: [
        { midiNotes: [60, 64, 67], bassNote: 48 },
        { midiNotes: [52, 55, 59], bassNote: 40 },
        { midiNotes: [53, 57, 60], bassNote: 41 },
        { midiNotes: [55, 59, 62], bassNote: 43 },
      ],
      melodyPattern: [
        { step: 0, midiNote: 72, durationSteps: 3, velocity: 0.55 },
        { step: 4, midiNote: 76, durationSteps: 3, velocity: 0.5 },
        { step: 8, midiNote: 79, durationSteps: 4, velocity: 0.55 },
        { step: 16, midiNote: 74, durationSteps: 3, velocity: 0.5 },
        { step: 20, midiNote: 76, durationSteps: 3, velocity: 0.48 },
        { step: 24, midiNote: 72, durationSteps: 5, velocity: 0.52 },
      ],
      drumPattern: {
        kick: [0.42, 0, 0, 0, 0, 0, 0, 0, 0.42, 0, 0, 0, 0, 0, 0, 0],
        snare: SILENT_16,
        hihat: [0.18, 0, 0.14, 0, 0.18, 0, 0.14, 0, 0.18, 0, 0.14, 0, 0.18, 0, 0.14, 0],
      },
      hebrewLyrics: "",
    },
  },
  {
    id: "ivr-modern",
    title: "מרכזייה מודרנית קלילה",
    subtitle: "קצב נקי וברור שנשמע מעולה גם באיכות טלפון",
    category: "ivr",
    bpm: 108,
    bars: 4,
    accentHex: "#22D3EE",
    score: {
      title: "מרכזייה מודרנית קלילה",
      bpm: 108,
      padPatch: "lofi_keys",
      leadPatch: "bell",
      bassPatch: "warm_bass",
      chordProgression: [
        { midiNotes: [50, 54, 57, 62], bassNote: 38 },
        { midiNotes: [47, 50, 54, 59], bassNote: 35 },
        { midiNotes: [55, 59, 62, 66], bassNote: 43 },
        { midiNotes: [57, 61, 64, 67], bassNote: 45 },
      ],
      melodyPattern: [
        { step: 0, midiNote: 69, durationSteps: 3, velocity: 0.55 },
        { step: 4, midiNote: 74, durationSteps: 3, velocity: 0.5 },
        { step: 10, midiNote: 73, durationSteps: 4, velocity: 0.5 },
        { step: 16, midiNote: 71, durationSteps: 3, velocity: 0.55 },
        { step: 22, midiNote: 69, durationSteps: 4, velocity: 0.5 },
        { step: 28, midiNote: 66, durationSteps: 3, velocity: 0.48 },
      ],
      drumPattern: {
        kick: [0.5, 0, 0, 0, 0.28, 0, 0, 0, 0.5, 0, 0, 0, 0.28, 0, 0, 0],
        snare: [0, 0, 0, 0, 0.2, 0, 0, 0, 0, 0, 0, 0, 0.2, 0, 0, 0],
        hihat: [0.22, 0, 0.16, 0, 0.22, 0, 0.16, 0, 0.22, 0, 0.16, 0, 0.22, 0, 0.16, 0],
      },
      hebrewLyrics: "",
    },
  },
];

export function getLoopDurationSec(preset: MusicLoopPreset): number {
  return (preset.bars * 4 * 60) / preset.bpm;
}

const renderedLoopCache = new Map<string, AudioAsset>();

export async function renderPresetLoopToAsset(preset: MusicLoopPreset): Promise<AudioAsset> {
  const cached = renderedLoopCache.get(preset.id);
  if (cached) return cached;

  const targetDur = getLoopDurationSec(preset);
  const rendered = await renderMusicScoreToWav(preset.score, targetDur, undefined, true);
  const asset: AudioAsset = {
    id: `preset-loop-${preset.id}`,
    title: preset.title,
    type: "music",
    audioBase64: rendered.wavBase64,
    mimeType: "audio/wav",
    durationSec: rendered.durationSec,
    peaks: rendered.peaks,
    createdAt: Date.now(),
    subtitle: `לופ מוכן · ${preset.bpm} BPM`,
  };
  renderedLoopCache.set(preset.id, asset);
  return asset;
}
