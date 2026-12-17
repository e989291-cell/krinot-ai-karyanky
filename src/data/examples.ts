import { BaseGeminiVoice } from "../types/studio";

export interface ScriptExample {
  id: string;
  title: string;
  category: string;
  mode: "single" | "dialogue";
  text?: string;
  dialogueLines?: Array<{ speakerKey: "A" | "B"; text: string }>;
  suggestedStyle?: string;
}

export const VOICEOVER_EXAMPLES: ScriptExample[] = [
  {
    id: "yemot-main-ivr",
    title: "נתב שיחות לימות המשיח",
    category: "ימות המשיח · תפריט ראשי",
    mode: "single",
    text: "שלום וברכה, הגעתם לקו המידע והשירות המרכזי. לשמיעת הודעות ועדכונים שוטפים, הקישו 1. לשיעורים ותכנים מוקלטים, הקישו 2. להשארת הודעה למערכת או ליצירת קשר עם המשרד, הקישו 3. לשמיעה חוזרת של התפריט, הקישו כוכבית.",
    suggestedStyle: "ברור, מכובד, איטי ומאורגן כמו קריין נתב שיחות מקצועי",
  },
  {
    id: "yemot-shabbat",
    title: "הודעת שבת וחג למערכת",
    category: "ימות המשיח · זמני פעילות",
    mode: "single",
    text: "שלום רב. מערכת המענה הטלפוני סגורה כעת לרגל שבת קודש. נשמח לעמוד לשירותכם מיד בצאת השבת ובמהלך ימות השבוע בין השעות תשע בבוקר לשש בערב. שבת שלום ומבורך.",
    suggestedStyle: "חמים, רגוע ומכובד",
  },
  {
    id: "business-ad",
    title: "פרסומת שיווקית סוחפת",
    category: "פרסומת ורדיו",
    mode: "single",
    text: "רוצים לשדרג את העסק שלכם עוד היום? הכירו את השירות החדש שחוסך לכם שעות של עבודה בכל שבוע! מהיר, מדויק ובליווי אישי מלא. השאירו פרטים עכשיו וקבלו הדגמה חינם ללא התחייבות.",
    suggestedStyle: "נלהב, חד, אנרגטי וקצבי לפרסומת",
  },
  {
    id: "phone-reminder",
    title: "הודעת תזכורת וצנתוק",
    category: "ימות המשיח · הודעת תפוצה",
    mode: "single",
    text: "שלום וברכה, זוהי תזכורת חשובה! הערב בשעה שמונה בדיוק יתקיים המפגש המרכזי באולם הגדול. הכניסה חופשית ומצפים לראות את כולכם. לאישור הגעה הקישו 1.",
    suggestedStyle: "ידידותי, ברור ומזמין",
  },
  {
    id: "podcast-dual",
    title: "פתיח פודקאסט דו-קולי",
    category: "פודקאסט · שני דוברים",
    mode: "dialogue",
    dialogueLines: [
      {
        speakerKey: "A",
        text: "שלום לכולם וברוכים הבאים לפרק חדש של קרינקי! <breath> היום יש לנו נושא מרתק במיוחד.",
      },
      {
        speakerKey: "B",
        text: "|yeah| חיכיתי לפרק הזה כל השבוע! ספר למאזינים איך אפשר להרים מערכת קולית שלמה בחמש דקות <laugh>.",
      },
      {
        speakerKey: "A",
        text: "זה פשוט מדהים — כותבים מילים מתאימות, בוחרים קריין, משלבים מוזיקת רקע ומעלים ישר לקו הטלפון.",
      },
    ],
  },
  {
    id: "lesson-intro",
    title: "פתיח לשיעור ותוכן קולי",
    category: "קו תוכן ושיעורים",
    mode: "single",
    text: "ברוכים הבאים לקו השיעורים היומי. בדקות הקרובות נצלול יחד לנושא מרתק שיעניק לכם כלים מעשיים ליום יום. שבו בנוח, והאזנה נעימה ומועילה.",
    suggestedStyle: "נינוח, רך, ברור ומעורר השראה",
  },
];

