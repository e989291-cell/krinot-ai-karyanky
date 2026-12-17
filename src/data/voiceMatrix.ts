import { BaseGeminiVoice, VoiceFilterState, VoicePersona } from "../types/studio";

export interface MaleVoiceCoreDef {
  id: string;
  baseVoice: BaseGeminiVoice;
  timbreLabel: string;
  hebrewFirstNames: string[];
  promptCore: string;
}

// 100% Male voices only (5 distinct male vocal timbres across male Gemini neural cores)
export const MALE_VOICE_CORES: MaleVoiceCoreDef[] = [
  {
    id: "deep-baritone",
    baseVoice: "Charon",
    timbreLabel: "בס-בריטון עמוק",
    hebrewFirstNames: ["איתן", "עומר", "דניאל", "יואב", "ליאור", "גלעד", "אריאל", "איתי", "רון", "שגיא"],
    promptCore: "deep grounded resonant male baritone voice",
  },
  {
    id: "warm-radio",
    baseVoice: "Charon",
    timbreLabel: "רדיופוני חם",
    hebrewFirstNames: ["אבי", "אייל", "בועז", "גדי", "ירון", "מוטי", "עופר", "שי", "אלי", "ניר"],
    promptCore: "warm smooth classic male radio broadcaster voice",
  },
  {
    id: "charismatic-textured",
    baseVoice: "Fenrir",
    timbreLabel: "כריזמטי ועשיר",
    hebrewFirstNames: ["אלון", "תומר", "גיא", "עידו", "נדב", "דור", "אמיר", "רז", "בן", "מתן"],
    promptCore: "textured expressive charismatic male voice",
  },
  {
    id: "firm-executive",
    baseVoice: "Fenrir",
    timbreLabel: "סמכותי וחד",
    hebrewFirstNames: ["אסף", "ברק", "יגאל", "מאור", "נתן", "עוז", "רם", "תמיר", "ארז", "דוד"],
    promptCore: "firm crisp authoritative executive male voice",
  },
  {
    id: "bright-young",
    baseVoice: "Puck",
    timbreLabel: "צעיר וצלול",
    hebrewFirstNames: ["נועם", "יהונתן", "אורי", "טל", "עמית", "שחר", "דביר", "רועי", "זיו", "יונתן"],
    promptCore: "bright agile youthful articulate male voice",
  },
];

// 10 Languages & Hebrew accent flavors
export const LANGUAGES = [
  { id: "he-il", label: "עברית ישראלית", prompt: "Natural modern Israeli Hebrew accent and native pronunciation" },
  { id: "he-formal", label: "עברית רדיופונית", prompt: "Crisp broadcast Israeli Hebrew with clear diction" },
  { id: "he-warm", label: "עברית חמימה", prompt: "Intimate warm conversational Israeli Hebrew" },
  { id: "he-classic", label: "עברית מכובדת (נתבים ושיעורים)", prompt: "Dignified respectful formal Israeli Hebrew suitable for IVR systems and lectures" },
  { id: "en-us", label: "אנגלית אמריקאית", prompt: "Natural American English male accent" },
  { id: "en-uk", label: "אנגלית בריטית", prompt: "Refined British English male accent" },
  { id: "fr-fr", label: "צרפתית", prompt: "Natural Parisian French male pronunciation" },
  { id: "es-es", label: "ספרדית", prompt: "Natural Spanish male pronunciation" },
  { id: "ru-ru", label: "רוסית", prompt: "Natural Russian male pronunciation" },
  { id: "ar-lb", label: "ערבית", prompt: "Natural Levantine Arabic male pronunciation" },
];

// 10 Male Archetypes
export const ARCHETYPES = [
  { id: "ivr", label: "קריין נתב שיחות", prompt: "clear polite professional IVR phone system male announcer" },
  { id: "ad", label: "קריין פרסומות", prompt: "commercial advertisement male announcer with crisp punchy hook" },
  { id: "podcast", label: "מגיש פודקאסט", prompt: "conversational engaging male podcast host" },
  { id: "news", label: "קריין חדשות", prompt: "authoritative broadcast male news anchor" },
  { id: "story", label: "מספר סיפורים", prompt: "captivating male audiobook storyteller" },
  { id: "doc", label: "קריין דוקומנטרי", prompt: "measured thoughtful male documentary narrator" },
  { id: "trailer", label: "טריילר קולנועי", prompt: "epic cinematic movie trailer male voice" },
  { id: "lesson", label: "מגיש שיעור ותוכן", prompt: "clear respectful male lecturer and content presenter" },
  { id: "tech", label: "סקירת טכנולוגיה", prompt: "sharp modern male tech presenter" },
  { id: "gaming", label: "דמות גיימינג", prompt: "expressive male character voice actor" },
];

