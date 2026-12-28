import {
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileAudio,
  Languages,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getFeaturedHebrewVoices } from "../data/voiceMatrix";
import { AudioAsset, BaseGeminiVoice } from "../types/studio";
import { float32ToPcm16Base64, GaplessPcmPlayer, getWebSocketUrl } from "../utils/liveAudio";

interface AIHubStudioProps {
  assets: AudioAsset[];
  onSendTextToVoiceover?: (text: string) => void;
}

type HubSection = "chat" | "live_voice" | "translate" | "transcribe" | "search" | "decide";

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
}

interface MatchResult {
  id: string;
  title: string;
  kind: string;
  snippet: string;
  similarity: number;
  percent: number;
}

interface DecisionResponse {
  answers: {
    broadcast_ready?: { type: "noul"; noul: number; confidence: number };
    has_cta?: { type: "noul"; noul: number; confidence: number };
    category?: { type: "choice"; choice: string; confidence: number; probabilities: Record<string, number> };
    quality_score?: {
      type: "score";
      score: number;
      confidence: number;
      legend: Record<string, string>;
      probabilities: Record<string, number>;
    };
  };
  totalOutputTokens: number;
}

const CHAT_ROLES = [
  {
    id: "director",
    label: "במאי קריינות ואולפן",
    prompt:
      "אתה במאי קריינות ומפיק סאונד בכיר באולפן קרינקי. עזור למשתמש לשפר טקסטים, לדייק הבעות קול, לבחור קצב וטון, ולכתוב פתיחים וטקסטים סוחפים בעברית.",
  },
  {
    id: "scriptwriter",
    label: "תסריטאי פרסומות ופודקאסטים",
    prompt:
      "אתה תסריטאי קריאייטיב מעולה בעברית. כתוב תסריטים קצרים, חדים ומוכנים להקראה עבור פרסומות, מרכזיות, פודקאסטים וסיפורים.",
  },
  {
    id: "sound_expert",
    label: "מומחה מיקס וסאונד",
    prompt:
      "אתה מהנדס סאונד מומחה. הסבר בעברית פשוטה וברורה איך לכוון EQ בן 10 ערוצים, קומפרסור, הדהוד והנמכת מוזיקה (Ducking).",
  },
  {
    id: "general",
    label: "עוזר כללי חכם",
    prompt:
      "אתה עוזר אולפן חכם, אדיב ותמציתי. ענה תמיד בעברית ברורה ומועילה.",
  },
];

const TRANSLATE_LANGUAGES = [
  { code: "en", label: "אנגלית (English)" },
  { code: "he", label: "עברית (Hebrew)" },
  { code: "fr", label: "צרפתית (Français)" },
  { code: "es", label: "ספרדית (Español)" },
  { code: "ar", label: "ערבית (العربية)" },
  { code: "ru", label: "רוסית (Русский)" },
  { code: "de", label: "גרמנית (Deutsch)" },
  { code: "it", label: "איטלקית (Italiano)" },
  { code: "pt", label: "פורטוגזית (Português)" },
  { code: "ja", label: "יפנית (日本語)" },
];

const CATEGORY_LABELS: Record<string, string> = {
  commercial: "פרסומת ושיווק",
  news: "חדשות ועדכונים",
  podcast: "פודקאסט ושיחה",
  story: "סיפור ודרמה",
  ivr: "מרכזייה ומענה קולי",
  other: "אחר",
};

const LIVE_VOICES: BaseGeminiVoice[] = ["Zephyr", "Kore", "Puck", "Charon", "Fenrir"];

const SECTION_TABS: Array<{ id: HubSection; label: string; icon: typeof MessageSquare }> = [
  { id: "chat", label: "צ׳אט חכם", icon: MessageSquare },
  { id: "live_voice", label: "שיחה קולית", icon: Mic },
  { id: "translate", label: "תרגום חי", icon: Languages },
  { id: "transcribe", label: "תמלול חי וקבצים", icon: FileAudio },
  { id: "search", label: "חיפוש חכם", icon: Search },
  { id: "decide", label: "מיון וניקוד", icon: ClipboardCheck },
];

