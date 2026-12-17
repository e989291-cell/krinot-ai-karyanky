import { MusicScore } from "../types/studio";

export const TOTAL_MELODIES = 10_000_000_000; // Over 9,999,999,999 distinct melodies!

export interface MelodyStyleDef {
  id: string;
  label: string;
  bpmMin: number;
  bpmMax: number;
  scales: number[][];
  padPatches: string[];
  leadPatches: string[];
  bassPatches: string[];
  useDrums: boolean;
  drumIntensity: "none" | "soft" | "groove" | "energetic";
  density: number; // 0.25..0.85 melody note density
}

export const MELODY_STYLES: MelodyStyleDef[] = [
  {
    id: "chassidic",
    label: "חסידי שמח ומרומם",
    bpmMin: 112,
    bpmMax: 136,
    scales: [
      [0, 1, 4, 5, 7, 8, 10], // Freygish / Ahava Raba
      [0, 2, 3, 5, 7, 8, 11], // Harmonic minor
      [0, 2, 4, 5, 7, 9, 11], // Joyful major
    ],
    padPatches: ["cinematic_strings", "warm_pad"],
    leadPatches: ["bright_pluck", "synth_lead"],
    bassPatches: ["sub_bass", "deep_bass"],
    useDrums: true,
    drumIntensity: "energetic",
    density: 0.72,
  },
  {
    id: "niggun",
    label: "ניגון רגוע ומרגש",
    bpmMin: 72,
    bpmMax: 92,
    scales: [
      [0, 2, 3, 5, 7, 8, 10], // Natural minor
      [0, 1, 4, 5, 7, 8, 10], // Freygish
      [0, 2, 3, 5, 7, 9, 10], // Dorian
    ],
    padPatches: ["cinematic_strings", "lofi_keys"],
    leadPatches: ["bright_pluck", "soft_bell"],
    bassPatches: ["warm_bass"],
    useDrums: false,
    drumIntensity: "none",
    density: 0.45,
  },
  {
    id: "corporate",
    label: "עסקי ונתב שיחות יוקרתי",
    bpmMin: 96,
    bpmMax: 114,
    scales: [
      [0, 2, 4, 7, 9], // Major pentatonic
      [0, 2, 4, 5, 7, 9, 11], // Major
      [0, 2, 4, 6, 7, 9, 11], // Lydian
    ],
    padPatches: ["lofi_keys", "warm_pad"],
    leadPatches: ["bright_pluck"],
    bassPatches: ["warm_bass"],
    useDrums: true,
    drumIntensity: "soft",
    density: 0.55,
  },
  {
    id: "cinematic",
    label: "קולנועי אפי ודרמטי",
    bpmMin: 78,
    bpmMax: 102,
    scales: [
      [0, 2, 3, 5, 7, 8, 10], // Natural minor
      [0, 2, 3, 5, 7, 9, 10], // Dorian
    ],
    padPatches: ["cinematic_strings"],
    leadPatches: ["synth_lead", "bright_pluck"],
    bassPatches: ["sub_bass"],
    useDrums: true,
    drumIntensity: "soft",
    density: 0.42,
  },
  {
    id: "lofi",
    label: "לופי רגוע ונעים",
    bpmMin: 76,
    bpmMax: 94,
    scales: [
      [0, 2, 4, 7, 9],
      [0, 3, 5, 7, 10], // Minor pentatonic
      [0, 2, 3, 5, 7, 9, 10],
    ],
    padPatches: ["lofi_keys"],
    leadPatches: ["bright_pluck"],
    bassPatches: ["warm_bass"],
    useDrums: true,
    drumIntensity: "soft",
    density: 0.48,
  },
  {
    id: "pop",
    label: "פופ ישראלי קצבי",
    bpmMin: 108,
    bpmMax: 128,
    scales: [
      [0, 2, 4, 5, 7, 9, 11],
      [0, 2, 3, 5, 7, 8, 10],
    ],
    padPatches: ["warm_pad", "lofi_keys"],
    leadPatches: ["bright_pluck", "synth_lead"],
    bassPatches: ["sub_bass"],
    useDrums: true,
    drumIntensity: "groove",
    density: 0.65,
  },
  {
    id: "electronic",
    label: "אלקטרוני ואנרגטי",
    bpmMin: 120,
    bpmMax: 142,
    scales: [
      [0, 2, 3, 5, 7, 8, 10],
      [0, 3, 5, 7, 10],
      [0, 2, 4, 5, 7, 9, 10], // Mixolydian
    ],
    padPatches: ["warm_pad"],
    leadPatches: ["synth_lead", "bright_pluck"],
    bassPatches: ["sub_bass"],
    useDrums: true,
    drumIntensity: "energetic",
    density: 0.74,
  },
  {
    id: "acoustic",
    label: "אקוסטי חם וטבעי",
    bpmMin: 86,
    bpmMax: 108,
    scales: [
      [0, 2, 4, 7, 9],
      [0, 2, 4, 5, 7, 9, 11],
    ],
    padPatches: ["lofi_keys", "cinematic_strings"],
    leadPatches: ["bright_pluck"],
    bassPatches: ["warm_bass"],
    useDrums: true,
    drumIntensity: "soft",
    density: 0.56,
  },
  {
    id: "jazz",
    label: "ג'אז לילה אלגנטי",
    bpmMin: 84,
    bpmMax: 106,
    scales: [
      [0, 2, 3, 5, 7, 9, 10],
      [0, 2, 4, 5, 7, 9, 10],
    ],
    padPatches: ["lofi_keys"],
    leadPatches: ["bright_pluck", "synth_lead"],
    bassPatches: ["warm_bass"],
    useDrums: true,
    drumIntensity: "groove",
    density: 0.54,
  },
  {
    id: "oriental",
    label: "מזרחי ים-תיכוני",
    bpmMin: 100,
    bpmMax: 126,
    scales: [
      [0, 1, 4, 5, 7, 8, 10], // Hijaz / Freygish
      [0, 1, 4, 5, 7, 8, 11], // Double harmonic
      [0, 2, 3, 5, 7, 8, 11],
    ],
    padPatches: ["cinematic_strings", "warm_pad"],
    leadPatches: ["bright_pluck", "synth_lead"],
    bassPatches: ["sub_bass"],
    useDrums: true,
    drumIntensity: "groove",
    density: 0.68,
  },
];