// 5 Emotions
export const EMOTIONS = [
  { id: "neutral", label: "טבעי ומאוזן", prompt: "balanced natural delivery" },
  { id: "confident", label: "סמכותי ומכובד", prompt: "confident persuasive respectful tone" },
  { id: "warm", label: "חם וידידותי", prompt: "smiling warm welcoming tone" },
  { id: "excited", label: "נלהב ואנרגטי", prompt: "enthusiastic upbeat energetic tone" },
  { id: "dramatic", label: "דרמטי ומרגש", prompt: "dramatic emotionally rich delivery" },
];

// 4 Male Age & Resonance Registers
export const AGES = [
  { id: "young", label: "צעיר ורענן (18–28)", prompt: "youthful bright male timbre", pitchOffset: 1 },
  { id: "adult", label: "בוגר ומאוזן (28–42)", prompt: "balanced adult male vocal timbre", pitchOffset: 0 },
  { id: "mature", label: "בשל ומנוסה (42–58)", prompt: "mature seasoned resonant male timbre", pitchOffset: -1 },
  { id: "deep", label: "בס עמוק ורדיופוני", prompt: "deep chesty male bass resonance", pitchOffset: -2 },
];

const LAST_NAMES = [
  "לוי", "כהן", "מזרחי", "פרץ", "ביטון", "דהן", "אברהם", "פרידמן", "שפירא", "גולן",
  "אלמוג", "כספי", "ברק", "שגב", "טל", "אורן", "רז", "הראל", "נבון", "זיו",
];

// Total combinations = 5 * 10 * 10 * 5 * 4 = 10,000 distinct male voices!
export const TOTAL_VOICE_PERSONAS =
  MALE_VOICE_CORES.length * LANGUAGES.length * ARCHETYPES.length * EMOTIONS.length * AGES.length;

function buildPersonaFromIndices(
  cIdx: number,
  lIdx: number,
  aIdx: number,
  eIdx: number,
  gIdx: number
): VoicePersona {
  const core = MALE_VOICE_CORES[cIdx];
  const lang = LANGUAGES[lIdx];
  const arch = ARCHETYPES[aIdx];
  const emo = EMOTIONS[eIdx];
  const age = AGES[gIdx];

  const numericIndex =
    cIdx * (LANGUAGES.length * ARCHETYPES.length * EMOTIONS.length * AGES.length) +
    lIdx * (ARCHETYPES.length * EMOTIONS.length * AGES.length) +
    aIdx * (EMOTIONS.length * AGES.length) +
    eIdx * AGES.length +
    gIdx;

  const first = core.hebrewFirstNames[(lIdx + aIdx + eIdx + gIdx) % core.hebrewFirstNames.length];
  const last = LAST_NAMES[(cIdx * 7 + aIdx * 3 + eIdx + gIdx + lIdx) % LAST_NAMES.length];

  return {
    id: `${core.id}-${lang.id}-${arch.id}-${emo.id}-${age.id}`,
    voiceNumber: 1 + numericIndex,
    displayName: `${first} ${last}`,
    baseVoice: core.baseVoice,
    genderLabel: core.timbreLabel,
    languageId: lang.id,
    languageLabel: lang.label,
    archetypeId: arch.id,
    archetypeLabel: arch.label,
    emotionId: emo.id,
    emotionLabel: emo.label,
    ageId: age.id,
    ageLabel: age.label,
    paceId: "regular",
    paceLabel: "קול גבר · ברור",
    stylePrompt: `${lang.prompt}. Male speaker only, ${core.promptCore}, ${age.prompt}, acting as a ${arch.prompt} with ${emo.prompt}.`,
    pitchOffset: age.pitchOffset,
  };
}

