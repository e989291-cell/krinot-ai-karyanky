import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, LiveServerMessage, Modality, Type } from "@google/genai";
import { WebSocket, WebSocketServer } from "ws";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const apiKey = process.env.GEMINI_API_KEY;

const ai = new GoogleGenAI({
  apiKey,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// speechMetadata and speechConfig require v1beta on SDK >= 3.0.0
const ttsAi = new GoogleGenAI({
  apiKey,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Live API (BidiGenerateContent) requires v1beta on SDK >= 3.0.0
const liveAi = new GoogleGenAI({
  apiKey,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Decisions API (gemini-decision-2) requires v1beta on SDK >= 3.2.0
const decisionsAi = new GoogleGenAI({
  apiKey,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const VALID_VOICES = new Set(["Kore", "Puck", "Charon", "Fenrir", "Zephyr"]);

function normalizeVoiceName(name: unknown): string {
  if (typeof name === "string" && VALID_VOICES.has(name)) {
    return name;
  }
  return "Kore";
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("API_KEY_INVALID") || raw.includes("400") && raw.includes("API key")) {
    return {
      status: 400,
      message: "מפתח ה-API אינו תקין. יש לבדוק את ההגדרה בחלונית Secrets בהגדרות.",
    };
  }
  if (raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return {
      status: 403,
      message: "אין הרשאה למפתח ה-API. יש לוודא שמפתח תקין מוגדר בהגדרות Secrets.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message: "חרגת ממכסת הבקשות הזמנית. נסה שוב בעוד מספר שניות.",
    };
  }
  return {
    status: 500,
    message: `שגיאה בעיבוד מול מנוע ה-AI: ${raw}`,
  };
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("400") || msg.includes("403") || msg.includes("404")) {
        throw err;
      }
      if (i < retries) {
        await new Promise((r) => setTimeout(r, 600 * (i + 1)));
      }
    }
  }
  throw lastError;
}

const app = express();
app.use(express.json({ limit: "100mb" }));

interface KeySlotStatus {
  envName: string;
  label: string;
  configured: boolean;
}

function getSupportingKeyStatus(): {
  supportingKeysCount: number;
  maxAllowedMultiplier: number;
  slots: KeySlotStatus[];
  extraKeysCount: number;
} {
  const uniqueKeys = new Set<string>();
  const isValidKey = (val: string | undefined): boolean => {
    const cleaned = (val || "").trim();
    return cleaned.length > 0 && !cleaned.startsWith("MY_GEMINI_API_KEY");
  };
  const addKey = (val: string | undefined): boolean => {
    const cleaned = (val || "").trim();
    if (isValidKey(cleaned)) {
      uniqueKeys.add(cleaned);
      return true;
    }
    return false;
  };

  const slots: KeySlotStatus[] = [
    {
      envName: "GEMINI_API_KEY",
      label: "מפתח ראשי (×1)",
      configured: addKey(process.env.GEMINI_API_KEY),
    },
  ];
  for (let i = 2; i <= 10; i++) {
    const envName = `GEMINI_API_KEY_${i}`;
    slots.push({
      envName,
      label: `מפתח נוסף #${i} (×${i})`,
      configured: addKey(process.env[envName]),
    });
  }

  let extraKeysCount = 0;
  const extraList = (process.env.GEMINI_EXTRA_API_KEYS || "").split(/[\s,;]+/);
  for (const k of extraList) {
    if (addKey(k)) {
      extraKeysCount += 1;
    }
  }

  const supportingKeysCount = uniqueKeys.size;
  const maxAllowedMultiplier = Math.max(1, Math.min(10, supportingKeysCount || 1));
  return { supportingKeysCount, maxAllowedMultiplier, slots, extraKeysCount };
}

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, hasKey: Boolean(process.env.GEMINI_API_KEY) });
});

// Server-side supporting API key status for strict quota expansion gating (never leaks key values)
app.get("/api/quota/keys-status", (_req, res) => {
  res.json(getSupportingKeyStatus());
});

// 1. Single-speaker TTS (Standard & Voice Design & Cloned Voice)
app.post("/api/tts/single", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(400).json({ error: "חסר מפתח GEMINI_API_KEY בהגדרות Secrets." });
      return;
    }
    const { text, voiceName, stylePrompt, model } = req.body as {
      text?: string;
      voiceName?: string;
      stylePrompt?: string;
      model?: string;
    };

    if (!text || !text.trim()) {
      res.status(400).json({ error: "יש להזין טקסט להקראה." });
      return;
    }

    const selectedModel =
      model === "gemini-3.8-flash-lite-tts"
        ? "gemini-3.8-flash-lite-tts"
        : "gemini-3.8-flash-tts";
    const resolvedVoice = normalizeVoiceName(voiceName);

    const response = await withRetry(() =>
      ttsAi.models.generateContent({
        model: selectedModel,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: text.trim(),
                ...(stylePrompt && stylePrompt.trim()
                  ? {
                      speechMetadata: {
                        style: stylePrompt.trim(),
                      },
                    }
                  : {}),
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: resolvedVoice },
            },
          },
        },
      })
    );

    const part = response.candidates?.[0]?.content?.parts?.[0];
    const base64Audio = part?.inlineData?.data;
    const mimeType = part?.inlineData?.mimeType || "audio/wav";

    if (!base64Audio) {
      res.status(502).json({ error: "מודל הקריינות לא החזיר שמע. נסה שוב עם טקסט ברור יותר." });
      return;
    }

    res.json({ audioBase64: base64Audio, mimeType });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2. Dual-speaker Podcast / Screenplay Dialogue TTS