export interface CloneDemoPreset {
  id: string;
  label: string;
  description: string;
  voiceName: BaseGeminiVoice;
  stylePrompt: string;
  sampleText: string;
}

export const CLONE_DEMO_PRESETS: CloneDemoPreset[] = [
  {
    id: "demo-male-radio",
    label: "דוגמת קריין רדיופוני עמוק",
    description: "קול גברי סמכותי וחם · מוכן לבדיקת שיבוט מיידית",
    voiceName: "Charon",
    stylePrompt: "Deep warm resonant Israeli Hebrew radio announcer with calm authoritative tone",
    sampleText: "שלום וברכה, זוהי דגימת קול מקצועית מאולפן קרינקי. הקול הזה מדגים עומק, יציבות והגייה ברורה בעברית עבור מערכות טלפון וקריינות.",
  },
  {
    id: "demo-male-warm-ivr",
    label: "דוגמת קריין חם לנתב שיחות",
    description: "קול גברי נעים, ברור ומכובד · מושלם לנתבי שיחות ימות המשיח",
    voiceName: "Fenrir",
    stylePrompt: "Clear warm friendly dignified Israeli Hebrew male voice for IVR phone menus",
    sampleText: "שלום וברכה, הגעתם לאולפן קרינקי. זוהי דגימת קול גברית איכותית וברורה המאפשרת לכם להתנסות בשיבוט קול והקראת כל טקסט שתבחרו.",
  },
  {
    id: "demo-male-energetic",
    label: "דוגמת מגיש צעיר ואנרגטי",
    description: "קול צעיר ודינמי · מעולה לפרסומות ופודקאסטים",
    voiceName: "Puck",
    stylePrompt: "Bright youthful energetic Israeli Hebrew presenter with crisp lively delivery",
    sampleText: "היי חברים! כאן מדגימים קול צעיר, אנרגטי וקצבי במיוחד. ברגע שמשבטים את הדגימה הזו, אפשר להקריא איתה כל פרסומת או הודעה.",
  },
];

export interface MusicExamplePreset {
  id: string;
  title: string;
  subtitle: string;
  prompt: string;
  genre: string;
  mood: string;
  bpm: number;
  durationSec: number;
  includeLyrics: boolean;
}

export const MUSIC_EXAMPLES: MusicExamplePreset[] = [
  {
    id: "hold-yemot",
    title: "מוזיקת המתנה לימות המשיח",
    subtitle: "נעימה רגועה ומכובדת לקו טלפון (M0001)",
    prompt: "מוזיקת המתנה טלפונית נעימה, נקייה ורגועה עם פסנתר חשמלי רך ופאד חם",
    genre: "אמביינט ומדיטציה",
    mood: "רגוע וחמים",
    bpm: 85,
    durationSec: 30,
    includeLyrics: false,
  },
  {
    id: "podcast-opener",
    title: "פתיח לפודקאסט מודרני",
    subtitle: "קצבי, מזמין ונקי לדיבור מעליו",
    prompt: "מוזיקת פתיחה אופטימית ומודרנית לפודקאסט עם ביט עדין ומלודיה נעימה",
    genre: "פופ ישראלי מודרני",
    mood: "מרומם ומלא השראה",
    bpm: 110,
    durationSec: 30,
    includeLyrics: false,
  },
  {
    id: "promo-jingle",
    title: "ג'ינגל לפרסומת שיווקית",
    subtitle: "אנרגטי וחד עם שירה בעברית",
    prompt: "ג'ינגל פרסומת קצבי, שמח וסוחף לעסק מוביל",
    genre: "אלקטרוני וסינתיסייזר",
    mood: "אנרגטי וסוחף",
    bpm: 120,
    durationSec: 30,
    includeLyrics: true,
  },
  {
    id: "lesson-bg",
    title: "רקע שקט לשיעור או סיפור",
    subtitle: "אווירה רכה שלא מפריעה לקריין",
    prompt: "מוזיקת רקע עדינה ומינימליסטית להרצאה וסיפור מוקלט",
    genre: "Lo-Fi רגוע לרקע",
    mood: "מינימליסטי ויוקרתי",
    bpm: 80,
    durationSec: 45,
    includeLyrics: false,
  },
];