export function getFeaturedHebrewVoices(): VoicePersona[] {
  return [
    buildPersonaFromIndices(0, 0, 0, 1, 1), // איתן · קריין נתב שיחות סמכותי
    buildPersonaFromIndices(1, 3, 7, 2, 2), // אבי · מגיש שיעור ומכובד
    buildPersonaFromIndices(2, 0, 1, 3, 1), // אלון · קריין פרסומות נלהב
    buildPersonaFromIndices(4, 0, 2, 2, 0), // נועם · מגיש פודקאסט צעיר
    buildPersonaFromIndices(3, 1, 3, 1, 2), // אסף · קריין חדשות רדיופוני
    buildPersonaFromIndices(0, 1, 6, 4, 3), // טריילר קולנועי בס עמוק
  ];
}

export function getDiverseHebrewMaleVoices(count: number, seed = 0): VoicePersona[] {
  const result: VoicePersona[] = [];
  // Rotate across all 3 base neural voices (Charon, Fenrir, Puck) via core order [0, 2, 4, 1, 3]
  const coreCycle = [0, 2, 4, 1, 3];
  const langCycle = [0, 1, 2, 3]; // All 4 Hebrew accents
  const ageCycle = [0, 3, 1, 2]; // Contrast young/deep/adult/mature registers
  const emoCycle = [3, 1, 2, 4, 0];
  const archCycle = [1, 6, 2, 0, 4, 3, 8, 9, 5, 7];

  for (let i = 0; i < count; i++) {
    const idx = i + seed;
    const cIdx = coreCycle[idx % coreCycle.length];
    const lIdx = langCycle[Math.floor(idx / 2) % langCycle.length];
    const gIdx = ageCycle[idx % ageCycle.length];
    const eIdx = emoCycle[(idx + Math.floor(idx / 3)) % emoCycle.length];
    const aIdx = archCycle[(idx * 3 + seed) % archCycle.length];
    result.push(buildPersonaFromIndices(cIdx, lIdx, aIdx, eIdx, gIdx));
  }
  return result;
}

export function queryVoiceMatrix(
  filters: VoiceFilterState,
  favoriteIds: Set<string>,
  page: number,
  pageSize: number
): { items: VoicePersona[]; totalCount: number } {
  const searchLower = filters.search.trim().toLowerCase();
  const matched: VoicePersona[] = [];
  let totalCount = 0;
  const startOffset = page * pageSize;
  const endOffset = startOffset + pageSize;

  for (let lIdx = 0; lIdx < LANGUAGES.length; lIdx++) {
    const lang = LANGUAGES[lIdx];
    if (filters.languageId !== "all" && lang.id !== filters.languageId) continue;

    for (let aIdx = 0; aIdx < ARCHETYPES.length; aIdx++) {
      const arch = ARCHETYPES[aIdx];
      if (filters.archetypeId !== "all" && arch.id !== filters.archetypeId) continue;

      for (let cIdx = 0; cIdx < MALE_VOICE_CORES.length; cIdx++) {
        for (let eIdx = 0; eIdx < EMOTIONS.length; eIdx++) {
          const emo = EMOTIONS[eIdx];
          if (filters.emotionId !== "all" && emo.id !== filters.emotionId) continue;

          for (let gIdx = 0; gIdx < AGES.length; gIdx++) {
            const age = AGES[gIdx];
            if (filters.ageId !== "all" && age.id !== filters.ageId) continue;

            const persona = buildPersonaFromIndices(cIdx, lIdx, aIdx, eIdx, gIdx);

            if (filters.onlyFavorites && !favoriteIds.has(persona.id)) {
              continue;
            }

            if (searchLower) {
              const haystack = `${persona.displayName} ${persona.voiceNumber} ${persona.languageLabel} ${persona.archetypeLabel} ${persona.emotionLabel} ${persona.ageLabel} ${persona.genderLabel}`.toLowerCase();
              if (!haystack.includes(searchLower)) continue;
            }

            if (totalCount >= startOffset && totalCount < endOffset) {
              matched.push(persona);
            }
            totalCount++;
          }
        }
      }
    }
  }

  return { items: matched, totalCount };
}
