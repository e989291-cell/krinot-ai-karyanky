import {
  Check,
  Loader2,
  Mic2,
  PhoneOutgoing,
  Search,
  Square,
  Star,
  Volume2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  getVoiceTierBadgeClass,
  LANGUAGES,
  TOTAL_VOICE_PERSONAS,
  VOICE_TIERS,
  VOICE_USE_CASES,
  queryVoiceMatrix,
} from "../data/voiceMatrix";
import { VoicePersona, VoiceTierId, VoiceUseCaseId } from "../types/studio";

interface NarratorsCatalogStudioProps {
  selectedVoice: VoicePersona;
  defaultVoiceId: string;
  previewSpeed: number;
  favoriteIds: Set<string>;
  onToggleFavorite: (voiceId: string) => void;
  onSelectVoiceForWork: (voice: VoicePersona) => void;
  onSetDefaultVoice: (voice: VoicePersona) => void;
  onOpenYemotUpload: () => void;
}

const PAGE_SIZE = 18;
const catalogPreviewCache = new Map<string, { audioBase64: string; mimeType: string }>();

export default function NarratorsCatalogStudio({
  selectedVoice,
  defaultVoiceId,
  previewSpeed,
  favoriteIds,
  onToggleFavorite,
  onSelectVoiceForWork,
  onSetDefaultVoice,
  onOpenYemotUpload,
}: NarratorsCatalogStudioProps) {
  const [selectedTier, setSelectedTier] = useState<"all" | VoiceTierId>("all");
  const [selectedUseCase, setSelectedUseCase] = useState<"all" | VoiceUseCaseId>("all");
  const [languageId, setLanguageId] = useState<string>("he-il");
  const [search, setSearch] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [page, setPage] = useState(0);
  const [sampleSentence, setSampleSentence] = useState("");
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stopPreview = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setLoadingId(null);
    setPlayingId(null);
  };

  useEffect(() => {
    return () => stopPreview();
  }, []);

  const { items, totalCount } = useMemo(
    () =>
      queryVoiceMatrix(
        {
          search,
          languageId,
          archetypeId: "all",
          emotionId: "all",
          ageId: "all",
          tierId: selectedTier,
          useCaseId: selectedUseCase,
          genderFilter: "male",
          onlyFavorites,
        },
        favoriteIds,
        page,
        PAGE_SIZE
      ),
    [search, languageId, selectedTier, selectedUseCase, onlyFavorites, favoriteIds, page]
  );

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const tierCounts = useMemo(() => {
    const counts: Record<VoiceTierId, number> = { basic: 0, pro: 0, studio: 0, ultra: 0 };
    for (const tier of VOICE_TIERS) {
      counts[tier.id] = queryVoiceMatrix(
        {
          search: "",
          languageId,
          archetypeId: "all",
          emotionId: "all",
          ageId: "all",
          tierId: tier.id,
          useCaseId: "all",
          genderFilter: "male",
          onlyFavorites: false,
        },
        favoriteIds,
        0,
        1
      ).totalCount;
    }
    return counts;
  }, [languageId, favoriteIds]);

  const handlePreview = async (persona: VoicePersona) => {
    if (playingId === persona.id || loadingId === persona.id) {
      stopPreview();
      return;
    }

    stopPreview();
    setErrorMsg(null);

    const text =
      sampleSentence.trim() ||
      `שלום, אני ${persona.displayName}, קריין בקבוצת ${persona.tierLabel}. הקול שלי מתאים במיוחד ל${persona.useCaseLabel}.`;
    const cacheKey = `${persona.id}::${text}`;

    const playAudio = (audioBase64: string, mimeType: string) => {
      const audio = new Audio(`data:${mimeType};base64,${audioBase64}`);
      audio.playbackRate = Math.max(0.6, Math.min(1.8, previewSpeed));
      audio.onended = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          setPlayingId(null);
        }
      };
      audio.onerror = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          setPlayingId(null);
        }
      };
      audioRef.current = audio;
      setPlayingId(persona.id);
      audio.play().catch(() => setPlayingId(null));
    };

    const cached = catalogPreviewCache.get(cacheKey);
    if (cached) {
      playAudio(cached.audioBase64, cached.mimeType);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingId(persona.id);
    try {
      const res = await fetch("/api/tts/single", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          text,
          voiceName: persona.baseVoice,
          stylePrompt: persona.stylePrompt,
          model: "gemini-3.8-flash-lite-tts",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בהשמעת הקריין.");
      const mimeType = data.mimeType || "audio/wav";
      catalogPreviewCache.set(cacheKey, { audioBase64: data.audioBase64, mimeType });
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoadingId(null);
        playAudio(data.audioBase64, mimeType);
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setLoadingId(null);
      setErrorMsg(err instanceof Error ? err.message : "שגיאה בהשמעת דוגמה.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#272C37] pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            קטלוג קריינים וקבוצות קול
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            {TOTAL_VOICE_PERSONAS.toLocaleString("he-IL")} קריינים מחולקים לפי רמה (בסיס, Pro, Studio, Ultra) ולפי ייעוד מקצועי.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenYemotUpload}
          className="inline-flex items-center gap-2 rounded-lg border border-[#272C37] bg-[#161920] px-4 py-2 text-xs font-semibold text-emerald-300 hover:border-emerald-400/60 hover:bg-emerald-500/10 transition-colors cursor-pointer whitespace-nowrap"
        >
          <PhoneOutgoing className="h-4 w-4" />
          <span>העלאה לימות המשיח</span>
        </button>
      </div>

      {/* Tier Groups Showcase */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-white">קבוצות קול ורמות איכות</h2>
          {selectedTier !== "all" && (
            <button
              type="button"
              onClick={() => {
                setSelectedTier("all");
                setPage(0);
              }}
              className="text-xs font-medium text-amber-400 hover:text-amber-300 cursor-pointer"
            >
              הצג את כל הרמות
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {VOICE_TIERS.map((tier) => {
            const active = selectedTier === tier.id;
            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => {
                  setSelectedTier(active ? "all" : tier.id);
                  setPage(0);
                }}
                className={`text-right rounded-xl border p-4 transition-all duration-150 cursor-pointer ${
                  active
                    ? tier.cardBorderActive
                    : "border-[#272C37] bg-[#161920] hover:border-slate-500"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-display text-lg font-bold ${tier.accentClass}`}>
                    {tier.label}
                  </span>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {tierCounts[tier.id].toLocaleString("he-IL")} קולות
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                  {tier.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Use Case Suitability Categories */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-bold text-white">למה מתאים הקריין?</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSelectedUseCase("all");
              setPage(0);
            }}
            className={`text-right rounded-xl border p-3.5 transition-all cursor-pointer ${
              selectedUseCase === "all"
                ? "border-amber-400/70 bg-amber-500/12"
                : "border-[#272C37] bg-[#161920] hover:border-slate-500"
            }`}
          >
            <p className="text-sm font-bold text-white">כל השימושים</p>
            <p className="mt-1 text-[11px] text-slate-400">הצג את כל קטגוריות הקריינות</p>
          </button>

          {VOICE_USE_CASES.map((uc) => {
            const active = selectedUseCase === uc.id;
            return (
              <button
                key={uc.id}
                type="button"
                onClick={() => {
                  setSelectedUseCase(active ? "all" : uc.id);
                  setPage(0);
                }}
                className={`text-right rounded-xl border p-3.5 transition-all cursor-pointer ${
                  active
                    ? "border-sky-400/80 bg-sky-500/12"
                    : "border-[#272C37] bg-[#161920] hover:border-slate-500"
                }`}
              >
                <p className="text-sm font-bold text-white">{uc.label}</p>
                <p className="mt-1 text-[11px] text-slate-400 leading-snug">
                  {uc.recommendedFor}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Search & Audition Bar */}
      <div className="rounded-xl border border-[#272C37] bg-[#161920] p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="חפש קריין לפי שם, מספר, רמה או שימוש..."
              className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] pr-9 pl-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <select
            value={languageId}
            onChange={(e) => {
              setLanguageId(e.target.value);
              setPage(0);
            }}
            aria-label="סינון שפה"
            className="rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
          >
            <option value="all">כל השפות (10)</option>
            {LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              setOnlyFavorites((v) => !v);
              setPage(0);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              onlyFavorites
                ? "border-amber-500/70 bg-amber-500/15 text-amber-300"
                : "border-[#272C37] bg-[#0F1115] text-slate-300 hover:text-white"
            }`}
          >
            <Star className="h-3.5 w-3.5" />
            <span>מועדפים ({favoriteIds.size})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[240px]">
            <Volume2 className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sky-400" />
            <input
              type="text"
              value={sampleSentence}
              onChange={(e) => setSampleSentence(e.target.value)}
              placeholder={`טקסט בדיקה להאזנה (מהירות נוכחית: ${previewSpeed.toFixed(1)}x)...`}
              className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] pr-9 pl-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>
          <span className="text-xs text-slate-400 tabular-nums">
            {totalCount.toLocaleString("he-IL")} תוצאות
          </span>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Narrator Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map((persona) => {
          const isCurrent = persona.id === selectedVoice.id;
          const isDefault = persona.id === defaultVoiceId;
          const isFav = favoriteIds.has(persona.id);

          return (
            <article
              key={persona.id}
              className={`flex flex-col justify-between rounded-xl border p-4 transition-all duration-150 ${
                isCurrent
                  ? "border-amber-400/80 bg-[#1A1E27]"
                  : "border-[#272C37] bg-[#161920] hover:border-slate-500"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center flex-wrap gap-2">
                      <h3 className="font-display text-base font-bold text-white">
                        {persona.displayName}
                      </h3>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        #{persona.voiceNumber}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${getVoiceTierBadgeClass(
                          persona.tierId
                        )}`}
                      >
                        {persona.tierLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-sky-300">
                      {persona.useCaseLabel} · {persona.archetypeLabel}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleFavorite(persona.id)}
                    aria-label={isFav ? "הסר ממועדפים" : "הוסף למועדפים"}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      isFav ? "text-amber-400" : "text-slate-500 hover:text-slate-200"
                    }`}
                  >
                    <Star className="h-4 w-4" fill={isFav ? "currentColor" : "none"} />
                  </button>
                </div>

                <p className="mt-2.5 text-xs text-slate-300 leading-relaxed">
                  {persona.bestForSummary}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {persona.languageLabel} · {persona.genderLabel} · {persona.emotionLabel} · {persona.ageLabel}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#272C37] pt-3">
                <button
                  type="button"
                  onClick={() => handlePreview(persona)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    playingId === persona.id
                      ? "border-sky-400 bg-sky-500/20 text-sky-200"
                      : "border-[#272C37] bg-[#0F1115] text-sky-300 hover:border-sky-400/60"
                  }`}
                >
                  {loadingId === persona.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : playingId === persona.id ? (
                    <Square className="h-3 w-3" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                  <span>{loadingId === persona.id ? "טוען..." : playingId === persona.id ? "עצור" : "שמע"}</span>
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSetDefaultVoice(persona)}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isDefault
                        ? "border-amber-400/60 bg-amber-500/15 text-amber-300"
                        : "border-[#272C37] bg-[#0F1115] text-slate-300 hover:text-white"
                    }`}
                  >
                    {isDefault ? "ברירת מחדל" : "קבע כברירת מחדל"}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectVoiceForWork(persona)}
                    className="inline-flex items-center gap-1 rounded-lg studio-accent-btn px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    {isCurrent ? <Check className="h-3.5 w-3.5" /> : <Mic2 className="h-3.5 w-3.5" />}
                    <span>{isCurrent ? "פעיל" : "הפעל"}</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between rounded-xl border border-[#272C37] bg-[#161920] px-5 py-3">
        <span className="text-xs text-slate-400 tabular-nums">
          עמוד {page + 1} מתוך {totalPages.toLocaleString("he-IL")}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="rounded-lg border border-[#272C37] bg-[#0F1115] px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1E232D] disabled:opacity-40 cursor-pointer"
          >
            הקודם
          </button>
          <button
            type="button"
            disabled={page + 1 >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            className="rounded-lg border border-[#272C37] bg-[#0F1115] px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1E232D] disabled:opacity-40 cursor-pointer"
          >
            הבא
          </button>
        </div>
      </div>
    </div>
  );
}
