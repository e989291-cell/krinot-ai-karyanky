import { BaseGeminiVoice } from "../types/studio";

export type PodcastGender = "male" | "female";
export type PodcastGenderMode = "male" | "female" | "mixed";

export interface PodcastVoiceOption {
  id: string;
  label: string;
  defaultSpeakerName: string;
  gender: PodcastGender;
  baseVoice: BaseGeminiVoice;
  roleLabel: string;
  stylePrompt: string;
  pitchOffset: number;
}

export const PODCAST_VOICES: PodcastVoiceOption[] = [
  // Male Hebrew Podcast Voices
  {
    id: "pod-m-noam",
    label: "נועם הראל — מנחה צעיר וזורם",
    defaultSpeakerName: "נועם",
    gender: "male",
    baseVoice: "Puck",
    roleLabel: "מנחה ראשי",
    stylePrompt:
      "Natural modern Israeli Hebrew male podcast host, warm bright energetic conversational tone, authentic phrasing.",
    pitchOffset: 0.5,
  },
  {
    id: "pod-m-eitan",
    label: "איתן לוי — בס עמוק וסמכותי",
    defaultSpeakerName: "איתן",
    gender: "male",
    baseVoice: "Charon",
    roleLabel: "פרשן ומומחה",
    stylePrompt:
      "Deep resonant Israeli Hebrew male baritone voice, thoughtful calm authoritative podcast analyst.",
    pitchOffset: -1.5,
  },
  {
    id: "pod-m-alon",
    label: "אלון כספי — כריזמטי ונלהב",
    defaultSpeakerName: "אלון",
    gender: "male",
    baseVoice: "Fenrir",
    roleLabel: "מגיש משנה",
    stylePrompt:
      "Expressive charismatic Israeli Hebrew male voice, lively upbeat podcast co-host with rich textured delivery.",
    pitchOffset: 0,
  },
  {
    id: "pod-m-avi",
    label: "אבי כהן — קול רדיופוני חם",
    defaultSpeakerName: "אבי",
    gender: "male",
    baseVoice: "Charon",
    roleLabel: "מגיש רדיו",
    stylePrompt:
      "Warm classic Israeli Hebrew radio broadcaster male voice, friendly welcoming smooth storytelling cadence.",
    pitchOffset: -0.5,
  },
  {
    id: "pod-m-tomer",
    label: "תומר ברק — חד, ענייני וביקורתי",
    defaultSpeakerName: "תומר",
    gender: "male",
    baseVoice: "Fenrir",
    roleLabel: "אורח מומחה",
    stylePrompt:
      "Sharp articulate Israeli Hebrew male voice, confident executive podcast guest speaking clearly and persuasively.",
    pitchOffset: -1,
  },
  {
    id: "pod-m-yonatan",
    label: "יונתן רז — קליל, צעיר והומוריסטי",
    defaultSpeakerName: "יונתן",
    gender: "male",
    baseVoice: "Puck",
    roleLabel: "אורח קליל",
    stylePrompt:
      "Youthful cheerful Israeli Hebrew male voice, witty smiling conversational podcast banter.",
    pitchOffset: 1,
  },

  // Female Hebrew Podcast Voices
  {
    id: "pod-f-maya",
    label: "מאיה שפירא — מנחה חמה וזורמת",
    defaultSpeakerName: "מאיה",
    gender: "female",
    baseVoice: "Kore",
    roleLabel: "מנחה ראשית",
    stylePrompt:
      "Natural modern Israeli Hebrew female podcast host, warm articulate friendly engaging conversational tone.",
    pitchOffset: 0,
  },
  {
    id: "pod-f-shira",
    label: "שירה אלמוג — עיתונאית חדה ומקצועית",
    defaultSpeakerName: "שירה",
    gender: "female",
    baseVoice: "Zephyr",
    roleLabel: "עיתונאית ופרשנית",
    stylePrompt:
      "Crisp confident Israeli Hebrew female broadcast journalist voice, clear intelligent podcast delivery.",
    pitchOffset: -0.5,
  },
  {
    id: "pod-f-noa",
    label: "נועה פרידמן — צעירה, קלילה ונלהבת",
    defaultSpeakerName: "נועה",
    gender: "female",
    baseVoice: "Zephyr",
    roleLabel: "מגישת משנה",
    stylePrompt:
      "Bright youthful enthusiastic Israeli Hebrew female voice, upbeat smiling energetic podcast co-host.",
    pitchOffset: 1,
  },
  {
    id: "pod-f-yael",
    label: "יעל לוי — קול נשי עמוק ורגוע",
    defaultSpeakerName: "יעל",
    gender: "female",
    baseVoice: "Kore",
    roleLabel: "מומחית ומרצה",
    stylePrompt:
      "Deep calm poised Israeli Hebrew female voice, thoughtful reassuring warm radio storyteller.",
    pitchOffset: -1.5,
  },
  {
    id: "pod-f-tamar",
    label: "תמר מזרחי — מרגשת ומספרת סיפורים",
    defaultSpeakerName: "תמר",
    gender: "female",
    baseVoice: "Kore",
    roleLabel: "אורחת מספרת",
    stylePrompt:
      "Expressive emotionally rich Israeli Hebrew female storyteller voice, intimate authentic podcast conversation.",
    pitchOffset: 0.5,
  },
  {
    id: "pod-f-roni",
    label: "רוני ברק — שנונה, חדה ומצחיקה",
    defaultSpeakerName: "רוני",
    gender: "female",
    baseVoice: "Zephyr",
    roleLabel: "אורחת קלילה",
    stylePrompt:
      "Witty sharp lively Israeli Hebrew female voice, playful spontaneous podcast dialogue with natural humor.",
    pitchOffset: 0.5,
  },
];

export const PODCAST_TOPIC_PRESETS = [
  "העתיד של הבינה המלאכותית בישראל — הזדמנויות ואתגרים",
  "איך בונים עסק מצליח מאפס בעידן הדיגיטלי",
  "שיחה קלילה ומצחיקה על שגרת הבוקר וטיפים לחיים טובים",
  "מאחורי הקלעים של עולם התקשורת, הרדיו והפודקאסטים",
];

export const PODCAST_TONES = [
  "שיחה טבעית, זורמת ומרתקת",
  "קליל, צעיר ומלא הומור",
  "מקצועי, מעמיק ומלמד",
  "דיון סוער עם דעות מנוגדות",
];

export function getVoicesByGender(gender: PodcastGender): PodcastVoiceOption[] {
  return PODCAST_VOICES.filter((v) => v.gender === gender);
}