export const YEMOT_CATEGORIES = [
  "נתב שיחות ראשי (ימות המשיח)",
  "הודעת פתיחה לעסק",
  "הודעת שבת וחג / שעות סגירה",
  "שלוחת שיעורים ותוכן קולי",
  "הודעת תפוצה וצנתוק",
  "פרסומת שיווקית קצרה",
  "קריינות כללית ושיפור ניסוח",
];

export interface YemotMessageOption {
  id: string;
  label: string;
  fileName: string;
  description: string;
}

export const YEMOT_MESSAGE_TYPES: YemotMessageOption[] = [
  {
    id: "M0000",
    label: "הודעת תפריט ראשי / כניסה לשלוחה",
    fileName: "M0000.wav",
    description: "הקריינות הראשונה שמושמעת כשנכנסים לקו או לשלוחה",
  },
  {
    id: "M0001",
    label: "מוזיקת המתנה למערכת",
    fileName: "M0001.wav",
    description: "מוזיקת רקע או הודעה בזמן המתנה במערכת",
  },
  {
    id: "M1000",
    label: "הודעת ברוכים הבאים מיוחדת",
    fileName: "M1000.wav",
    description: "פתיח ברוכים הבאים בתחילת המערכת",
  },
  {
    id: "M1002",
    label: "הודעת בחירה שגויה",
    fileName: "M1002.wav",
    description: "מושמעת כשהמאזין מקיש מקש לא קיים",
  },
  {
    id: "M1009",
    label: "הודעה לפני הקלטת הודעה",
    fileName: "M1009.wav",
    description: "הנחיה למאזין להקליט הודעה לאחר הצליל",
  },
  {
    id: "M1010",
    label: "תפריט אישור הקלטה",
    fileName: "M1010.wav",
    description: "לאישור הקישו 1, לשמיעה חוזרת הקישו 2...",
  },
  {
    id: "M1020",
    label: "הודעת שבת / שעות סגירה",
    fileName: "M1020.wav",
    description: "הודעה כאשר הקו או העסק סגורים",
  },
  {
    id: "M1050",
    label: "הודעת המתנה להעברת שיחה",
    fileName: "M1050.wav",
    description: "מושמעת בזמן העברת שיחה לנציג",
  },
  {
    id: "M1101",
    label: "בקשת הקלטת שם",
    fileName: "M1101.wav",
    description: "בקשה מהמאזין לומר את שמו המלא",
  },
  {
    id: "000",
    label: "קובץ השמעה ראשון בשלוחה (000)",
    fileName: "000.wav",
    description: "השמעת תוכן או שיעור ראשון בשלוחת השמעת קבצים",
  },
  {
    id: "001",
    label: "קובץ השמעה שני בשלוחה (001)",
    fileName: "001.wav",
    description: "השמעת תוכן או שיעור שני בשלוחת השמעת קבצים",
  },
  {
    id: "custom",
    label: "הודעה אחרת — שם קובץ לבחירתי",
    fileName: "",
    description: "הקלד בעצמך כל מספר הודעה או שם קובץ שתרצה",
  },
];

export const YEMOT_PATH_PRESETS = [
  {
    label: "ראשי (/)",
    extension: "",
  },
  {
    label: "שלוחה 1",
    extension: "1",
  },
  {
    label: "שלוחה 2",
    extension: "2",
  },
  {
    label: "שלוחה 3",
    extension: "3",
  },
  {
    label: "שלוחה 1/1",
    extension: "1/1",
  },
];