app.post("/api/tts/dialogue", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(400).json({ error: "חסר מפתח GEMINI_API_KEY בהגדרות Secrets." });
      return;
    }

    const { lines, speakerA, speakerB } = req.body as {
      lines?: Array<{ speakerKey: "A" | "B"; text: string }>;
      speakerA?: { name: string; voiceName: string; stylePrompt: string };
      speakerB?: { name: string; voiceName: string; stylePrompt: string };
    };

    if (!lines || lines.length === 0 || !speakerA || !speakerB) {
      res.status(400).json({ error: "יש להזין שורות תסריט והגדרות לשני דוברים." });
      return;
    }

    const nameA = (speakerA.name || "דובר א").trim();
    const nameB = (speakerB.name || "דובר ב").trim();
    const safeNameB = nameB === nameA ? `${nameB} 2` : nameB;

    const parts = lines
      .filter((l) => l.text && l.text.trim())
      .map((l) => {
        const isA = l.speakerKey === "A";
        const spName = isA ? nameA : safeNameB;
        const spStyle = isA ? speakerA.stylePrompt : speakerB.stylePrompt;
        return {
          text: `${spName}: ${l.text.trim()}`,
          speechMetadata: {
            speaker: spName,
            style: spStyle || "Natural conversational Hebrew speaker",
          },
        };
      });

    if (parts.length === 0) {
      res.status(400).json({ error: "התסריט ריק. יש להוסיף לפחות שורה אחת עם טקסט." });
      return;
    }

    const response = await withRetry(() =>
      ttsAi.models.generateContent({
        model: "gemini-3.8-flash-tts",
        contents: [
          {
            role: "user",
            parts,
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: [
                {
                  speaker: nameA,
                  voiceConfig: {
                    prebuiltVoiceConfig: {
                      voiceName: normalizeVoiceName(speakerA.voiceName),
                    },
                  },
                },
                {
                  speaker: safeNameB,
                  voiceConfig: {
                    prebuiltVoiceConfig: {
                      voiceName: normalizeVoiceName(speakerB.voiceName),
                    },
                  },
                },
              ],
            },
          },
        },
      })
    );

    const part = response.candidates?.[0]?.content?.parts?.[0];
    const base64Audio = part?.inlineData?.data;
    const mimeType = part?.inlineData?.mimeType || "audio/wav";

    if (!base64Audio) {
      res.status(502).json({ error: "לא התקבל שמע מהפקת הדיאלוג. נסה לקצר מעט את השורות." });
      return;
    }

    res.json({ audioBase64: base64Audio, mimeType });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 3. Unlimited-Length Voice Cloning Acoustic Analysis (gemini-4-hydrogen)
