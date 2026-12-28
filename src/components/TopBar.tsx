import {
  Check,
  ChevronDown,
  Gauge,
  KeyRound,
  Menu,
  Mic2,
  Minus,
  Palette,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  COLOR_FLOW_STAGES,
  ColorFlowSpeed,
  DailyQuotaUsage,
  QuotaKind,
  StudioTab,
  StudioThemeId,
  VoicePersona,
} from "../types/studio";
import {
  BASE_DAILY_LIMITS,
  getEffectiveLimit,
  QUOTA_LABELS,
} from "../utils/quotaManager";

const QUOTA_ORDER: QuotaKind[] = ["voiceover", "podcast", "music", "story"];

interface TopBarProps {
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  selectedVoice: VoicePersona;
  onOpenVoicePicker: () => void;
  onOpenSettings: () => void;
  theme: StudioThemeId;
  onChangeTheme: (theme: StudioThemeId) => void;
  colorFlowEnabled: boolean;
  colorFlowSpeed: ColorFlowSpeed;
  flowStageIndex: number;
  onToggleColorFlow: (enabled: boolean) => void;
  onChangeFlowSpeed: (speed: ColorFlowSpeed) => void;
  onSelectFlowStage: (index: number) => void;
  onNextFlowColor: () => void;
  quotaUsage: DailyQuotaUsage;
  quotaMultiplier: number;
  maxAllowedMultiplier: number;
  supportingKeysCount: number;
  isCheckingKeys: boolean;
  onRefreshKeysStatus: () => void;
  onChangeQuotaMultiplier: (next: number) => void;
  onOpenApiKeyGuide: () => void;
}

const NAV_ITEMS: Array<{ id: StudioTab; label: string }> = [
  { id: "voiceover", label: "קריינות חכמה" },
  { id: "podcast", label: "פודקאסט" },
  { id: "stories", label: "סיפורים" },
  { id: "clone", label: "שיבוט קול" },
  { id: "music", label: "יצירת שירים" },
  { id: "editor", label: "עורך אודיו" },
  { id: "narrators", label: "קריינים" },
  { id: "ai_hub", label: "כלי AI" },
];

export const STUDIO_THEMES: Array<{
  id: StudioThemeId;
  label: string;
  mode: "dark" | "light";
  swatch: string;
  secondary: string;
}> = [
  { id: "royal-sapphire", label: "ספיר כחול אולפן", mode: "dark", swatch: "#122647", secondary: "#38BDF8" },
  { id: "emerald-studio", label: "אמרלד ירוק מאסטר", mode: "dark", swatch: "#0E332D", secondary: "#34D399" },
  { id: "sunset-plum", label: "שקיעה סגולה-ורודה", mode: "dark", swatch: "#2B1847", secondary: "#F472B6" },
  { id: "obsidian-gold", label: "זהב ואופסידיאן", mode: "dark", swatch: "#141926", secondary: "#F59E0B" },
  { id: "sky-pearl", label: "תכלת פנינה (בהיר)", mode: "light", swatch: "#EBF4FF", secondary: "#0284C7" },
  { id: "sunset-light", label: "שקיעה חמה (בהיר)", mode: "light", swatch: "#FFF4EC", secondary: "#EA580C" },
  { id: "aurora-light", label: "לבנדר אורורה (בהיר)", mode: "light", swatch: "#F2EFFF", secondary: "#7C3AED" },
];

function KrinyMicrophoneLogo() {
  return (
    <div className="flex flex-col items-center justify-center leading-none select-none">
      <svg
        width="30"
        height="30"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M5.5 13.5C4.2 15.3 4.2 18.7 5.5 20.5"
          stroke="var(--studio-secondary)"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.9"
        />
        <path
          d="M30.5 13.5C31.8 15.3 31.8 18.7 30.5 20.5"
          stroke="var(--studio-secondary)"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.9"
        />
        <rect
          x="12.5"
          y="4"
          width="11"
          height="17"
          rx="5.5"
          fill="var(--studio-accent)"
        />
        <line x1="15" y1="9" x2="21" y2="9" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" opacity="0.8" />
        <line x1="15" y1="12.5" x2="21" y2="12.5" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" opacity="0.8" />
        <line x1="15" y1="16" x2="21" y2="16" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" opacity="0.8" />
        <path
          d="M9 16.5C9 21.4706 13.0294 25.5 18 25.5C22.9706 25.5 27 21.4706 27 16.5"
          stroke="var(--studio-text)"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <line x1="18" y1="25.5" x2="18" y2="31" stroke="var(--studio-text)" strokeWidth="2.1" strokeLinecap="round" />
        <line x1="12.5" y1="31.5" x2="23.5" y2="31.5" stroke="var(--studio-accent)" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      <span className="font-display text-[15px] font-bold tracking-tight text-white mt-0.5 whitespace-nowrap">
        קרינקי
      </span>
    </div>
  );
}