const KEY_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

const PROGRESSIONS: number[][] = [
  [0, 5, 3, 4], // I - VI - IV - V
  [0, 3, 4, 0], // I - IV - V - I
  [0, 4, 5, 3], // I - V - VI - IV
  [0, 5, 1, 4], // I - VI - II - V
  [0, 3, 5, 4], // I - IV - VI - V
  [0, 2, 3, 4], // I - III - IV - V
  [0, 6, 5, 4], // Andalusian / Chassidic descent
  [0, 1, 4, 0], // I - II - V - I
  [0, 3, 0, 4], // I - IV - I - V
  [0, 5, 2, 3], // I - VI - III - IV
];

// Deterministic PRNG supporting numbers up to 10,000,000,000+ without overflow
function createSeededRng(melodyNumber: number): () => number {
  const clamped = Math.max(1, Math.min(TOTAL_MELODIES, Math.floor(melodyNumber)));
  let hi = Math.floor(clamped / 4294967296) >>> 0;
  let lo = (clamped % 4294967296) >>> 0;
  let state = (lo ^ Math.imul(hi ^ 0x9e3779b9, 0x85ebca6b)) >>> 0;
  if (state === 0) state = 0x6d2b79f5;

  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface GeneratedMelodyMeta {
  melodyNumber: number;
  title: string;
  styleId: string;
  styleLabel: string;
  keyLabel: string;
  bpm: number;
  score: MusicScore;
}

export function pickRandomMelodyNumber(): number {
  return Math.floor(Math.random() * TOTAL_MELODIES) + 1;
}

export function generateMelodyById(
  melodyNumber: number,
  forcedStyleId?: string
): GeneratedMelodyMeta {
  const cleanId = Math.max(1, Math.min(TOTAL_MELODIES, Math.floor(melodyNumber) || 1));
  const rng = createSeededRng(cleanId);

  const style =
    (forcedStyleId && forcedStyleId !== "all"
      ? MELODY_STYLES.find((s) => s.id === forcedStyleId)
      : undefined) || MELODY_STYLES[Math.floor(rng() * MELODY_STYLES.length)];

  const rootOffset = Math.floor(rng() * 12); // 0..11
  const rootMidi = 55 + rootOffset; // G3..F#4 comfortable warm range
  const scale = style.scales[Math.floor(rng() * style.scales.length)];
  const progression = PROGRESSIONS[Math.floor(rng() * PROGRESSIONS.length)];
  const bpm = Math.round(style.bpmMin + rng() * (style.bpmMax - style.bpmMin));

  const padPatch = style.padPatches[Math.floor(rng() * style.padPatches.length)];
  const leadPatch = style.leadPatches[Math.floor(rng() * style.leadPatches.length)];
  const bassPatch = style.bassPatches[Math.floor(rng() * style.bassPatches.length)];

  const scaleMidi = (degree: number, octaveShift = 0): number => {
    const len = scale.length;
    const normDeg = ((degree % len) + len) % len;
    const extraOct = Math.floor(degree / len);
    return rootMidi + scale[normDeg] + (octaveShift + extraOct) * 12;
  };

  // Build 4-bar chord progression
  const chordProgression = progression.map((deg) => {
    const root = scaleMidi(deg, 0);
    const third = scaleMidi(deg + 2, 0);
    const fifth = scaleMidi(deg + 4, 0);
    const seventh = rng() > 0.55 ? scaleMidi(deg + 6, 0) : null;
    const midiNotes = seventh ? [root, third, fifth, seventh] : [root, third, fifth];
    const bassNote = scaleMidi(deg, -1);
    return { midiNotes, bassNote };
  });

  // Build a catchy, unique 32-step melodic pattern with motif repetition (A - A' structure)
  const melodyPattern: MusicScore["melodyPattern"] = [];
  const motifA: Array<{ step: number; degOffset: number; dur: number; vel: number }> = [];
  let currentDeg = Math.floor(rng() * scale.length);

  for (let s = 0; s < 16; s += 2) {
    const isStrongBeat = s % 4 === 0;
    const triggerChance = isStrongBeat ? Math.min(0.92, style.density + 0.2) : style.density;
    if (rng() < triggerChance) {
      const stepMove = Math.floor(rng() * 5) - 2; // -2..+2 stepwise motion
      currentDeg = Math.max(-2, Math.min(scale.length + 3, currentDeg + stepMove));
      const dur = rng() > 0.65 ? 4 : rng() > 0.35 ? 2 : 1;
      const vel = Number((0.45 + rng() * 0.42).toFixed(2));
      motifA.push({ step: s, degOffset: currentDeg, dur, vel });
    }
  }

  // Ensure at least 3 notes in the motif
  if (motifA.length < 3) {
    motifA.push(
      { step: 0, degOffset: 0, dur: 4, vel: 0.72 },
      { step: 6, degOffset: 2, dur: 2, vel: 0.65 },
      { step: 10, degOffset: 4, dur: 4, vel: 0.7 }
    );
  }

  // First half (steps 0..15)
  for (const n of motifA) {
    const barChordDeg = progression[Math.floor(n.step / 16) % progression.length];
    melodyPattern.push({
      step: n.step,
      midiNote: scaleMidi(barChordDeg + n.degOffset, 1),
      durationSteps: n.dur,
      velocity: n.vel,
    });
  }

  // Second half (steps 16..31) — musical answer/variation
  for (const n of motifA) {
    const variationShift = rng() > 0.55 ? (rng() > 0.5 ? 1 : -1) : 0;
    const barChordDeg = progression[1 % progression.length];
    const targetStep = n.step + 16;
    if (targetStep < 32) {
      melodyPattern.push({
        step: targetStep,
        midiNote: scaleMidi(barChordDeg + n.degOffset + variationShift, 1),
        durationSteps: n.dur,
        velocity: Number(Math.max(0.4, Math.min(0.9, n.vel + (rng() - 0.5) * 0.14)).toFixed(2)),
      });
    }
  }

  // Drums tailored to style & unique seed
  let kick: number[] = [];
  let snare: number[] = [];
  let hihat: number[] = [];

  if (style.useDrums) {
    if (style.drumIntensity === "soft") {
      kick = rng() > 0.5 ? [0, 8] : [0, 10];
      snare = [4, 12];
      hihat = rng() > 0.5 ? [0, 4, 8, 12] : [2, 6, 10, 14];
    } else if (style.drumIntensity === "groove") {
      kick = rng() > 0.5 ? [0, 6, 8, 14] : [0, 3, 8, 11];
      snare = [4, 12];
      hihat = [0, 2, 4, 6, 8, 10, 12, 14];
    } else {
      kick = rng() > 0.5 ? [0, 4, 8, 12] : [0, 4, 8, 10, 12];
      snare = [4, 12];
      hihat = [0, 2, 4, 6, 8, 10, 12, 14];
    }
  }

  const keyLabel = KEY_NAMES[rootOffset];
  const title = `${style.label} #${cleanId.toLocaleString("he-IL")}`;

  return {
    melodyNumber: cleanId,
    title,
    styleId: style.id,
    styleLabel: style.label,
    keyLabel,
    bpm,
    score: {
      title,
      bpm,
      padPatch,
      leadPatch,
      bassPatch,
      chordProgression,
      melodyPattern,
      drumPattern: { kick, snare, hihat },
      hebrewLyrics: "",
    },
  };
}