app.post("/api/voice/clone", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(400).json({ error: "חסר מפתח GEMINI_API_KEY בהגדרות Secrets." });
      return;
    }

    const { audioBase64, mimeType, profileName } = req.body as {
      audioBase64?: string;
      mimeType?: string;
      profileName?: string;
    };

    if (!audioBase64) {
      res.status(400).json({ error: "לא התקבלה דגימת אודיו לשיבוט." });
      return;
    }

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || "audio/wav",
                data: audioBase64,
              },
            },
            {
              text: `Analyze this voice sample (any length, including multi-minute or full-length recordings) in forensic vocal detail so we can clone its speaking persona and acoustic signature for text-to-speech synthesis.
Choose the closest base voice from ONLY these 5 options:
- "Charon" (deep, warm, grounded male voice)
- "Fenrir" (rich, energetic, textured male voice)
- "Puck" (bright, youthful, expressive neutral/male voice)
- "Kore" (clear, poised, warm female voice)
- "Zephyr" (airy, gentle, expressive bright voice)

Provide:
1. recommendedVoiceName: one of Kore, Puck, Charon, Fenrir, Zephyr
2. detectedGender: "זכר", "נקבה", or "ניטרלי"
3. detectedLanguage: primary language heard (e.g. "עברית", "אנגלית")
4. pitchSemitones: subtle pitch shift between -3.5 and 3.5 to match the sample's fundamental pitch relative to the chosen base voice
5. speakingRate: relative tempo between 0.88 and 1.15
6. eqLowDb: bass warmth adjustment -4 to +4
7. eqMidDb: vocal presence adjustment -4 to +4
8. eqHighDb: air/crispness adjustment -4 to +4
9. hebrewSummary: concise 2-sentence Hebrew summary describing the speaker's vocal tone, depth, energy, and cadence
10. stylePrompt: detailed English Voice Design instruction (25-45 words) describing exact pitch, resonance, breathiness, articulation, pacing, warmth, and emotional inflection so TTS reproduces this persona accurately
11. transcriptSnippet: brief transcript or summary in the spoken language of what was said in the sample.`,
            },
          ],
        },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommendedVoiceName: { type: Type.STRING },
              detectedGender: { type: Type.STRING },
              detectedLanguage: { type: Type.STRING },
              pitchSemitones: { type: Type.NUMBER },
              speakingRate: { type: Type.NUMBER },
              eqLowDb: { type: Type.NUMBER },
              eqMidDb: { type: Type.NUMBER },
              eqHighDb: { type: Type.NUMBER },
              hebrewSummary: { type: Type.STRING },
              stylePrompt: { type: Type.STRING },
              transcriptSnippet: { type: Type.STRING },
            },
            required: [
              "recommendedVoiceName",
              "detectedGender",
              "detectedLanguage",
              "pitchSemitones",
              "speakingRate",
              "eqLowDb",
              "eqMidDb",
              "eqHighDb",
              "hebrewSummary",
              "stylePrompt",
              "transcriptSnippet",
            ],
          },
        },
      })
    );

    const rawText = (response.text ?? "{}").trim();
    const parsed = JSON.parse(rawText);

    res.json({
      profileName: profileName?.trim() || "קול משובט אישי",
      recommendedVoiceName: normalizeVoiceName(parsed.recommendedVoiceName),
      detectedGender: parsed.detectedGender || "ניטרלי",
      detectedLanguage: parsed.detectedLanguage || "עברית",
      pitchSemitones: Math.max(-4, Math.min(4, Number(parsed.pitchSemitones) || 0)),
      speakingRate: Math.max(0.85, Math.min(1.2, Number(parsed.speakingRate) || 1)),
      eqLowDb: Math.max(-5, Math.min(5, Number(parsed.eqLowDb) || 0)),
      eqMidDb: Math.max(-5, Math.min(5, Number(parsed.eqMidDb) || 0)),
      eqHighDb: Math.max(-5, Math.min(5, Number(parsed.eqHighDb) || 0)),
      hebrewSummary: parsed.hebrewSummary || "קול טבעי וברור עם דינמיקה מאוזנת.",
      stylePrompt:
        parsed.stylePrompt ||
        "Natural, articulate, expressive voice matching the reference cadence and warmth.",
      transcriptSnippet: parsed.transcriptSnippet || "",
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 4. AI Hebrew Script Writer (Single or Dual-Speaker Podcast)
app.post("/api/script/write", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(400).json({ error: "חסר מפתח GEMINI_API_KEY בהגדרות Secrets." });
      return;
    }

    const { topic, mode, tone } = req.body as {
      topic?: string;
      mode?: "single" | "dialogue";
      tone?: string;
    };

    if (!topic || !topic.trim()) {
      res.status(400).json({ error: "יש להזין נושא לכתיבת התסריט." });
      return;
    }

    if (mode === "dialogue") {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: `כתוב דיאלוג קצר, קולח וטבעי בעברית לפודקאסט בין שני מגישים (דובר א' ודובר ב') על הנושא: "${topic.trim()}".
טון מבוקש: ${tone || "אנרגטי, מעניין וזורם"}.
אורך: 5 עד 7 שורות קצרות. שלב בטבעיות מעט סימני הבעה נתמכים כמו <breath>, <laugh>, |yeah| או |mhm| במקומות מתאימים כדי שיישמע אמיתי.`,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                lines: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      speakerKey: { type: Type.STRING },
                      text: { type: Type.STRING },
                    },
                    required: ["speakerKey", "text"],
                  },
                },
              },
              required: ["lines"],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? "{}").trim());
      const cleanLines = Array.isArray(parsed.lines)
        ? parsed.lines.map((l: { speakerKey?: string; text?: string }, idx: number) => ({
            speakerKey: l.speakerKey === "B" || idx % 2 === 1 ? "B" : "A",
            text: String(l.text || ""),
          }))
        : [];
      res.json({ lines: cleanLines });
      return;
    }

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `כתוב טקסט קריינות מקצועי, מדויק וקולח בעברית (באורך 45 עד 85 מילים) על הנושא: "${topic.trim()}".
סגנון וטון: ${tone || "מקצועי, סוחף וברור"}.
החזר רק את טקסט הקריינות המוכן להקראה ללא כותרות או הסברים.`,
      })
    );

    res.json({ script: (response.text ?? "").trim() });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 4b. Multi-Speaker AI Podcast Script Writer (2 to 6 speakers, male/female/mixed)
