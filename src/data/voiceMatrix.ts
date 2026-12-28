import {
  BaseGeminiVoice,
  VoiceFilterState,
  VoicePersona,
  VoiceTierId,
  VoiceUseCaseId,
} from "../types/studio";

export interface MaleVoiceCoreDef {
  id: string;
  baseVoice: BaseGeminiVoice;
  timbreLabel: string;
  hebrewFirstNames: string[];
  promptCore: string;
}

export interface VoiceTierDef {
  id: VoiceTierId;
  label: string;
  shortLabel: string;
  description: string;
  accentClass: string;
  badgeClass: string;
  cardBorderActive: string;
}

export interface VoiceUseCaseDef {
  id: VoiceUseCaseId;
  label: string;
  description: string;
  recommendedFor: string;
}

export const VOICE_TIERS: VoiceTierDef[] = [
  {
    id: "basic",
    label: "בסיס",
    shortLabel: "בסיס",
    description: "קולות בהירים ונקיים להודעות יומיומיות, תפריטים והקראות מהירות.",
    accentClass: "text-slate-300",
    badgeClass: "border-slate-500/40 bg-slate-500/10 text-slate-200",
    cardBorderActive: "border-slate-400 bg-slate-500/10",
  },
  {
    id: "pro",
    label: "Pro",
    shortLabel: "Pro",
    description: "איכות רדיופונית מאוזנת עם דיקציה חדה לפודקאסטים, עסקים והסברים.",
    accentClass: "text-sky-300",
    badgeClass: "border-sky-400/45 bg-sky-500/12 text-sky-300",
    cardBorderActive: "border-sky-400 bg-sky-500/12",
  },
  {
    id: "studio",
    label: "Studio",
    shortLabel: "Studio",
    description: "עומק אולפני מלא, רזוננס חם ונוכחות קדמית לפרסומות ושידורים.",
    accentClass: "text-amber-300",
    badgeClass: "border-amber-400/50 bg-amber-500/15 text-amber-300",
    cardBorderActive: "border-amber-400 bg-amber-500/12",
  },
  {
    id: "ultra",
    label: "Ultra",
    shortLabel: "Ultra",
    description: "קרייני הדגל עם הבעה רגשית עשירה במיוחד לטריילרים, דרמה והפקות יוקרה.",
    accentClass: "text-violet-300",
    badgeClass: "border-violet-400/50 bg-violet-500/15 text-violet-300",
    cardBorderActive: "border-violet-400 bg-violet-500/12",
  },
];

export const VOICE_USE_CASES: VoiceUseCaseDef[] = [
  {
    id: "commercial",
    label: "פרסומות ושיווק",
    description: "קצב חד, סוחף ומכירתי לסרטונים, רדיו וקמפיינים.",
    recommendedFor: "ג'ינגלים, סושיאל, פרסומות רדיו, השקות",
  },
  {
    id: "news",
    label: "חדשות וקריינות רשמית",
    description: "סמכותי, ברור ומכובד למהדורות, הודעות חברה והרצאות.",
    recommendedFor: "חדשות, דוקו, מצגות הנהלה, כנסים",
  },
  {
    id: "podcast",
    label: "פודקאסטים ושיחה",
    description: "טבעי, חברותי וזורם — נשמע כמו מגיש אמיתי באולפן.",
    recommendedFor: "פודקאסטים, ראיונות, סרטוני הדרכה",
  },
  {
    id: "story",
    label: "סיפורים והרצאות",
    description: "חם, מרגיע ועם קצב נשימה נעים להאזנה ממושכת.",
    recommendedFor: "ספרי שמע, שיעורים, סיפורי ילדים ותוכן",
  },
  {
    id: "ivr",
    label: "נתבי שיחות ומרכזיות",
    description: "הגייה נקייה ומנומסת שמובנת מעולה גם באיכות טלפונית.",
    recommendedFor: "ימות המשיח, מרכזיות, הודעות פתיחה, תא קולי",
  },
  {
    id: "dramatic",
    label: "דרמה וטריילרים",
    description: "בס עוצמתי והגשה קולנועית מלאת מתח ורגש.",
    recommendedFor: "טריילרים, פרומואים, פתיחים, קליפים",
  },
  {
    id: "youth",
    label: "צעירים וגיימינג",
    description: "קליל, אנרגטי ודינמי לתוכן דיגיטלי, דמויות וטיקטוק.",
    recommendedFor: "רילס, גיימינג, סקירות גאדג'טים, דמויות",
  },
];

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

function resolveUseCase(archId: string, emoId: string): VoiceUseCaseId {
  switch (archId) {
    case "ad":
      return "commercial";
    case "news":
    case "doc":
      return "news";
    case "podcast":
      return "podcast";
    case "story":
    case "lesson":
      return "story";
    case "ivr":
      return "ivr";
    case "trailer":
      return "dramatic";
    case "tech":
    case "gaming":
      return "youth";
    default:
      return emoId === "dramatic" ? "dramatic" : "podcast";
  }
}

