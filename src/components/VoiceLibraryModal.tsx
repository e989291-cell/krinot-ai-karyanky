import { Check, Loader2, Search, Square, Star, Volume2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AGES,
  ARCHETYPES,
  EMOTIONS,
  getVoiceTierBadgeClass,
  LANGUAGES,
  TOTAL_VOICE_PERSONAS,
  VOICE_TIERS,
  VOICE_USE_CASES,
  queryVoiceMatrix,
} from "../data/voiceMatrix";
import { VoiceFilterState, VoicePersona, VoiceTierId, VoiceUseCaseId } from "../types/studio";

interface VoiceLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedVoiceId: string;
  onSelectVoice: (persona: VoicePersona) => void;
  favoriteIds: Set<string>;
  onToggleFavorite: (voiceId: string) => void;
  previewSpeed?: number;
}

const PAGE_SIZE = 24;
const voicePreviewCache = new Map<string, { audioBase64: string; mimeType: string }>();

export default function VoiceLibraryModal({
  isOpen,
  onClose,
  selectedVoiceId,
  onSelectVoice,
  favoriteIds,
  onToggleFavorite,
  previewSpeed = 1.0,
}: VoiceLibraryModalProps) {
  const [filters, setFilters] = useState<VoiceFilterState>({
    search: "",
    languageId: "he-il",
    archetypeId: "all",
    emotionId: "all",
    ageId: "all",
    tierId: "all",
    useCaseId: "all",
    genderFilter: "male",
    onlyFavorites: false,
  });
  const [page, setPage] = useState(0);
  const [sampleSentence, setSampleSentence] = useState("");
  const [loadingVoiceId, setLoadingVoiceId] = useState<string | null>(null);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stopPreviewAudio = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setLoadingVoiceId(null);
    setPlayingVoiceId(null);
  };

  useEffect(() => {
    if (!isOpen) {
      stopPreviewAudio();
      setPreviewError(null);
    }
    return () => {
      stopPreviewAudio();
    };
  }, [isOpen]);

  const { items, totalCount } = useMemo(
    () => queryVoiceMatrix(filters, favoriteIds, page, PAGE_SIZE),
    [filters, favoriteIds, page]
  );

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  if (!isOpen) return null;

  const updateFilter = <K extends keyof VoiceFilterState>(key: K, value: VoiceFilterState[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(0);
  };

  const playCachedOrBase64 = (voiceId: string, audioBase64: string, mimeType: string) => {
    const audio = new Audio(`data:${mimeType};base64,${audioBase64}`);
    audio.playbackRate = Math.max(0.6, Math.min(1.8, previewSpeed));
    audio.onended = () => {
      if (audioRef.current === audio) {
        audioRef.current = null;
        setPlayingVoiceId(null);
      }
    };
    audio.onerror = () => {
      if (audioRef.current === audio) {
        audioRef.current = null;
        setPlayingVoiceId(null);
      }
    };
    audioRef.current = audio;
    setPlayingVoiceId(voiceId);
    audio.play().catch(() => {
      setPlayingVoiceId(null);
    });
  };

  const handlePreviewVoice = async (persona: VoicePersona) => {
    if (playingVoiceId === persona.id || loadingVoiceId === persona.id) {
      stopPreviewAudio();
      return;
    }

    stopPreviewAudio();
    setPreviewError(null);

    const textToSpeak =
      sampleSentence.trim() ||
      `שלום וברכה, אני ${persona.displayName}, קריין ברמת ${persona.tierLabel}, מתאים ל${persona.useCaseLabel}.`;
    const cacheKey = `${persona.id}::${textToSpeak}`;
    const cached = voicePreviewCache.get(cacheKey);
    if (cached) {
      playCachedOrBase64(persona.id, cached.audioBase64, cached.mimeType);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingVoiceId(persona.id);

    try {
      const res = await fetch("/api/tts/single", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          text: textToSpeak,
          voiceName: persona.baseVoice,
          stylePrompt: persona.stylePrompt,
          model: "gemini-3.8-flash-lite-tts",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "לא ניתן היה להשמיע דוגמת קול כרגע.");
      }

      const mimeType = data.mimeType || "audio/wav";
      voicePreviewCache.set(cacheKey, { audioBase64: data.audioBase64, mimeType });
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoadingVoiceId(null);
        playCachedOrBase64(persona.id, data.audioBase64, mimeType);
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setLoadingVoiceId(null);
      setPreviewError(err instanceof Error ? err.message : "שגיאה בהשמעת דוגמת הקול.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="מאגר 10,000 קולות בנים"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#272C37] bg-[#161920] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#272C37] bg-[#12151B] px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              בחירת קול — {TOTAL_VOICE_PERSONAS.toLocaleString("he-IL")} קולות גברים לפי קבוצות ושימוש
            </h2>
            <p className="text-xs text-slate-400 tabular-nums mt-0.5">
              בסיס · Pro · Studio · Ultra · מוצגות {totalCount.toLocaleString("he-IL")} התאמות לסינון הנוכחי
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגור חלון"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#272C37] bg-[#1D212B] text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filter Bar */}
        <div className="border-b border-[#272C37] bg-[#12151B] px-6 py-4 space-y-3">
          {/* Tier Groups (בסיס / Pro / Studio / Ultra) */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-400 ml-1">קבוצת קול:</span>
            <button
              type="button"
              onClick={() => updateFilter("tierId", "all")}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                filters.tierId === "all"
                  ? "border-amber-400/70 bg-amber-500/15 text-amber-200"
                  : "border-[#272C37] bg-[#161920] text-slate-300 hover:text-white"
              }`}
            >
              כל הרמות
            </button>
            {VOICE_TIERS.map((tier) => {
              const active = filters.tierId === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => updateFilter("tierId", tier.id as VoiceTierId)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? tier.cardBorderActive + " " + tier.accentClass
                      : "border-[#272C37] bg-[#161920] text-slate-300 hover:text-white"
                  }`}
                >
                  {tier.label}
                </button>
              );
            })}
          </div>

          {/* Use Case Categories (למה מתאימים) */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-400 ml-1">מתאים ל:</span>
            <button
              type="button"
              onClick={() => updateFilter("useCaseId", "all")}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                filters.useCaseId === "all"
                  ? "border-sky-400/70 bg-sky-500/15 text-sky-200"
                  : "border-[#272C37] bg-[#161920] text-slate-300 hover:text-white"
              }`}
            >
              הכל
            </button>
            {VOICE_USE_CASES.map((uc) => {
              const active = filters.useCaseId === uc.id;
              return (
                <button
                  key={uc.id}
                  type="button"
                  onClick={() => updateFilter("useCaseId", uc.id as VoiceUseCaseId)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? "border-sky-400/70 bg-sky-500/15 text-sky-200"
                      : "border-[#272C37] bg-[#161920] text-slate-300 hover:text-white"
                  }`}
                >
                  {uc.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => updateFilter("search", e.target.value)}
                placeholder="חיפוש לפי שם קול, מספר (#1 עד #10000), רמה או שימוש..."
                className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] pr-9 pl-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => updateFilter("languageId", filters.languageId === "all" ? "he-il" : "all")}
              className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                filters.languageId === "all"
                  ? "border-sky-400/60 bg-sky-500/15 text-sky-300"
                  : "border-[#272C37] bg-[#161920] text-slate-300 hover:text-white"
              }`}
            >
              {filters.languageId === "all" ? "מציג את כל 10,000 הקולות" : "הצג את כל 10,000 הקולות"}
            </button>

            <button
              type="button"
              onClick={() => updateFilter("onlyFavorites", !filters.onlyFavorites)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                filters.onlyFavorites
                  ? "border-amber-500/60 bg-amber-500/15 text-amber-300"
                  : "border-[#272C37] bg-[#161920] text-slate-300 hover:text-white"
              }`}
            >
              <Star className="h-3.5 w-3.5" />
              <span>מועדפים ({favoriteIds.size})</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <select
              value={filters.languageId}
              onChange={(e) => updateFilter("languageId", e.target.value)}
              aria-label="סינון לפי שפה ומבטא"
              className="rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
            >
              <option value="all">כל השפות והמבטאים (10)</option>
              {LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>

            <select
              value={filters.archetypeId}
              onChange={(e) => updateFilter("archetypeId", e.target.value)}
              aria-label="סינון לפי תפקיד וסגנון"
              className="rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
            >
              <option value="all">כל הסגנונות (10)</option>
              {ARCHETYPES.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>

            <select
              value={filters.emotionId}
              onChange={(e) => updateFilter("emotionId", e.target.value)}
              aria-label="סינון לפי טון רגשי"
              className="rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
            >
              <option value="all">כל הרגשות (5)</option>
              {EMOTIONS.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.label}
                </option>
              ))}
            </select>

            <select
              value={filters.ageId}
              onChange={(e) => updateFilter("ageId", e.target.value)}
              aria-label="סינון לפי גיל ועומק קול"
              className="rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
            >
              <option value="all">כל טווחי הגיל (4)</option>
              {AGES.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>

          {/* Optional Custom Audition Phrase */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <div className="relative flex-1 min-w-[240px]">
              <Volume2 className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sky-400" />
              <input
                type="text"
                value={sampleSentence}
                onChange={(e) => setSampleSentence(e.target.value)}
                placeholder="משפט בדיקה להשמעה (אופציונלי) — לחץ 'שמע קול' על כל קריין להאזנה..."
                className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] pr-9 pl-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>
            {playingVoiceId && (
              <button
                type="button"
                onClick={stopPreviewAudio}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 cursor-pointer"
              >
                <Square className="h-3 w-3" />
                <span>עצור השמעה</span>
              </button>
            )}
          </div>

          {previewError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {previewError}
            </div>
          )}
        </div>

        {/* Voice Grid */}
        <div className="flex-1 overflow-y-auto p-6">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <p className="text-sm font-medium text-slate-200">לא נמצאו קולות בנים התואמים לסינון זה</p>
              <p className="text-xs text-slate-400 mt-1">נסה לאפס חלק מהמסננים או לשנות את מילת החיפוש.</p>
              <button
                type="button"
                onClick={() => {
                  setFilters({
                    search: "",
                    languageId: "he-il",
                    archetypeId: "all",
                    emotionId: "all",
                    ageId: "all",
                    tierId: "all",
                    useCaseId: "all",
                    genderFilter: "male",
                    onlyFavorites: false,
                  });
                  setPage(0);
                }}
                className="mt-4 rounded-lg bg-[#1E232D] px-4 py-2 text-xs font-medium text-amber-400 hover:bg-[#262C38] cursor-pointer"
              >
                אפס מסננים לעברית
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {items.map((persona) => {
                const isSelected = persona.id === selectedVoiceId;
                const isFav = favoriteIds.has(persona.id);
                return (
                  <div
                    key={persona.id}
                    className={`flex flex-col justify-between rounded-xl border p-4 transition-all duration-150 ${
                      isSelected
                        ? "border-amber-400 bg-amber-500/10"
                        : "border-[#272C37] bg-[#1A1E27] hover:border-slate-500"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          stopPreviewAudio();
                          onSelectVoice(persona);
                          onClose();
                        }}
                        className="text-right flex-1 cursor-pointer"
                      >
                        <div className="flex items-center flex-wrap gap-2">
                          <span className="text-sm font-bold text-white">
                            {persona.displayName}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            #{persona.voiceNumber}
                          </span>
                          <span
                            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold tracking-wide ${getVoiceTierBadgeClass(
                              persona.tierId
                            )}`}
                          >
                            {persona.tierLabel}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs font-medium text-sky-300">
                          {persona.useCaseLabel} · {persona.archetypeLabel}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">
                          {persona.languageLabel} · {persona.genderLabel} · {persona.emotionLabel}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {persona.bestForSummary}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleFavorite(persona.id)}
                        aria-label={isFav ? "הסר ממועדפים" : "הוסף למועדפים"}
                        className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                          isFav ? "text-amber-400" : "text-slate-500 hover:text-slate-300"
                        }`}
                      >
                        <Star className="h-4 w-4" fill={isFav ? "currentColor" : "none"} />
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 pt-2.5 border-t border-[#272C37]/80">
                      <button
                        type="button"
                        onClick={() => handlePreviewVoice(persona)}
                        aria-label={`השמע דוגמה של ${persona.displayName}`}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          playingVoiceId === persona.id
                            ? "border-sky-400 bg-sky-500/20 text-sky-300"
                            : loadingVoiceId === persona.id
                              ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                              : "border-[#272C37] bg-[#0F1115] text-sky-300 hover:border-sky-400/60 hover:bg-sky-500/10"
                        }`}
                      >
                        {loadingVoiceId === persona.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : playingVoiceId === persona.id ? (
                          <Square className="h-3 w-3" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {loadingVoiceId === persona.id
                            ? "טוען..."
                            : playingVoiceId === persona.id
                              ? "עצור"
                              : "שמע קול"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          stopPreviewAudio();
                          onSelectVoice(persona);
                          onClose();
                        }}
                        className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                          isSelected
                            ? "studio-accent-btn"
                            : "bg-[#242935] text-slate-200 hover:bg-amber-500 hover:text-slate-950"
                        }`}
                      >
                        {isSelected && <Check className="h-3 w-3" />}
                        <span>{isSelected ? "נבחר" : "בחר קול"}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-[#272C37] bg-[#12151B] px-6 py-3">
          <span className="text-xs text-slate-400 tabular-nums">
            עמוד {page + 1} מתוך {totalPages.toLocaleString("he-IL")}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="rounded-lg border border-[#272C37] bg-[#161920] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1E232D] disabled:opacity-40 cursor-pointer"
            >
              הקודם
            </button>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="rounded-lg border border-[#272C37] bg-[#161920] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1E232D] disabled:opacity-40 cursor-pointer"
            >
              הבא
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