app.post("/api/podcast/script", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(400).json({ error: "חסר מפתח GEMINI_API_KEY בהגדרות Secrets." });
      return;
    }

    const { topic, tone, lineCount, speakers } = req.body as {
      topic?: string;
      tone?: string;
      lineCount?: number;
      speakers?: Array<{ name: string; gender: "male" | "female"; roleLabel?: string }>;
    };

    if (!topic || !topic.trim()) {
      res.status(400).json({ error: "יש להזין נושא לפודקאסט." });
      return;
    }

    const cleanSpeakers =
      Array.isArray(speakers) && speakers.length >= 2
        ? speakers.slice(0, 6)
        : [
            { name: "נועם", gender: "male" as const, roleLabel: "מנחה" },
            { name: "מאיה", gender: "female" as const, roleLabel: "מגישת משנה" },
          ];

    const targetLines = Math.max(4, Math.min(20, Number(lineCount) || 10));
    const speakersDescription = cleanSpeakers
      .map(
        (s, idx) =>
          `דובר ${idx}: שם="${s.name}", מין=${s.gender === "female" ? "נקבה (אישה/בת)" : "זכר (גבר/בן)"}, תפקיד="${s.roleLabel || "משתתף"}"`
      )
      .join("\n");

    const prompt = `כתוב תסריט פודקאסט טבעי, חי ומרתק בעברית על הנושא: "${topic.trim()}".
טון וסגנון: ${tone || "שיחה טבעית, זורמת ומרתקת"}.
מספר שורות מבוקש: ${targetLines} שורות קצרות עד בינוניות (1-2 משפטים בכל שורה).

רשימת המשתתפים (הקפד לשתף את כולם בשיחה, ושים לב קפדני ללשון זכר/נקבה בעברית לפי המין של כל דובר!):
${speakersDescription}

הנחיות:
- השתמש באינדקס הדובר (speakerIndex מ-0 עד ${cleanSpeakers.length - 1}).
- אל תכתוב את שם הדובר בתוך שדה הטקסט עצמו — רק את מה שהדובר אומר בקול רם.
- שלב בטבעיות מדי פעם תגיות הבעה כמו <laugh>, <breath>, |yeah| או |mhm| כדי שהשיחה תישמע אנושית ואמיתית.
- החזר כותרת קצרה וקליטה לפרק בשדה title, ואת מערך השורות בשדה lines.`;

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: prompt,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              lines: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    speakerIndex: { type: "integer" },
                    text: { type: "string" },
                  },
                  required: ["speakerIndex", "text"],
                },
              },
            },
            required: ["title", "lines"],
          },
        },
      })
    );

    const parsed = JSON.parse((interaction.output_text ?? "{}").trim());
    const lines = Array.isArray(parsed.lines)
      ? parsed.lines.map(
          (l: { speakerIndex?: number; text?: string }, idx: number) => ({
            speakerIndex:
              typeof l.speakerIndex === "number" &&
              l.speakerIndex >= 0 &&
              l.speakerIndex < cleanSpeakers.length
                ? l.speakerIndex
                : idx % cleanSpeakers.length,
            text: String(l.text || "").trim(),
          })
        )
      : [];

    res.json({
      title: String(parsed.title || topic.trim()),
      lines: lines.filter((l: { text: string }) => l.text.length > 0),
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 5. Unlimited AI Music Composition (Structured Score + Lyrics via gemini-4-hydrogen -> Client Synth WAV)
app.post("/api/music/compose", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(400).json({ error: "חסר מפתח GEMINI_API_KEY בהגדרות Secrets." });
      return;
    }

    const { prompt, genre, mood, bpm, includeLyrics } = req.body as {
      prompt?: string;
      genre?: string;
      mood?: string;
      bpm?: number;
      includeLyrics?: boolean;
    };

    const targetBpm = Math.max(60, Math.min(160, Number(bpm) || 105));

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Compose an original musical arrangement JSON for a Web Audio synthesizer based on:
Prompt: "${prompt || "רקע מוזיקלי עשיר ומודרני"}"
Genre: "${genre || "פופ אלקטרוני"}"
Mood: "${mood || "מרומם ומלא השראה"}"
Target BPM: ${targetBpm}
Include Hebrew Lyrics: ${includeLyrics ? "Yes, write 2 short catchy verses + chorus in Hebrew suitable for spoken-singing or vocal overlay" : "No, return empty string for hebrewLyrics"}

Rules for the musical score:
- chordProgression: exactly 4 bars. Each bar has "midiNotes" (3 to 4 MIDI notes between 55 and 76 forming harmonious chords) and "bassNote" (1 MIDI note between 36 and 52 matching the chord root).
- melodyPattern: 12 to 20 melodic note events across a 32-step (2-bar) loop. Each item has: step (integer 0..31), midiNote (integer 60..84 in the same musical key), durationSteps (1..4), velocity (0.4..1.0).
- drumPattern: 3 arrays of exactly 16 numbers each ("kick", "snare", "hihat"), where each value is between 0 and 1 (0 = silent, 0.5-1.0 = hit).
- padPatch: one of "warm_pad", "cinematic_strings", "lofi_keys", "ambient_choir"
- leadPatch: one of "pluck", "synth_lead", "electric_piano", "bell"
- bassPatch: one of "sub_bass", "analog_bass", "plucked_bass"
- title: creative song title in Hebrew.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              bpm: { type: Type.NUMBER },
              padPatch: { type: Type.STRING },
              leadPatch: { type: Type.STRING },
              bassPatch: { type: Type.STRING },
              chordProgression: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    midiNotes: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                    bassNote: { type: Type.NUMBER },
                  },
                  required: ["midiNotes", "bassNote"],
                },
              },
              melodyPattern: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    step: { type: Type.NUMBER },
                    midiNote: { type: Type.NUMBER },
                    durationSteps: { type: Type.NUMBER },
                    velocity: { type: Type.NUMBER },
                  },
                  required: ["step", "midiNote", "durationSteps", "velocity"],
                },
              },
              drumPattern: {
                type: Type.OBJECT,
                properties: {
                  kick: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                  snare: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                  hihat: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                },
                required: ["kick", "snare", "hihat"],
              },
              hebrewLyrics: { type: Type.STRING },
            },
            required: [
              "title",
              "bpm",
              "padPatch",
              "leadPatch",
              "bassPatch",
              "chordProgression",
              "melodyPattern",
              "drumPattern",
              "hebrewLyrics",
            ],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? "{}").trim());
    res.json({
      title: parsed.title || "יצירה מוזיקלית חדשה",
      bpm: Math.max(60, Math.min(160, Number(parsed.bpm) || targetBpm)),
      padPatch: parsed.padPatch || "warm_pad",
      leadPatch: parsed.leadPatch || "pluck",
      bassPatch: parsed.bassPatch || "sub_bass",
      chordProgression: parsed.chordProgression || [],
      melodyPattern: parsed.melodyPattern || [],
      drumPattern: parsed.drumPattern || { kick: [], snare: [], hihat: [] },
      hebrewLyrics: parsed.hebrewLyrics || "",
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 6. Smart Hebrew Voiceover Wording & IVR Text Adapter
app.post("/api/script/adapt", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(400).json({ error: "חסר מפתח GEMINI_API_KEY בהגדרות Secrets." });
      return;
    }

    const { rawText, category, style, addNikud, businessName } = req.body as {
      rawText?: string;
      category?: string;
      style?: string;
      addNikud?: boolean;
      businessName?: string;
    };

    if (!rawText?.trim() && !businessName?.trim()) {
      res.status(400).json({ error: "יש להזין טקסט גולמי, רעיון או שם מערכת/עסק להתאמת מילים." });
      return;
    }

    const nikudDirective = addNikud
      ? "הוסף ניקוד חלקי ועדין במילים שעלולות להיקרא בשתי צורות (כמו שָׁלוֹם, הַקִּישׁוּ, מִשְׂרָד, שְׁלוּחָה) כדי להבטיח הגייה מושלמת בקריינות AI."
      : "כתוב בכתיב מלא, טבעי וברור להגייה ללא ניקוד מיותר.";

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `אתה קופירייטר וקריין מקצועי בכיר בעברית המתמחה בכתיבת מילים מותאמות במיוחד להקראה קולית ולמערכות נתב שיחות (כגון ימות המשיח פתרונות תקשורת).

קטגוריה מבוקשת: ${category || "קריינות כללית"}
סגנון וטון: ${style || "מכובד, ברור ונעים לאוזן"}
${businessName?.trim() ? `שם העסק / הקו / המערכת: "${businessName.trim()}"` : ""}
טקסט או פרטים שהמשתמש הזין:
"""
${(rawText || "").trim()}
"""

הנחיות חובה:
1. צור מילים מדויקות, קולחות וטבעיות להקראה בקול רם.
2. פרק ראשי תיבות או סימנים מסורבלים למילים קריאות (למשל "טל'" -> "טלפון", "ש\"ח" -> "שקלים", "1" -> "אחת" רק כשנוח או ספרה ברורה).
3. הוסף פיסוק נכון (פסיקים ונקודות) כדי שהקריין ינשום במקומות הנכונים ויישמע אנושי.
4. אם מדובר בנתב שיחות / ימות המשיח — נסח שלוחות בצורה ברורה ("ל... הקישו 1, ל... הקישו 2, לחזרה לתפריט הראשי הקישו סולמית").
5. ${nikudDirective}

החזר JSON עם:
- adaptedText: הטקסט המוכן והמושלם להקראה
- tips: 2 טיפים קצרים בעברית לשיפור ההגשה או ההתאמה לקו`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              adaptedText: { type: Type.STRING },
              tips: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ["adaptedText", "tips"],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? "{}").trim());
    res.json({
      adaptedText: String(parsed.adaptedText || "").trim(),
      tips: Array.isArray(parsed.tips) ? parsed.tips.map(String) : [],
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 7. Yemot HaMashiach (ימות המשיח פתרונות תקשורת) Direct IVR Audio Upload Proxy
app.post("/api/yemot/upload", async (req, res) => {
  try {
    const {
      serverType,
      username,
      password,
      extension,
      fileName,
      targetPath,
      audioBase64,
      convertAudio,
    } = req.body as {
      serverType?: "standard" | "private";
      username?: string;
      password?: string;
      extension?: string;
      fileName?: string;
      targetPath?: string;
      audioBase64?: string;
      convertAudio?: boolean;
    };

    if (!audioBase64) {
      res.status(400).json({ error: "לא נבחר קובץ קריינות להעלאה." });
      return;
    }

    const cleanUser = (username || "").trim().replace(/[\s-]/g, "");
    const cleanPass = (password || "").trim();
    if (!cleanUser || !cleanPass) {
      res.status(400).json({ error: "יש להזין מספר מערכת וסיסמה של ימות המשיח." });
      return;
    }

    const baseUrl =
      serverType === "private"
        ? "https://private.call2all.co.il/ym/api"
        : "https://www.call2all.co.il/ym/api";

    const rawFileName = (fileName || "M0000.wav").trim();
    const safeFileName = rawFileName.toLowerCase().endsWith(".wav")
      ? rawFileName
      : `${rawFileName}.wav`;

    const cleanExt = (extension || "").trim().replace(/^\/+|\/+$/g, "");
    const cleanPath =
      (targetPath || "").trim() ||
      (cleanExt ? `ivr2:/${cleanExt}/${safeFileName}` : `ivr2:/${safeFileName}`);

    // Direct stateless Yemot HaMashiach credentials auth (number:password) — no manual token needed
    const directAuth = `${cleanUser}:${cleanPass}`;

    const audioBytes = Buffer.from(audioBase64, "base64");
    const audioBlob = new Blob([audioBytes], { type: "audio/wav" });

    const formData = new FormData();
    formData.append("token", directAuth);
    formData.append("path", cleanPath);
    formData.append("convertAudio", convertAudio === false ? "0" : "1");
    formData.append("upload", audioBlob, safeFileName);

    const uploadResp = await fetch(`${baseUrl}/UploadFile`, {
      method: "POST",
      body: formData,
    });

    const uploadText = await uploadResp.text();
    let uploadJson: { responseStatus?: string; message?: string; [k: string]: unknown } = {};
    try {
      uploadJson = JSON.parse(uploadText);
    } catch {
      res.status(502).json({
        error: `תגובה לא צפויה משרת ימות המשיח (קוד ${uploadResp.status}).`,
      });
      return;
    }

    if (uploadJson.responseStatus !== "OK") {
      const yemotMsg = String(uploadJson.message || "");
      const friendlyError =
        yemotMsg.toLowerCase().includes("password") || yemotMsg.toLowerCase().includes("token")
          ? "מספר המערכת או הסיסמה שגויים. בדוק את הפרטים ונסה שוב."
          : yemotMsg || "העלאת הקובץ למערכת ימות המשיח נדחתה. ודא שהשלוחה ושם הקובץ תקינים.";
      res.status(400).json({ error: friendlyError });
      return;
    }

    res.json({
      ok: true,
      path: cleanPath,
      yemotResponse: uploadJson,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      error: `לא ניתן היה להתחבר לשרת ימות המשיח: ${msg}`,
    });
  }
});

// 8. Audio Transcription for DAW Word-Editing & Voice Replacement (gemini-3.5-transcribe via v1beta Interactions API)
app.post("/api/audio/transcribe", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(400).json({ error: "חסר מפתח GEMINI_API_KEY בהגדרות Secrets." });
      return;
    }

    const { audioBase64, mimeType } = req.body as {
      audioBase64?: string;
      mimeType?: string;
    };

    if (!audioBase64) {
      res.status(400).json({ error: "לא התקבל קובץ אודיו לתמלול." });
      return;
    }

    const cleanMime =
      typeof mimeType === "string" && mimeType.startsWith("audio/")
        ? mimeType
        : "audio/wav";

    const interaction = await withRetry(() =>
      ttsAi.interactions.create({
        model: "gemini-3.5-transcribe",
        input: [
          {
            type: "audio",
            data: audioBase64,
            mime_type: cleanMime,
          },
          {
            type: "text",
            text: "Transcribe this audio accurately in its spoken language (primarily Hebrew if spoken in Hebrew). Return only the spoken words with natural punctuation, without headers or explanations.",
          },
        ],
        store: false,
      })
    );

    const text = (interaction.output_text ?? "").trim();
    if (!text) {
      res.status(502).json({
        error: "לא זוהו מילים ברורות באודיו. ודא שההקלטה כוללת דיבור ברור ונסה שוב.",
      });
      return;
    }

    const words = text.split(/\s+/).filter(Boolean);
    res.json({ text, words });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 9. AI Hebrew Story Writer (up to 5/day base quota)
app.post("/api/story/create", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(400).json({ error: "חסר מפתח GEMINI_API_KEY בהגדרות Secrets." });
      return;
    }

    const { topic, genre, targetWords } = req.body as {
      topic?: string;
      genre?: string;
      targetWords?: number;
    };

    if (!topic || !topic.trim()) {
      res.status(400).json({ error: "יש להזין נושא או רעיון לסיפור." });
      return;
    }

    const wordsCount = Math.max(680, Math.min(1600, Number(targetWords) || 720));
    const approxMinutes = Math.max(5, Math.round(wordsCount / 135));

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: `כתוב סיפור מקורי, ארוך, עשיר, מרתק וסוחף בעברית המותאם במיוחד להקראה קולית באולפן.
נושא / רעיון: "${topic.trim()}"
סגנון וז'אנר: ${genre || "סיפור מרגש ומעניין"}
אורך חובה מינימלי: לפחות ${wordsCount} מילים (כ-${approxMinutes} דקות הקראה רציפה בקצב קריינות חם). אל תקצר ואל תסיים מוקדם!

מבנה מומלץ לסיפור ארוך ומלא:
1. פתיחה סוחפת והצגת הדמויות והעולם (כ-130 מילים)
2. השתלשלות עלילה עשירה עם פרטים, דיאלוגים טבעיים ורגעי הפתעה (כ-260 מילים)
3. שיא דרמטי או תגלית משמעותית (כ-180 מילים)
4. התרה, מסר ופרידה חמה ומרגשת (כ-150 מילים לפחות)

הנחיות:
- כתוב בעברית טבעית, חיה וברורה להקראה עם פסקאות נפרדות ופיסוק נשימה מדויק.
- שלב בעדינות מעט תגיות הבעה נתמכות בלבד כמו [warmly], [whispering], [dramatically] או <breath> כדי להחיות את הקריינות.
- החזר JSON הכולל שדה title (כותרת קצרה ומסקרנת לסיפור) ושדה story (גוף הסיפור המלא מוכן להקראה, ללא כותרות פרקים טכניות או מספור).`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              story: { type: "string" },
            },
            required: ["title", "story"],
          },
        },
      })
    );

    const parsed = JSON.parse((interaction.output_text ?? "{}").trim());
    const story = String(parsed.story || "").trim();
    if (!story) {
      res.status(502).json({ error: "לא הצלחנו ליצור סיפור כרגע. נסה שוב עם רעיון אחר." });
      return;
    }

    res.json({
      title: String(parsed.title || topic.trim().slice(0, 32)),
      story,
      wordCount: story.split(/\s+/).filter(Boolean).length,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 10. Multi-Turn Gemini Chatbot (gemini-helium / gemini-3.5-flash-lite — free-tier eligible)
app.post("/api/chat", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(400).json({ error: "חסר מפתח GEMINI_API_KEY בהגדרות Secrets." });
      return;
    }

    const { messages, systemInstruction, model } = req.body as {
      messages?: Array<{ role: "user" | "assistant"; text: string }>;
      systemInstruction?: string;
      model?: string;
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: "יש לשלוח הודעה אחת לפחות." });
      return;
    }

    const safeModel = model === "gemini-3.5-flash-lite" ? "gemini-3.5-flash-lite" : "gemini-helium";
    const safeSystem =
      typeof systemInstruction === "string" && systemInstruction.trim()
        ? systemInstruction.trim().slice(0, 1200)
        : "אתה עוזר אולפן חכם ומועיל של קרינקי. ענה בעברית ברורה, תמציתית ומקצועית.";

    // Replay multi-turn history statelessly with store: false
    const inputBlocks = messages
      .slice(-24)
      .filter((m) => m && typeof m.text === "string" && m.text.trim())
      .map((m) =>
        m.role === "assistant"
          ? { type: "model_output" as const, content: [{ type: "text" as const, text: m.text.trim() }] }
          : { type: "user_input" as const, content: [{ type: "text" as const, text: m.text.trim() }] }
      );

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: safeModel,
        input: inputBlocks,
        system_instruction: safeSystem,
        store: false,
      })
    );

    const reply = (interaction.output_text ?? "").trim();
    if (!reply) {
      res.status(502).json({ error: "לא התקבלה תשובה מהמודל." });
      return;
    }

    res.json({ reply, model: safeModel });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 11. Smart Semantic Search & Match (gemini-embedding-2 + cosine similarity)
