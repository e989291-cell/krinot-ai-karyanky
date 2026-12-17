import { Check, Search, Star, X } from "lucide-react";
import { useMemo, useState } from "react";
import {
  AGES,
  ARCHETYPES,
  EMOTIONS,
  LANGUAGES,
  TOTAL_VOICE_PERSONAS,
  queryVoiceMatrix,
} from "../data/voiceMatrix";
import { VoiceFilterState, VoicePersona } from "../types/studio";

interface VoiceLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedVoiceId: string;
  onSelectVoice: (persona: VoicePersona) => void;
  favoriteIds: Set<string>;
  onToggleFavorite: (voiceId: string) => void;
}

const PAGE_SIZE = 24;

export default function VoiceLibraryModal({
  isOpen,
  onClose,
  selectedVoiceId,
  onSelectVoice,
  favoriteIds,
  onToggleFavorite,
}: VoiceLibraryModalProps) {
  const [filters, setFilters] = useState<VoiceFilterState>({
    search: "",
    languageId: "he-il",
    archetypeId: "all",
    emotionId: "all",
    ageId: "all",
    genderFilter: "male",
    onlyFavorites: false,
  });
  const [page, setPage] = useState(0);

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="מאגר 10,000 קולות בנים"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#272C37] bg-[#161920]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#272C37] px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              בחירת קול — {TOTAL_VOICE_PERSONAS.toLocaleString("he-IL")} קולות בנים שונים
            </h2>
            <p className="text-xs text-slate-400 tabular-nums mt-0.5">
              קולות גברים ובנים בלבד · מוצגות {totalCount.toLocaleString("he-IL")} התאמות לסינון הנוכחי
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
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => updateFilter("search", e.target.value)}
                placeholder="חיפוש לפי שם קול, מספר (#1 עד #10000), סגנון או גוון..."
                className="w-full rounded-lg border border-[#272C37] bg-[#161920] pr-9 pl-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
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
              className="rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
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
              className="rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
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
              className="rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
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
              className="rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
            >
              <option value="all">כל טווחי הגיל (4)</option>
              {AGES.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>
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
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {items.map((persona) => {
                const isSelected = persona.id === selectedVoiceId;
                const isFav = favoriteIds.has(persona.id);
                return (
                  <div
                    key={persona.id}
                    className={`flex flex-col justify-between rounded-lg border p-3.5 transition-colors ${
                      isSelected
                        ? "border-amber-500 bg-amber-500/10"
                        : "border-[#272C37] bg-[#1A1E27] hover:border-slate-600"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectVoice(persona);
                          onClose();
                        }}
                        className="text-right flex-1 cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-white">
                            {persona.displayName}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            #{persona.voiceNumber}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-300">
                          {persona.archetypeLabel}
                        </p>
                        <p className="mt-1.5 text-[11px] text-slate-400 leading-relaxed">
                          {persona.languageLabel} · {persona.genderLabel} · {persona.emotionLabel} · {persona.ageLabel}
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

                    <div className="mt-3 flex items-center justify-between pt-2 border-t border-[#272C37]/70">
                      <span className="text-[11px] text-slate-400">
                        {persona.genderLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectVoice(persona);
                          onClose();
                        }}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                          isSelected
                            ? "bg-amber-500 text-slate-950"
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