export default function TopBar({
  activeTab,
  onSelectTab,
  selectedVoice,
  onOpenVoicePicker,
  onOpenSettings,
  theme,
  onChangeTheme,
  colorFlowEnabled,
  colorFlowSpeed,
  flowStageIndex,
  onToggleColorFlow,
  onChangeFlowSpeed,
  onSelectFlowStage,
  onNextFlowColor,
  quotaUsage,
  quotaMultiplier,
  maxAllowedMultiplier,
  supportingKeysCount,
  isCheckingKeys,
  onRefreshKeysStatus,
  onChangeQuotaMultiplier,
  onOpenApiKeyGuide,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [quotaOpen, setQuotaOpen] = useState(false);
  const paletteRef = useRef<HTMLDivElement | null>(null);
  const quotaRef = useRef<HTMLDivElement | null>(null);
  const currentFlowStage = COLOR_FLOW_STAGES[flowStageIndex % COLOR_FLOW_STAGES.length];
  const safeMultiplier = Math.max(1, Math.min(quotaMultiplier || 1, maxAllowedMultiplier));

  useEffect(() => {
    if (!paletteOpen && !quotaOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (paletteOpen && paletteRef.current && !paletteRef.current.contains(e.target as Node)) {
        setPaletteOpen(false);
      }
      if (quotaOpen && quotaRef.current && !quotaRef.current.contains(e.target as Node)) {
        setQuotaOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [paletteOpen, quotaOpen]);

  return (
    <header className="sticky top-0 z-40 studio-topbar backdrop-blur-xl">
      <div className="mx-auto flex h-[70px] max-w-[1440px] items-center justify-between gap-2 xl:gap-4 px-3 sm:px-5 lg:px-7">
        {/* Zone 1: Custom Microphone Logo with "קרינקי" underneath */}
        <button
          type="button"
          onClick={() => onSelectTab("voiceover")}
          aria-label="קרינקי — דף הבית"
          className="shrink-0 cursor-pointer rounded-lg px-2 py-1 transition-transform duration-150 hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          <KrinyMicrophoneLogo />
        </button>

        {/* Zone 2: Clean single-line Hebrew navigation links (includes Stories & Narrators) */}
        <nav className="hidden lg:flex items-center gap-2.5 xl:gap-4" aria-label="ניווט ראשי">
          {NAV_ITEMS.map((item) => {
            const isActive =
              activeTab === item.id || (item.id === "narrators" && activeTab === "yemot");
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-5 text-[12.5px] xl:text-[13.5px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-sm ${
                  isActive
                    ? "studio-accent-text font-bold"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-full"
                    style={{ backgroundColor: "var(--studio-accent)" }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Quotas/API Popover + Color Flow Switcher + Settings Gear + Voice Picker */}
        <div className="flex items-center gap-1.5 xl:gap-2 shrink-0">
          {/* Top-bar Daily Quotas & API Keys Expansion Popover */}
          <div className="relative" ref={quotaRef}>
            <button
              type="button"
              onClick={() => {
                setQuotaOpen((v) => !v);
                setPaletteOpen(false);
              }}
              title="מכסות יומיות ומפתחות API"
              aria-label="מכסות יומיות ומפתחות API"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#161920] px-2.5 text-xs font-semibold text-slate-200 hover:border-amber-400/60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Gauge className="h-4 w-4 text-emerald-400 shrink-0" />
              <span className="hidden sm:inline">מכסות</span>
              <span className="font-mono text-[10px] font-bold studio-accent-text tabular-nums">
                ×{safeMultiplier}
              </span>
            </button>

            {quotaOpen && (
              <div
                role="dialog"
                aria-label="מכסות יומיות והסבר על מפתחות API"
                className="absolute left-0 top-11 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-[#272C37] bg-[#161920] p-3.5 shadow-2xl space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                    <Gauge className="h-3.5 w-3.5 text-emerald-400" />
                    <span>מכסות יומיות והרחבת API</span>
                  </span>
                  <div className="inline-flex items-center gap-1 rounded-md border border-[#272C37] bg-[#0F1115] px-1.5 py-0.5">
                    <button
                      type="button"
                      disabled={safeMultiplier <= 1}
                      onClick={() => onChangeQuotaMultiplier(Math.max(1, safeMultiplier - 1))}
                      aria-label="הקטן מכסה"
                      className="p-0.5 text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="font-mono text-[11px] font-bold studio-accent-text tabular-nums px-1">
                      ×{safeMultiplier}
                    </span>
                    <button
                      type="button"
                      disabled={safeMultiplier >= maxAllowedMultiplier}
                      onClick={() => onChangeQuotaMultiplier(Math.min(maxAllowedMultiplier, safeMultiplier + 1))}
                      aria-label="הגדל מכסה"
                      title={
                        safeMultiplier >= maxAllowedMultiplier
                          ? "נדרש מפתח API נוסף כדי להגדיל את המכסה"
                          : "הגדל מכסה"
                      }
                      className="p-0.5 text-slate-300 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Live Daily Counters */}
                <div className="grid grid-cols-2 gap-2">
                  {QUOTA_ORDER.map((kind) => {
                    const limit = getEffectiveLimit(kind, safeMultiplier);
                    const used = quotaUsage.counts[kind] || 0;
                    const remaining = Math.max(0, limit - used);
                    const pct = Math.min(100, Math.round((used / Math.max(1, limit)) * 100));
                    return (
                      <div
                        key={kind}
                        className="rounded-lg border border-[#272C37] bg-[#0F1115] p-2 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-white">{QUOTA_LABELS[kind]}</span>
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              remaining > 0 ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {remaining}/{limit}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#1A1E27] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${pct}%`,
                              backgroundColor:
                                remaining === 0 ? "#f43f5e" : "var(--studio-accent)",
                            }}
                          />
                        </div>
                        <p className="text-[10px] text-slate-400 tabular-nums">
                          בסיס {BASE_DAILY_LIMITS[kind]} · נותר {remaining}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Live Server API Key Status */}
                <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] min-w-0">
                    <KeyRound className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                    <span className="font-semibold text-slate-200 truncate">
                      מפתחות API פעילים:{" "}
                      <strong className="text-emerald-400">{supportingKeysCount}</strong>
                      <span className="text-slate-400"> · תקרה ×{maxAllowedMultiplier}</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isCheckingKeys}
                    onClick={onRefreshKeysStatus}
                    aria-label="רענן סטטוס מפתחות"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#272C37] bg-[#161920] text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <RefreshCw className={`h-3 w-3 ${isCheckingKeys ? "animate-spin" : ""}`} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setQuotaOpen(false);
                    onOpenApiKeyGuide();
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg studio-accent-btn py-2 text-xs font-bold cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>פתח הדרכה וערוצי מפתחות API</span>
                </button>
              </div>
            )}
          </div>

          {/* Live Flowing Color Switcher */}
          <div className="relative" ref={paletteRef}>
            <button
              type="button"
              onClick={() => {
                setPaletteOpen((v) => !v);
                setQuotaOpen(false);
              }}
              title="זרימת צבעים וערכות נושא"
              aria-label="זרימת צבעים וערכות נושא"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#161920] px-2.5 text-xs font-semibold text-slate-200 hover:border-amber-400/60 transition-colors cursor-pointer whitespace-nowrap"
            >
              {colorFlowEnabled ? (
                <span
                  className="h-3 w-3 rounded-full border border-white/50 shadow-sm transition-colors duration-700"
                  style={{ backgroundColor: currentFlowStage.swatch }}
                />
              ) : (
                <Palette className="h-4 w-4 studio-accent-text" />
              )}
              <span className="hidden sm:inline">
                {colorFlowEnabled ? `זרימה: ${currentFlowStage.label}` : "צבעים"}
              </span>
            </button>

            {paletteOpen && (
              <div
                role="menu"
                aria-label="זרימת צבעים ובחירת ערכת צבעים"
                className="absolute left-0 top-11 z-50 w-72 rounded-xl border border-[#272C37] bg-[#161920] p-3 shadow-2xl space-y-3"
              >
                {/* Flowing Color Cycle Header */}
                <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-2.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                      <Sparkles className="h-3.5 w-3.5 studio-accent-text" />
                      <span>זרימת צבעים יורדת</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleColorFlow(!colorFlowEnabled)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                        colorFlowEnabled
                          ? "studio-accent-btn"
                          : "border border-[#272C37] bg-[#161920] text-slate-300"
                      }`}
                    >
                      {colorFlowEnabled ? "פעיל" : "כבוי"}
                    </button>
                  </div>

                  {/* Color Sequence Chips */}
                  <div className="grid grid-cols-3 gap-1">
                    {COLOR_FLOW_STAGES.map((stage, idx) => {
                      const active = colorFlowEnabled && idx === flowStageIndex % COLOR_FLOW_STAGES.length;
                      return (
                        <button
                          key={stage.id}
                          type="button"
                          onClick={() => {
                            if (!colorFlowEnabled) onToggleColorFlow(true);
                            onSelectFlowStage(idx);
                          }}
                          className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] cursor-pointer transition-all ${
                            active
                              ? "border-white/70 bg-[#1A1E27] text-white font-bold"
                              : "border-[#272C37] bg-[#161920] text-slate-300 hover:text-white"
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: stage.swatch }}
                          />
                          <span className="truncate">{stage.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {colorFlowEnabled && (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#272C37]">
                      <div className="flex items-center gap-1">
                        {(
                          [
                            { id: "slow", label: "איטי" },
                            { id: "normal", label: "רגיל" },
                            { id: "fast", label: "מהיר" },
                          ] as const
                        ).map((spd) => (
                          <button
                            key={spd.id}
                            type="button"
                            onClick={() => onChangeFlowSpeed(spd.id)}
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                              colorFlowSpeed === spd.id
                                ? "studio-accent-btn font-bold"
                                : "text-slate-400 hover:text-white"
                            }`}
                          >
                            {spd.label}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={onNextFlowColor}
                        className="inline-flex items-center gap-1 rounded-md border border-[#272C37] bg-[#161920] px-2 py-0.5 text-[10px] font-semibold text-slate-200 hover:text-white cursor-pointer"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>הצבע הבא</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Static Themes List */}
                <div className="space-y-1">
                  <p className="px-2 py-0.5 text-[11px] font-bold text-slate-400">
                    או בחר צבע קבוע:
                  </p>
                  <div className="max-h-48 overflow-y-auto space-y-1">
                    {STUDIO_THEMES.map((t) => {
                      const active = !colorFlowEnabled && theme === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            onChangeTheme(t.id);
                            setPaletteOpen(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? "bg-[#1A1E27] text-white font-bold border border-[#272C37]"
                              : "text-slate-300 hover:bg-[#1A1E27]"
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <span className="flex items-center -space-x-1 space-x-reverse">
                              <span
                                className="h-3.5 w-3.5 rounded-full border border-white/30"
                                style={{ backgroundColor: t.swatch }}
                              />
                              <span
                                className="h-3.5 w-3.5 rounded-full border border-white/30"
                                style={{ backgroundColor: t.secondary }}
                              />
                            </span>
                            <span>{t.label}</span>
                          </span>
                          {active && <Check className="h-3.5 w-3.5 studio-accent-text" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            title="הגדרות אישיות ומכסות"
            aria-label="הגדרות אישיות"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#272C37] bg-[#161920] text-slate-200 hover:border-amber-400/60 transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <Settings className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onOpenVoicePicker}
            className="inline-flex items-center gap-1.5 rounded-lg studio-accent-btn px-3 py-2 text-xs sm:text-sm font-bold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <Mic2 className="h-4 w-4 shrink-0" />
            <span className="max-w-[110px] sm:max-w-[150px] truncate">
              {selectedVoice.displayName}
            </span>
            <ChevronDown className="h-4 w-4 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? "סגור תפריט" : "פתח תפריט"}
            className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#272C37] bg-[#161920] text-slate-200 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {colorFlowEnabled && <div className="studio-flow-bar" aria-hidden="true" />}

      {/* Mobile / Tablet Navigation Drawer */}
      {mobileMenuOpen && (
        <nav className="lg:hidden border-t border-[#272C37] bg-[#161920] px-4 py-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const isActive =
              activeTab === item.id || (item.id === "narrators" && activeTab === "yemot");
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`block w-full text-right rounded-lg px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? "bg-[#1A1E27] studio-accent-text font-bold"
                    : "text-slate-300 hover:bg-[#1A1E27]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <div className="mt-2 border-t border-[#272C37] pt-2">
            <button
              type="button"
              onClick={() => {
                onOpenSettings();
                setMobileMenuOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-4 py-2.5 text-right text-sm font-semibold text-white hover:bg-[#1A1E27] cursor-pointer"
            >
              <Settings className="h-4 w-4 shrink-0 studio-accent-text" />
              <span>הגדרות ומכסות יומיות</span>
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