function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

app.post("/api/search/match", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(400).json({ error: "חסר מפתח GEMINI_API_KEY בהגדרות Secrets." });
      return;
    }

    const { query, items } = req.body as {
      query?: string;
      items?: Array<{ id: string; title: string; text: string; kind?: string }>;
    };

    if (!query || !query.trim()) {
      res.status(400).json({ error: "יש להזין מילת חיפוש או תיאור." });
      return;
    }

    const safeItems = Array.isArray(items)
      ? items
          .slice(0, 40)
          .filter((it) => it && typeof it.id === "string" && typeof it.text === "string" && it.text.trim())
      : [];

    if (safeItems.length === 0) {
      res.json({ results: [] });
      return;
    }

    const contents = [
      query.trim(),
      ...safeItems.map((it) => `${it.title || ""}\n${it.text}`.slice(0, 1000)),
    ];

    const result = await withRetry(() =>
      ai.models.embedContent({
        model: "gemini-embedding-2",
        contents,
      })
    );

    const embeddings = result.embeddings ?? [];
    const queryVec = embeddings[0]?.values;
    if (!Array.isArray(queryVec) || queryVec.length === 0) {
      res.status(502).json({ error: "לא ניתן היה לחשב וקטורי חיפוש כרגע." });
      return;
    }

    const scored = safeItems
      .map((item, idx) => {
        const vec = embeddings[idx + 1]?.values;
        const score = Array.isArray(vec) && vec.length > 0 ? cosineSimilarity(queryVec, vec) : 0;
        return {
          id: item.id,
          title: item.title,
          kind: item.kind || "פריט",
          snippet: item.text.slice(0, 140),
          similarity: Math.max(0, Math.min(1, score)),
          percent: Math.round(Math.max(0, Math.min(1, score)) * 100),
        };
      })
      .sort((a, b) => b.similarity - a.similarity);

    res.json({ results: scored });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 12. Calibrated Sort, Score & Decide (gemini-decision-2 via Decisions API, v1beta)