export default function AIHubStudio({ assets }: AIHubStudioProps) {
  const [section, setSection] = useState<HubSection>("chat");

  // Shared copy feedback
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1800);
  };

  // ====== 1. Chatbot State ======
  const [chatModel, setChatModel] = useState<"gemini-helium" | "gemini-3.5-flash-lite">("gemini-helium");
  const [chatRoleId, setChatRoleId] = useState(CHAT_ROLES[0].id);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "שלום! אני העוזר החכם של קרינקי. אפשר להתייעץ איתי על תסריטים, בחירת קול, ניסוח פרסומות או כיוון סאונד ב-EQ.",
    },
  ]);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const handleSendChat = async () => {
    const trimmed = chatInput.trim();
    if (!trimmed || isChatLoading) return;
    const nextHistory: ChatMessage[] = [...chatMessages, { role: "user", text: trimmed }];
    setChatMessages(nextHistory);
    setChatInput("");
    setChatError(null);
    setIsChatLoading(true);
    try {
      const role = CHAT_ROLES.find((r) => r.id === chatRoleId) || CHAT_ROLES[0];
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextHistory,
          systemInstruction: role.prompt,
          model: chatModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בקבלת תשובה מהצ׳אט.");
      setChatMessages((prev) => [...prev, { role: "assistant", text: data.reply }]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "שגיאה בשליחת הודעה.");
    } finally {
      setIsChatLoading(false);
    }
  };

  // ====== Shared Live Mic Session Controller (Voice Chat, Translate, Live Transcribe) ======
  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playerRef = useRef<GaplessPcmPlayer | null>(null);

  const [activeLiveMode, setActiveLiveMode] = useState<"none" | "voice" | "translate" | "transcribe">("none");
  const [liveStatus, setLiveStatus] = useState<string>("");
  const [liveError, setLiveError] = useState<string | null>(null);

  // Live voice chat
  const [liveVoiceName, setLiveVoiceName] = useState<BaseGeminiVoice>("Zephyr");
  const [voiceUserText, setVoiceUserText] = useState("");
  const [voiceModelText, setVoiceModelText] = useState("");

  // Live translation
  const [targetLang, setTargetLang] = useState("en");
  const [mirrorVoice, setMirrorVoice] = useState(true);
  const [transSourceText, setTransSourceText] = useState("");
  const [transTargetText, setTransTargetText] = useState("");

  // Live + file transcription
  const [liveFinalTranscript, setLiveFinalTranscript] = useState("");
  const [liveInterimTranscript, setLiveInterimTranscript] = useState("");
  const [fileTranscript, setFileTranscript] = useState("");
  const [isTranscribingFile, setIsTranscribingFile] = useState(false);

  const stopLiveSession = () => {
    try {
      processorRef.current?.disconnect();
      processorRef.current = null;
    } catch {
      // ignore
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (inputCtxRef.current && inputCtxRef.current.state !== "closed") {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    playerRef.current?.dispose();
    playerRef.current = null;
    setActiveLiveMode("none");
    setLiveStatus("");
  };

  useEffect(() => {
    return () => {
      stopLiveSession();
    };
  }, []);

  const startLiveSession = async (mode: "voice" | "translate" | "transcribe") => {
    stopLiveSession();
    setLiveError(null);
    setLiveStatus("מתחבר...");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      const params: Record<string, string> = {};
      let wsPath = "/ws/live";
      if (mode === "voice") {
        wsPath = "/ws/live";
        params.voice = liveVoiceName;
        setVoiceUserText("");
        setVoiceModelText("");
      } else if (mode === "translate") {
        wsPath = "/ws/translate";
        params.target = targetLang;
        if (!mirrorVoice) params.voice = liveVoiceName;
        setTransSourceText("");
        setTransTargetText("");
      } else {
        wsPath = "/ws/transcribe";
        setLiveInterimTranscript("");
      }

      const ws = new WebSocket(getWebSocketUrl(wsPath, params));
      wsRef.current = ws;

      if (mode === "voice" || mode === "translate") {
        playerRef.current = new GaplessPcmPlayer();
      }

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.error) {
            setLiveError(msg.error);
            stopLiveSession();
            return;
          }
          if (msg.status === "connected") {
            setLiveStatus("מחובר ופעיל — דבר כעת");
          }
          if (msg.audio && playerRef.current) {
            void playerRef.current.enqueue(msg.audio);
          }
          if (msg.interrupted && playerRef.current) {
            playerRef.current.clear();
          }
          if (mode === "voice") {
            if (msg.inputTranscript) setVoiceUserText((p) => `${p} ${msg.inputTranscript}`.trim());
            if (msg.outputTranscript) setVoiceModelText((p) => `${p} ${msg.outputTranscript}`.trim());
          } else if (mode === "translate") {
            if (msg.inputTranscript) setTransSourceText((p) => `${p} ${msg.inputTranscript}`.trim());
            if (msg.outputTranscript) setTransTargetText((p) => `${p} ${msg.outputTranscript}`.trim());
          } else if (mode === "transcribe") {
            if (msg.interimTranscript) setLiveInterimTranscript(msg.interimTranscript);
            if (msg.transcript) {
              setLiveFinalTranscript((p) => `${p} ${msg.transcript}`.trim());
              setLiveInterimTranscript("");
            }
          }
        } catch {
          // ignore malformed msg
        }
      };

      ws.onclose = () => {
        setActiveLiveMode((curr) => (curr === mode ? "none" : curr));
        setLiveStatus("");
      };

      ws.onerror = () => {
        setLiveError("לא ניתן היה לפתוח חיבור חי לשרת. בדוק את מפתח ה-API ב-Secrets.");
        stopLiveSession();
      };

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      inputCtxRef.current = inputCtx;
      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        const sock = wsRef.current;
        if (!sock || sock.readyState !== WebSocket.OPEN) return;
        const base64 = float32ToPcm16Base64(e.inputBuffer.getChannelData(0));
        sock.send(JSON.stringify({ audio: base64 }));
      };

      source.connect(processor);
      processor.connect(inputCtx.destination);
      setActiveLiveMode(mode);
    } catch (err) {
      setLiveError(
        err instanceof Error
          ? err.message
          : "לא ניתנה הרשאה למיקרופון או שנכשלה פתיחת השיחה החיה."
      );
      stopLiveSession();
    }
  };

  const handleUploadTranscribeFile = async (file: File | undefined) => {
    if (!file) return;
    setLiveError(null);
    setIsTranscribingFile(true);
    try {
      const reader = new FileReader();
      const base64 = await new Promise<string>((resolve, reject) => {
        reader.onload = () => {
          const res = String(reader.result || "");
          resolve(res.split(",")[1] || "");
        };
        reader.onerror = () => reject(new Error("שגיאה בקריאת הקובץ."));
        reader.readAsDataURL(file);
      });
      const res = await fetch("/api/audio/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audioBase64: base64, mimeType: file.type || "audio/wav" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בתמלול הקובץ.");
      setFileTranscript(data.text || "");
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : "שגיאה בתמלול הקובץ.");
    } finally {
      setIsTranscribingFile(false);
    }
  };

  // ====== 5. Smart Search & Match (gemini-embedding-2) ======
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<MatchResult[]>([]);

  const featuredVoices = useMemo(() => getFeaturedHebrewVoices(), []);
  const searchablePool = useMemo(() => {
    const assetItems = assets.slice(0, 20).map((a) => ({
      id: a.id,
      title: a.title,
      kind:
        a.type === "music"
          ? "מוזיקה"
          : a.type === "story"
            ? "סיפור"
            : a.type === "dialogue"
              ? "פודקאסט / דיאלוג"
              : a.type === "uploaded"
                ? "קובץ שהועלה"
                : "קריינות",
      text: `${a.subtitle || ""} ${a.lyrics || ""}`.trim() || a.title,
    }));
    const voiceItems = featuredVoices.slice(0, 12).map((v) => ({
      id: `voice-${v.id}`,
      title: `${v.displayName} (#${v.voiceNumber})`,
      kind: `קריין · ${v.tierLabel}`,
      text: `${v.useCaseLabel} ${v.archetypeLabel} ${v.emotionLabel} ${v.bestForSummary}`,
    }));
    return [...assetItems, ...voiceItems];
  }, [assets, featuredVoices]);

  const handleSmartSearch = async () => {
    if (!searchQuery.trim()) return;
    setSearchError(null);
    setIsSearching(true);
    try {
      const res = await fetch("/api/search/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: searchQuery.trim(), items: searchablePool }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בחיפוש החכם.");
      setSearchResults(data.results || []);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "שגיאה בחיפוש.");
    } finally {
      setIsSearching(false);
    }
  };

  // ====== 6. Sort, Score & Decide (gemini-decision-2) ======
  const [decideInput, setDecideInput] = useState(
    "שלום לכולם! היום בלבד מבצע קיץ מטורף בקרינקי — 30% הנחה על כל חבילות הקריינות. לחצו עכשיו והתחילו ליצור!"
  );
  const [isDeciding, setIsDeciding] = useState(false);
  const [decideError, setDecideError] = useState<string | null>(null);
  const [decisionResult, setDecisionResult] = useState<DecisionResponse | null>(null);

  const handleDecide = async () => {
    if (!decideInput.trim()) return;
    setDecideError(null);
    setIsDeciding(true);
    try {
      const res = await fetch("/api/decide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: decideInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בבדיקה והניקוד.");
      setDecisionResult(data);
    } catch (err) {
      setDecideError(err instanceof Error ? err.message : "שגיאה בבדיקה.");
    } finally {
      setIsDeciding(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#272C37] pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
            <Sparkles className="h-7 w-7 studio-accent-text" />
            <span>מרכז כלי AI מתקדמים</span>
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            צ׳אט חכם, שיחה קולית חיה, תרגום ותמלול בזמן אמת, חיפוש סמנטי חכם ומיון/ניקוד אוטומטי לתסריטים.
          </p>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-2">
        {SECTION_TABS.map((t) => {
          const Icon = t.icon;
          const active = section === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                if (activeLiveMode !== "none") stopLiveSession();
                setSection(t.id);
              }}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                active
                  ? "studio-accent-btn border-transparent font-bold"
                  : "border-[#272C37] bg-[#161920] text-slate-300 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. Multi-Turn Chatbot */}
      {section === "chat" && (
        <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs font-semibold text-slate-300">תפקיד:</label>
              <select
                value={chatRoleId}
                onChange={(e) => setChatRoleId(e.target.value)}
                className="rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-1.5 text-xs text-slate-200 focus:outline-none"
              >
                {CHAT_ROLES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>

              <label className="text-xs font-semibold text-slate-300 mr-2">מודל:</label>
              <select
                value={chatModel}
                onChange={(e) => setChatModel(e.target.value as "gemini-helium" | "gemini-3.5-flash-lite")}
                className="rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-1.5 text-xs text-slate-200 focus:outline-none"
              >
                <option value="gemini-helium">מאוזן ואיכותי (gemini-helium)</option>
                <option value="gemini-3.5-flash-lite">מהיר במיוחד (gemini-3.5-flash-lite)</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() =>
                setChatMessages([
                  { role: "assistant", text: "השיחה אופסה. במה אוכל לעזור לך עכשיו?" },
                ])
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>נקה שיחה</span>
            </button>
          </div>

          <div className="h-96 overflow-y-auto rounded-xl border border-[#272C37] bg-[#0F1115] p-4 space-y-3">
            {chatMessages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.role === "user" ? "justify-start" : "justify-end"}`}
              >
                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === "user"
                      ? "studio-accent-btn font-medium"
                      : "border border-[#272C37] bg-[#161920] text-slate-100"
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}
            {isChatLoading && (
              <div className="flex justify-end">
                <div className="rounded-2xl border border-[#272C37] bg-[#161920] px-4 py-2.5 text-xs text-slate-400 flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>חושב...</span>
                </div>
              </div>
            )}
          </div>

          {chatError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {chatError}
            </div>
          )}

          <div className="flex gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendChat();
                }
              }}
              placeholder="כתוב שאלה, בקש כתיבת תסריט או טיפ סאונד..."
              className="flex-1 rounded-xl border border-[#272C37] bg-[#0F1115] px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <button
              type="button"
              disabled={isChatLoading || !chatInput.trim()}
              onClick={handleSendChat}
              className="inline-flex items-center gap-1.5 rounded-xl studio-accent-btn px-5 py-2.5 text-sm font-bold disabled:opacity-40 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span>שלח</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. Live Voice Conversation (gemini-4-live) */}
      {section === "live_voice" && (
        <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">שיחה קולית בזמן אמת (gemini-4-live)</h2>
              <p className="text-xs text-slate-400">
                דבר ישירות במיקרופון וקבל תשובה קולית טבעית ומיידית. המיקרופון מופעל רק בלחיצה שלך.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={liveVoiceName}
                disabled={activeLiveMode === "voice"}
                onChange={(e) => setLiveVoiceName(e.target.value as BaseGeminiVoice)}
                className="rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs text-slate-200 disabled:opacity-50"
              >
                {LIVE_VOICES.map((v) => (
                  <option key={v} value={v}>
                    קול: {v}
                  </option>
                ))}
              </select>

              {activeLiveMode === "voice" ? (
                <button
                  type="button"
                  onClick={stopLiveSession}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-5 py-2 text-sm font-bold text-white cursor-pointer"
                >
                  <MicOff className="h-4 w-4" />
                  <span>סיים שיחה</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startLiveSession("voice")}
                  className="inline-flex items-center gap-2 rounded-xl studio-accent-btn px-5 py-2 text-sm font-bold cursor-pointer"
                >
                  <Mic className="h-4 w-4" />
                  <span>התחל שיחה קולית</span>
                </button>
              )}
            </div>
          </div>

          {liveStatus && activeLiveMode === "voice" && (
            <div className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-300 font-semibold">
              {liveStatus}
            </div>
          )}

          {liveError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
              {liveError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[#272C37] bg-[#0F1115] p-4 min-h-[160px] space-y-2">
              <p className="text-xs font-bold text-sky-300">מה אמרת (תמלול חי):</p>
              <p className="text-sm text-slate-200 leading-relaxed">
                {voiceUserText || "הטקסט שתקליט יופיע כאן בזמן אמת..."}
              </p>
            </div>
            <div className="rounded-xl border border-[#272C37] bg-[#0F1115] p-4 min-h-[160px] space-y-2">
              <p className="text-xs font-bold text-emerald-300">תשובת הקול החיה:</p>
              <p className="text-sm text-slate-200 leading-relaxed">
                {voiceModelText || "התשובה של Gemini תושמע ברמקולים ותופיע כאן..."}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 3. Live Speech-to-Speech Translation (gemini-4-live-translate) */}
      {section === "translate" && (
        <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">תרגום קולי חי (gemini-4-live-translate)</h2>
              <p className="text-xs text-slate-400">
                דבר בשפה אחת ושמע את התרגום מושמע חי בשפת היעד שנבחרה.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={targetLang}
                disabled={activeLiveMode === "translate"}
                onChange={(e) => setTargetLang(e.target.value)}
                className="rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs text-slate-200 disabled:opacity-50"
              >
                {TRANSLATE_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    תרגם אל: {l.label}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 px-2">
                <input
                  type="checkbox"
                  checked={mirrorVoice}
                  onChange={(e) => setMirrorVoice(e.target.checked)}
                />
                <span>חקה את קול הדובר</span>
              </label>

              {activeLiveMode === "translate" ? (
                <button
                  type="button"
                  onClick={stopLiveSession}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-5 py-2 text-sm font-bold text-white cursor-pointer"
                >
                  <MicOff className="h-4 w-4" />
                  <span>עצור תרגום</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startLiveSession("translate")}
                  className="inline-flex items-center gap-2 rounded-xl studio-accent-btn px-5 py-2 text-sm font-bold cursor-pointer"
                >
                  <Languages className="h-4 w-4" />
                  <span>התחל תרגום חי</span>
                </button>
              )}
            </div>
          </div>

          {liveStatus && activeLiveMode === "translate" && (
            <div className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-300 font-semibold">
              {liveStatus}
            </div>
          )}

          {liveError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
              {liveError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[#272C37] bg-[#0F1115] p-4 min-h-[160px] space-y-2">
              <p className="text-xs font-bold text-sky-300">דיבור מקור:</p>
              <p className="text-sm text-slate-200 leading-relaxed">
                {transSourceText || "התחל לדבר כדי לראות את המקור כאן..."}
              </p>
            </div>
            <div className="rounded-xl border border-[#272C37] bg-[#0F1115] p-4 min-h-[160px] space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-emerald-300">תרגום קולי וטקסט:</p>
                {transTargetText && (
                  <button
                    type="button"
                    onClick={() => copyText(transTargetText, "trans")}
                    className="text-[11px] text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{copiedId === "trans" ? "הועתק" : "העתק"}</span>
                  </button>
                )}
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">
                {transTargetText || "התרגום יושמע ברמקולים ויופיע כאן..."}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 4. Audio Transcription (Live + Upload) */}
      {section === "transcribe" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white">תמלול חי (gemini-3.5-transcribe-live)</h2>
                <p className="text-xs text-slate-400">המר דיבור בזמן אמת מהמיקרופון לטקסט.</p>
              </div>
              {activeLiveMode === "transcribe" ? (
                <button
                  type="button"
                  onClick={stopLiveSession}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <MicOff className="h-3.5 w-3.5" />
                  <span>עצור</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startLiveSession("transcribe")}
                  className="inline-flex items-center gap-1.5 rounded-lg studio-accent-btn px-3.5 py-2 text-xs font-bold cursor-pointer"
                >
                  <Mic className="h-3.5 w-3.5" />
                  <span>התחל תמלול חי</span>
                </button>
              )}
            </div>

            {liveStatus && activeLiveMode === "transcribe" && (
              <div className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300">
                {liveStatus}
              </div>
            )}

            <div className="rounded-xl border border-[#272C37] bg-[#0F1115] p-4 min-h-[180px] text-sm text-slate-100 leading-relaxed space-y-2">
              <p>{liveFinalTranscript || (activeLiveMode === "transcribe" ? "מאזין..." : "לחץ התחל תמלול חי כדי להתחיל.")}</p>
              {liveInterimTranscript && (
                <p className="text-sky-300/80 italic">{liveInterimTranscript}</p>
              )}
            </div>

            {liveFinalTranscript && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => copyText(liveFinalTranscript, "live_tr")}
                  className="rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-1.5 text-xs text-slate-200 hover:text-white cursor-pointer"
                >
                  {copiedId === "live_tr" ? "הועתק!" : "העתק תמלול"}
                </button>
                <button
                  type="button"
                  onClick={() => setLiveFinalTranscript("")}
                  className="rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  נקה
                </button>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-white">תמלול קובץ שמע (gemini-3.5-transcribe)</h2>
              <p className="text-xs text-slate-400">העלה קובץ MP3/WAV/M4A וקבל תמלול מדויק.</p>
            </div>

            <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#363D4D] bg-[#0F1115] p-6 text-center hover:border-sky-400/60 cursor-pointer">
              {isTranscribingFile ? (
                <Loader2 className="h-6 w-6 animate-spin text-sky-400 mb-2" />
              ) : (
                <Upload className="h-6 w-6 text-sky-400 mb-2" />
              )}
              <span className="text-xs font-semibold text-white">
                {isTranscribingFile ? "מתמלל את הקובץ..." : "בחר קובץ אודיו לתמלול"}
              </span>
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => handleUploadTranscribeFile(e.target.files?.[0])}
              />
            </label>

            {liveError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {liveError}
              </div>
            )}

            <textarea
              rows={6}
              value={fileTranscript}
              onChange={(e) => setFileTranscript(e.target.value)}
              placeholder="תוצאת תמלול הקובץ תופיע כאן..."
              className="w-full rounded-xl border border-[#272C37] bg-[#0F1115] p-3 text-sm text-slate-100 leading-relaxed focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* 5. Smart Semantic Search & Match (gemini-embedding-2) */}
      {section === "search" && (
        <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-white">חיפוש והתאמה סמנטית חכמה (gemini-embedding-2)</h2>
            <p className="text-xs text-slate-400">
              חפש בשפה טבעית (למשל &quot;קול סמכותי לחדשות&quot; או &quot;סיפור מרגש לילדים&quot;) ודרג התאמה לפי דמיון קוסינוס מול {searchablePool.length} פריטים וקריינים.
            </p>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleSmartSearch();
              }}
              placeholder="תאר את הקול, הסיפור או ההקלטה שאתה מחפש..."
              className="flex-1 rounded-xl border border-[#272C37] bg-[#0F1115] px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
            <button
              type="button"
              disabled={isSearching || !searchQuery.trim()}
              onClick={handleSmartSearch}
              className="inline-flex items-center gap-1.5 rounded-xl studio-accent-btn px-5 py-2.5 text-sm font-bold disabled:opacity-40 cursor-pointer"
            >
              {isSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              <span>חפש והתאם</span>
            </button>
          </div>

          {searchError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {searchError}
            </div>
          )}

          {searchResults.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {searchResults.slice(0, 8).map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#272C37] bg-[#0F1115] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white truncate">{item.title}</span>
                    <span className="font-mono text-xs font-bold text-emerald-400 tabular-nums shrink-0">
                      התאמה {item.percent}%
                    </span>
                  </div>
                  <p className="text-[11px] text-sky-300 font-semibold">{item.kind}</p>
                  <p className="text-xs text-slate-400 line-clamp-2">{item.snippet}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 6. Sort, Score & Decide (gemini-decision-2) */}
      {section === "decide" && (
        <div className="rounded-xl border border-[#272C37] bg-[#161920] p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-white">מיון, ניקוד והחלטה חכמה (gemini-decision-2)</h2>
            <p className="text-xs text-slate-400">
              בדיקת מוכנות לשידור, זיהוי קריאה לפעולה, סיווג אוטומטי וציון איכות מכויל (0 טוקני פלט).
            </p>
          </div>

          <textarea
            rows={5}
            value={decideInput}
            onChange={(e) => setDecideInput(e.target.value)}
            placeholder="הדבק כאן תסריט קריינות, פרסומת או פרק סיפור לבדיקה..."
            className="w-full rounded-xl border border-[#272C37] bg-[#0F1115] p-3.5 text-sm text-white leading-relaxed focus:border-amber-400 focus:outline-none"
          />

          <div className="flex justify-end">
            <button
              type="button"
              disabled={isDeciding || !decideInput.trim()}
              onClick={handleDecide}
              className="inline-flex items-center gap-2 rounded-xl studio-accent-btn px-5 py-2.5 text-sm font-bold disabled:opacity-40 cursor-pointer"
            >
              {isDeciding ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              <span>{isDeciding ? "מדרג ומסווג..." : "בדוק ונקד תסריט"}</span>
            </button>
          </div>

          {decideError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {decideError}
            </div>
          )}

          {decisionResult?.answers && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
              {decisionResult.answers.broadcast_ready && (
                <div className="rounded-xl border border-[#272C37] bg-[#0F1115] p-3.5 space-y-1">
                  <p className="text-[11px] text-slate-400">מוכן לשידור והקלטה?</p>
                  <p className="text-lg font-bold text-white tabular-nums">
                    {decisionResult.answers.broadcast_ready.noul >= 0.5 ? "כן" : "דורש עריכה"}{" "}
                    <span className="text-xs text-emerald-400 font-mono">
                      ({Math.round(decisionResult.answers.broadcast_ready.noul * 100)}%)
                    </span>
                  </p>
                </div>
              )}

              {decisionResult.answers.has_cta && (
                <div className="rounded-xl border border-[#272C37] bg-[#0F1115] p-3.5 space-y-1">
                  <p className="text-[11px] text-slate-400">כולל קריאה לפעולה (CTA)?</p>
                  <p className="text-lg font-bold text-white tabular-nums">
                    {decisionResult.answers.has_cta.noul >= 0.5 ? "כן" : "לא"}{" "}
                    <span className="text-xs text-sky-400 font-mono">
                      ({Math.round(decisionResult.answers.has_cta.noul * 100)}%)
                    </span>
                  </p>
                </div>
              )}

              {decisionResult.answers.category && (
                <div className="rounded-xl border border-[#272C37] bg-[#0F1115] p-3.5 space-y-1">
                  <p className="text-[11px] text-slate-400">קטגוריה מזוהה</p>
                  <p className="text-base font-bold text-amber-300">
                    {CATEGORY_LABELS[decisionResult.answers.category.choice] ||
                      decisionResult.answers.category.choice}
                  </p>
                  <p className="text-[10px] text-slate-400 font-mono tabular-nums">
                    ביטחון: {Math.round(decisionResult.answers.category.confidence * 100)}%
                  </p>
                </div>
              )}

              {decisionResult.answers.quality_score && (
                <div className="rounded-xl border border-[#272C37] bg-[#0F1115] p-3.5 space-y-1">
                  <p className="text-[11px] text-slate-400">ציון איכות מכויל</p>
                  <p className="text-lg font-bold text-emerald-400 font-mono tabular-nums">
                    {Math.round((decisionResult.answers.quality_score.score / 3) * 100)}/100
                  </p>
                  <p className="text-[10px] text-slate-300 leading-snug">
                    {
                      decisionResult.answers.quality_score.legend[
                        String(Math.round(decisionResult.answers.quality_score.score))
                      ]
                    }
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