function resolveTier(cIdx: number, eIdx: number, gIdx: number, aIdx: number): VoiceTierId {
  // Deterministic balanced distribution across Basic / Pro / Studio / Ultra
  const score = (cIdx === 0 || cIdx === 2 ? 2 : cIdx === 3 || cIdx === 1 ? 1 : 0)
    + (eIdx === 4 ? 2 : eIdx === 3 || eIdx === 1 ? 1 : 0)
    + (gIdx === 3 ? 2 : gIdx === 2 ? 1 : 0)
    + (aIdx === 6 || aIdx === 1 ? 1 : 0);

  if (score >= 5) return "ultra";
  if (score >= 3) return "studio";
  if (score >= 2) return "pro";
  return "basic";
}

function getTierMeta(tierId: VoiceTierId): VoiceTierDef {
  return VOICE_TIERS.find((t) => t.id === tierId) || VOICE_TIERS[0];
}

function getUseCaseMeta(useCaseId: VoiceUseCaseId): VoiceUseCaseDef {
  return VOICE_USE_CASES.find((u) => u.id === useCaseId) || VOICE_USE_CASES[0];
}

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

  const tierId = resolveTier(cIdx, eIdx, gIdx, aIdx);
  const tierMeta = getTierMeta(tierId);
  const useCaseId = resolveUseCase(arch.id, emo.id);
  const useCaseMeta = getUseCaseMeta(useCaseId);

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
    tierId,
    tierLabel: tierMeta.label,
    useCaseId,
    useCaseLabel: useCaseMeta.label,
    bestForSummary: `מתאים ל${useCaseMeta.recommendedFor}`,
    stylePrompt: `${lang.prompt}. Male speaker only, ${core.promptCore}, ${age.prompt}, acting as a ${arch.prompt} with ${emo.prompt}.`,
    pitchOffset: age.pitchOffset,
  };
}

export function getVoiceTierBadgeClass(tierId: VoiceTierId): string {
  return getTierMeta(tierId).badgeClass;
}

export function getVoiceById(id: string): VoicePersona | null {
  if (!id) return null;
  for (let cIdx = 0; cIdx < MALE_VOICE_CORES.length; cIdx++) {
    const core = MALE_VOICE_CORES[cIdx];
    if (!id.startsWith(`${core.id}-`)) continue;
    const rest = id.slice(core.id.length + 1);
    for (let lIdx = 0; lIdx < LANGUAGES.length; lIdx++) {
      const lang = LANGUAGES[lIdx];
      if (!rest.startsWith(`${lang.id}-`)) continue;
      const rest2 = rest.slice(lang.id.length + 1);
      for (let aIdx = 0; aIdx < ARCHETYPES.length; aIdx++) {
        const arch = ARCHETYPES[aIdx];
        if (!rest2.startsWith(`${arch.id}-`)) continue;
        const rest3 = rest2.slice(arch.id.length + 1);
        for (let eIdx = 0; eIdx < EMOTIONS.length; eIdx++) {
          const emo = EMOTIONS[eIdx];
          if (!rest3.startsWith(`${emo.id}-`)) continue;
          const ageId = rest3.slice(emo.id.length + 1);
          const gIdx = AGES.findIndex((g) => g.id === ageId);
          if (gIdx !== -1) {
            return buildPersonaFromIndices(cIdx, lIdx, aIdx, eIdx, gIdx);
          }
        }
      }
    }
  }
  return null;
}

export function getFeaturedHebrewVoices(): VoicePersona[] {
  return [
    buildPersonaFromIndices(0, 0, 0, 1, 1), // איתן · קריין נתב שיחות סמכותי (Studio)
    buildPersonaFromIndices(1, 3, 7, 2, 2), // אבי · מגיש שיעור ומכובד (Pro)
    buildPersonaFromIndices(2, 0, 1, 3, 1), // אלון · קריין פרסומות נלהב (Studio)
    buildPersonaFromIndices(4, 0, 2, 2, 0), // נועם · מגיש פודקאסט צעיר (Basic)
    buildPersonaFromIndices(3, 1, 3, 1, 2), // אסף · קריין חדשות רדיופוני (Studio)
    buildPersonaFromIndices(0, 1, 6, 4, 3), // טריילר קולנועי בס עמוק (Ultra)
  ];
}

export function getDiverseHebrewMaleVoices(count: number, seed = 0): VoicePersona[] {
  const result: VoicePersona[] = [];
  const coreCycle = [0, 2, 4, 1, 3];
  const langCycle = [0, 1, 2, 3];
  const ageCycle = [0, 3, 1, 2];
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

          if (filters.useCaseId && filters.useCaseId !== "all") {
            const uc = resolveUseCase(arch.id, emo.id);
            if (uc !== filters.useCaseId) continue;
          }

          for (let gIdx = 0; gIdx < AGES.length; gIdx++) {
            const age = AGES[gIdx];
            if (filters.ageId !== "all" && age.id !== filters.ageId) continue;

            if (filters.tierId && filters.tierId !== "all") {
              const tier = resolveTier(cIdx, eIdx, gIdx, aIdx);
              if (tier !== filters.tierId) continue;
            }

            const persona = buildPersonaFromIndices(cIdx, lIdx, aIdx, eIdx, gIdx);

            if (filters.onlyFavorites && !favoriteIds.has(persona.id)) {
              continue;
            }

            if (searchLower) {
              const haystack = `${persona.displayName} ${persona.voiceNumber} ${persona.languageLabel} ${persona.archetypeLabel} ${persona.emotionLabel} ${persona.ageLabel} ${persona.genderLabel} ${persona.tierLabel} ${persona.useCaseLabel} ${persona.bestForSummary}`.toLowerCase();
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