app.post("/api/decide", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(400).json({ error: "חסר מפתח GEMINI_API_KEY בהגדרות Secrets." });
      return;
    }

    const { text } = req.body as { text?: string };
    if (!text || !text.trim()) {
      res.status(400).json({ error: "יש להזין טקסט או תסריט לבדיקה וניקוד." });
      return;
    }

    const qualityCriteria = [
      "לא ברור או דורש עריכה מלאה: חסרים פיסוק, זרימה או מסר ברור.",
      "סביר אך דורש ליטוש: מובן בעיקרו אך אפשר לשפר את הקצב והניסוח.",
      "טוב ומוכן להקראה: שפה טבעית, ברורה ונוחה לקריין.",
      "מצוין ומקצועי לשידור: ניסוח חד, מרגש וקצבי ברמת אולפן.",
    ];

    const result = await withRetry(() =>
      decisionsAi.decisions.create({
        model: "gemini-decision-2",
        input: text.trim().slice(0, 8000),
        questions: {
          broadcast_ready: {
            type: "noul",
            instructions: "Is this Hebrew script clearly written and ready to be recorded for broadcast or voiceover?",
            criteria: {
              true_description: "Well-formed, coherent, ready for voiceover narration.",
              false_description: "Incomplete, garbled, too short, or unready for recording.",
            },
          },
          has_cta: {
            type: "noul",
            instructions: "Does the text include a clear call to action (for example: call, click, visit, subscribe, press, or buy)?",
            criteria: {
              true_description: "Explicitly encourages the listener to take an action.",
              false_description: "Informational, narrative, or conversational without an explicit call to action.",
            },
          },
          category: {
            type: "choice",
            instructions: "Which audio studio category best matches this text?",
            criteria: {
              commercial: "Advertising, sales promotion, business announcement, or marketing.",
              news: "News report, update, bulletin, or current events.",
              podcast: "Conversational discussion, interview, or educational episode.",
              story: "Creative story, fable, drama, or narrative reading.",
              ivr: "Phone menu, greeting, hold message, or automated voice system.",
              other: "Anything outside these categories.",
            },
          },
          quality_score: {
            type: "score",
            instructions: "Rate the overall voiceover readiness, clarity, and vocal flow of this text.",
            criteria: qualityCriteria,
          },
        },
      })
    );

    if (!result.answers) {
      res.status(400).json({
        error: "הבדיקה נחסמה או לא החזירה תוצאות. נסה לנסח מחדש את הטקסט.",
      });
      return;
    }

    res.json({
      answers: result.answers,
      totalOutputTokens: result.usage?.total_output_tokens ?? 0,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Helper to safely send JSON over WebSocket
function wsSend(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

async function attachLiveVoiceBridge(clientWs: WebSocket, url: URL) {
  if (!process.env.GEMINI_API_KEY) {
    wsSend(clientWs, { error: "חסר מפתח GEMINI_API_KEY בהגדרות Secrets." });
    clientWs.close();
    return;
  }

  const voice = normalizeVoiceName(url.searchParams.get("voice") || "Zephyr");
  const systemInstruction =
    (url.searchParams.get("system") || "").trim().slice(0, 600) ||
    "אתה עוזר קולי חכם, ידידותי ומקצועי באולפן קרינקי. דבר בעברית טבעית, חמה ותמציתית.";

  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  try {
    session = await liveAi.live.connect({
      model: "gemini-4-live",
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction,
      },
      callbacks: {
        onopen: () => wsSend(clientWs, { status: "connected" }),
        onmessage: (message: LiveServerMessage) => {
          const content = message.serverContent;
          if (content?.inputTranscription?.text) {
            wsSend(clientWs, { inputTranscript: content.inputTranscription.text });
          }
          if (content?.outputTranscription?.text) {
            wsSend(clientWs, { outputTranscript: content.outputTranscription.text });
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              wsSend(clientWs, { audio: part.inlineData.data });
            }
          }
          if (content?.interrupted) {
            wsSend(clientWs, { interrupted: true });
          }
        },
        onerror: (e: unknown) => {
          wsSend(clientWs, { error: e instanceof Error ? e.message : "שגיאה בחיבור השיחה הקולית." });
        },
        onclose: () => {
          wsSend(clientWs, { status: "closed" });
        },
      },
    });
  } catch (err) {
    wsSend(clientWs, { error: formatApiError(err).message });
    clientWs.close();
    return;
  }

  clientWs.on("message", (data) => {
    try {
      const msg = JSON.parse(data.toString());
      if (msg.audio && session) {
        session.sendRealtimeInput({
          audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" },
        });
      }
      if (msg.text && session) {
        session.sendRealtimeInput({ text: String(msg.text) });
      }
    } catch {
      // ignore malformed frame
    }
  });

  clientWs.on("close", () => {
    try {
      session?.close();
    } catch {
      // ignore
    }
  });
}

async function attachLiveTranslateBridge(clientWs: WebSocket, url: URL) {
  if (!process.env.GEMINI_API_KEY) {
    wsSend(clientWs, { error: "חסר מפתח GEMINI_API_KEY בהגדרות Secrets." });
    clientWs.close();
    return;
  }

  const targetLang = (url.searchParams.get("target") || "en").trim().slice(0, 12);
  const voiceParam = url.searchParams.get("voice") || "";

  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  try {
    session = await liveAi.live.connect({
      model: "gemini-4-live-translate",
      config: {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        translationConfig: {
          targetLanguageCode: targetLang,
          echoTargetLanguage: false,
        },
        ...(voiceParam && VALID_VOICES.has(voiceParam)
          ? { speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceParam } } } }
          : {}),
      },
      callbacks: {
        onopen: () => wsSend(clientWs, { status: "connected" }),
        onmessage: (message: LiveServerMessage) => {
          const content = message.serverContent;
          if (content?.inputTranscription?.text) {
            wsSend(clientWs, { inputTranscript: content.inputTranscription.text });
          }
          if (content?.outputTranscription?.text) {
            wsSend(clientWs, { outputTranscript: content.outputTranscription.text });
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              wsSend(clientWs, { audio: part.inlineData.data });
            }
          }
        },
        onerror: (e: unknown) => {
          wsSend(clientWs, { error: e instanceof Error ? e.message : "שגיאה בתרגום החי." });
        },
        onclose: () => {
          wsSend(clientWs, { status: "closed" });
        },
      },
    });
  } catch (err) {
    wsSend(clientWs, { error: formatApiError(err).message });
    clientWs.close();
    return;
  }

  clientWs.on("message", (data) => {
    try {
      const msg = JSON.parse(data.toString());
      if (msg.audio && session) {
        session.sendRealtimeInput({
          audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" },
        });
      }
    } catch {
      // ignore malformed frame
    }
  });

  clientWs.on("close", () => {
    try {
      session?.close();
    } catch {
      // ignore
    }
  });
}

async function attachLiveTranscribeBridge(clientWs: WebSocket, url: URL) {
  if (!process.env.GEMINI_API_KEY) {
    wsSend(clientWs, { error: "חסר מפתח GEMINI_API_KEY בהגדרות Secrets." });
    clientWs.close();
    return;
  }

  const lang = (url.searchParams.get("lang") || "").trim();
  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  try {
    session = await liveAi.live.connect({
      model: "gemini-3.5-transcribe-live",
      config: {
        responseModalities: [Modality.TEXT],
        inputAudioTranscription: {
          languageCodes: lang ? [lang] : [],
        },
      },
      callbacks: {
        onopen: () => wsSend(clientWs, { status: "connected" }),
        onmessage: (message: LiveServerMessage) => {
          const content = message.serverContent;
          if (content?.interimInputTranscription?.text) {
            wsSend(clientWs, { interimTranscript: content.interimInputTranscription.text });
          }
          if (content?.inputTranscription?.text) {
            wsSend(clientWs, { transcript: content.inputTranscription.text });
          }
        },
        onerror: (e: unknown) => {
          wsSend(clientWs, { error: e instanceof Error ? e.message : "שגיאה בתמלול החי." });
        },
        onclose: () => {
          wsSend(clientWs, { status: "closed" });
        },
      },
    });
  } catch (err) {
    wsSend(clientWs, { error: formatApiError(err).message });
    clientWs.close();
    return;
  }

  clientWs.on("message", (data) => {
    try {
      const msg = JSON.parse(data.toString());
      if (msg.audio && session) {
        session.sendRealtimeInput({
          audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" },
        });
      }
    } catch {
      // ignore malformed frame
    }
  });

  clientWs.on("close", () => {
    try {
      session?.close();
    } catch {
      // ignore
    }
  });
}

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req, socket, head) => {
    try {
      const parsedUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      const pathname = parsedUrl.pathname;
      if (
        pathname === "/ws/live" ||
        pathname === "/ws/translate" ||
        pathname === "/ws/transcribe"
      ) {
        wss.handleUpgrade(req, socket, head, (ws) => {
          if (pathname === "/ws/live") {
            void attachLiveVoiceBridge(ws, parsedUrl);
          } else if (pathname === "/ws/translate") {
            void attachLiveTranslateBridge(ws, parsedUrl);
          } else {
            void attachLiveTranscribeBridge(ws, parsedUrl);
          }
        });
      }
    } catch {
      socket.destroy();
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
