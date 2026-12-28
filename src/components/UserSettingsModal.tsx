import {
  Check,
  Gauge,
  HardDrive,
  KeyRound,
  Mic2,
  Palette,
  Plus,
  Minus,
  RefreshCw,
  RotateCcw,
  Settings,
  Sliders,
  Volume2,
  X,
} from "lucide-react";
import { useState } from "react";
import { getVoiceTierBadgeClass } from "../data/voiceMatrix";
import {
  DailyQuotaUsage,
  DEFAULT_USER_SETTINGS,
  QuotaKind,
  StudioTab,
  UserSettings,
  VoicePersona,
} from "../types/studio";
import {
  BASE_DAILY_LIMITS,
  getEffectiveLimit,
  QUOTA_LABELS,
} from "../utils/quotaManager";
import { STUDIO_THEMES } from "./TopBar";
import VoiceLibraryModal from "./VoiceLibraryModal";

interface UserSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: UserSettings;
  onChangeSettings: (next: UserSettings) => void;
  defaultVoice: VoicePersona;
  onSelectDefaultVoice: (voice: VoicePersona) => void;
  favoriteVoiceIds: Set<string>;
  onToggleFavoriteVoice: (voiceId: string) => void;
  onOpenBackup: () => void;
  quotaUsage: DailyQuotaUsage;
  effectiveQuotaMultiplier: number;
  maxAllowedMultiplier: number;
  supportingKeysCount: number;
  isCheckingKeys: boolean;
  onRefreshKeysStatus: () => void;
  onChangeQuotaMultiplier: (next: number) => void;
  onOpenApiKeyGuide: () => void;
}

const STARTUP_TABS: Array<{ id: StudioTab; label: string }> = [
  { id: "voiceover", label: "קריינות חכמה" },
  { id: "narrators", label: "קריינים" },
  { id: "podcast", label: "פודקאסט" },
  { id: "stories", label: "סיפורים" },
  { id: "music", label: "יצירת שירים" },
  { id: "editor", label: "עורך אודיו" },
  { id: "clone", label: "שיבוט קול" },
  { id: "ai_hub", label: "כלי AI" },
];

const QUOTA_KINDS: QuotaKind[] = ["voiceover", "podcast", "music", "story"];

export default function UserSettingsModal({
  isOpen,
  onClose,
  settings,
  onChangeSettings,
  defaultVoice,
  onSelectDefaultVoice,
  favoriteVoiceIds,
  onToggleFavoriteVoice,
  onOpenBackup,
  quotaUsage,
  effectiveQuotaMultiplier,
  maxAllowedMultiplier,
  supportingKeysCount,
  isCheckingKeys,
  onRefreshKeysStatus,
  onChangeQuotaMultiplier,
  onOpenApiKeyGuide,
}: UserSettingsModalProps) {
  const [isVoicePickerOpen, setIsVoicePickerOpen] = useState(false);

  if (!isOpen) return null;

  const update = <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => {
    onChangeSettings({ ...settings, [key]: value });
  };

  const multiplier = Math.max(1, Math.min(effectiveQuotaMultiplier || 1, maxAllowedMultiplier));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="הגדרות אישיות"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#272C37] bg-[#161920] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#272C37] bg-[#12151B] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#272C37] bg-[#1A1E27] studio-accent-text">
              <Settings className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">הגדרות אולפן אישיות</h2>
              <p className="text-xs text-slate-400">
                כל השינויים נשמרים אוטומטית ומוחלים מיידית בכל כלי האולפן.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="סגור הגדרות"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#272C37] bg-[#1D212B] text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Section 1: Daily Quotas & Capacity Expansion */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Gauge className="h-4 w-4 studio-accent-text" />
                <span>מכסות יומיות והרחבת קיבולת</span>
              </h3>

              <div className="inline-flex items-center gap-2 rounded-lg border border-[#272C37] bg-[#0F1115] px-2.5 py-1">
                <span className="text-[11px] text-slate-400">רמת מכסה:</span>
                <button
                  type="button"
                  disabled={multiplier <= 1}
                  onClick={() => onChangeQuotaMultiplier(Math.max(1, multiplier - 1))}
                  aria-label="הקטן מכפיל מכסה"
                  className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#272C37] bg-[#161920] text-slate-200 disabled:opacity-35 cursor-pointer"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="font-mono text-xs font-bold studio-accent-text tabular-nums px-1">
                  ×{multiplier}
                </span>
                <button
                  type="button"
                  disabled={multiplier >= maxAllowedMultiplier}
                  onClick={() => onChangeQuotaMultiplier(Math.min(maxAllowedMultiplier, multiplier + 1))}
                  aria-label="הגדל מכפיל מכסה"
                  title={
                    multiplier >= maxAllowedMultiplier
                      ? "נדרש מפתח API נוסף כדי להגדיל את המכסה"
                      : "הגדל מכפיל מכסה"
                  }
                  className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#272C37] bg-[#161920] text-slate-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {QUOTA_KINDS.map((kind) => {
                const limit = getEffectiveLimit(kind, multiplier);
                const used = quotaUsage.counts[kind] || 0;
                const remaining = Math.max(0, limit - used);
                const pct = Math.min(100, Math.round((used / Math.max(1, limit)) * 100));
                return (
                  <div
                    key={kind}
                    className="rounded-xl border border-[#272C37] bg-[#0F1115] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white">{QUOTA_LABELS[kind]}</span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {used}/{limit}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1A1E27]">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: remaining > 0 ? "var(--studio-accent)" : "#f43f5e",
                        }}
                      />
                    </div>
                    <p className="text-[10px] text-slate-400 tabular-nums">
                      בסיס {BASE_DAILY_LIMITS[kind]} · נותרו {remaining} להיום
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="rounded-xl border border-[#272C37] bg-[#0F1115] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <KeyRound className="h-4 w-4 text-sky-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">
                    מפתחות API פעילים: <span className="text-emerald-400">{supportingKeysCount}</span>{" "}
                    · תקרה: <span className="font-mono studio-accent-text">×{maxAllowedMultiplier}</span>
                  </p>
                  <p className="text-[11px] text-slate-400">
                    רוצה להגדיל את המכסה היומית? פתח את ההדרכה וסטטוס ערוצי המפתחות.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isCheckingKeys}
                  onClick={onRefreshKeysStatus}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#161920] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${isCheckingKeys ? "animate-spin" : ""}`} />
                  <span>רענן</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenApiKeyGuide();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-[11px] font-bold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>הדרכת פתיחה ומפתחות</span>
                </button>
              </div>
            </div>
          </div>

          {/* Section 2: Default Narrator */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Mic2 className="h-4 w-4 text-amber-400" />
              <span>קריין ברירת מחדל</span>
            </h3>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#272C37] bg-[#0F1115] p-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-white">{defaultVoice.displayName}</span>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    #{defaultVoice.voiceNumber}
                  </span>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${getVoiceTierBadgeClass(
                      defaultVoice.tierId
                    )}`}
                  >
                    {defaultVoice.tierLabel}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {defaultVoice.useCaseLabel} · {defaultVoice.languageLabel} · {defaultVoice.genderLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsVoicePickerOpen(true)}
                className="rounded-lg studio-accent-btn px-4 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                שנה קריין ברירת מחדל
              </button>
            </div>
          </div>

          {/* Section 3: Reading Speed & Pitch */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-sky-400" />
              <span>מהירות קריאה וגובה קול</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#272C37] bg-[#0F1115] p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">מהירות קריאה ברירת מחדל</span>
                  <span className="font-mono font-bold text-sky-300 tabular-nums">
                    {settings.defaultSpeed.toFixed(2)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={1.8}
                  step={0.05}
                  value={settings.defaultSpeed}
                  onChange={(e) => update("defaultSpeed", Number(e.target.value))}
                  className="studio-slider studio-slider-cyan w-full"
                />
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { label: "איטי", val: 0.8 },
                    { label: "רגיל", val: 1.0 },
                    { label: "מהיר", val: 1.2 },
                    { label: "אנרגטי", val: 1.4 },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => update("defaultSpeed", preset.val)}
                      className={`rounded-md border py-1 text-[11px] font-medium cursor-pointer ${
                        Math.abs(settings.defaultSpeed - preset.val) < 0.03
                          ? "border-sky-400 bg-sky-500/20 text-sky-200"
                          : "border-[#272C37] bg-[#161920] text-slate-300 hover:text-white"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#272C37] bg-[#0F1115] p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">גוון / גובה קול (Pitch)</span>
                  <span className="font-mono font-bold text-amber-300 tabular-nums">
                    {settings.defaultPitchSemitones > 0
                      ? `+${settings.defaultPitchSemitones}`
                      : settings.defaultPitchSemitones}{" "}
                    st
                  </span>
                </div>
                <input
                  type="range"
                  min={-6}
                  max={6}
                  step={0.5}
                  value={settings.defaultPitchSemitones}
                  onChange={(e) => update("defaultPitchSemitones", Number(e.target.value))}
                  className="studio-slider w-full"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>בס עמוק (-6)</span>
                  <button
                    type="button"
                    onClick={() => update("defaultPitchSemitones", 0)}
                    className="studio-accent-text hover:underline cursor-pointer"
                  >
                    רגיל (0)
                  </button>
                  <span>גבוה (+6)</span>
                </div>
              </div>
            </div>
          </div>

          {/* Section 4: Audio Mixing & Quality Preferences */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sliders className="h-4 w-4 text-emerald-400" />
              <span>איכות סאונד ומיקס</span>
            </h3>

            <div className="rounded-xl border border-[#272C37] bg-[#0F1115] p-4 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-white">בדיקת איכות ושיפור סאונד לפני ייצוא לעורך</p>
                  <p className="text-[11px] text-slate-400">
                    זיהוי רעשי רקע והתאמת עוצמה אוטומטית לפני הוספה לציר הזמן.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => update("autoEnhanceBeforeEditor", !settings.autoEnhanceBeforeEditor)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                    settings.autoEnhanceBeforeEditor
                      ? "bg-emerald-500 text-slate-950"
                      : "border border-[#272C37] bg-[#161920] text-slate-300"
                  }`}
                >
                  {settings.autoEnhanceBeforeEditor ? "פעיל" : "כבוי"}
                </button>
              </div>

              <div className="border-t border-[#272C37] pt-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-white">הנמכת מוזיקה אוטומטית בזמן דיבור (Auto-Ducking)</p>
                  <p className="text-[11px] text-slate-400">מבטיח שהקריינות תמיד נשמעת ברור מעל המוזיקה.</p>
                </div>
                <button
                  type="button"
                  onClick={() => update("defaultAutoDucking", !settings.defaultAutoDucking)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                    settings.defaultAutoDucking
                      ? "bg-sky-400 text-slate-950"
                      : "border border-[#272C37] bg-[#161920] text-slate-300"
                  }`}
                >
                  {settings.defaultAutoDucking ? "פעיל" : "כבוי"}
                </button>
              </div>

              <div className="border-t border-[#272C37] pt-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">עוצמת מוזיקת רקע ברירת מחדל</span>
                  <span className="font-mono text-sky-300 tabular-nums">
                    {Math.round(settings.defaultMusicVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={1.0}
                  step={0.01}
                  value={settings.defaultMusicVolume}
                  onChange={(e) => update("defaultMusicVolume", Number(e.target.value))}
                  className="studio-slider studio-slider-cyan w-full"
                />
              </div>

              <div className="border-t border-[#272C37] pt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-200">עוצמת הבעה בקריינות</label>
                  <select
                    value={settings.defaultExpressionIntensity}
                    onChange={(e) =>
                      update(
                        "defaultExpressionIntensity",
                        e.target.value as UserSettings["defaultExpressionIntensity"]
                      )
                    }
                    className="w-full rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
                  >
                    <option value="subtle">עדינה וטבעית</option>
                    <option value="balanced">מאוזנת (מומלץ)</option>
                    <option value="expressive">עשירה ודרמטית</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-200">פרופיל ייצוא ברירת מחדל</label>
                  <select
                    value={settings.defaultExportProfile}
                    onChange={(e) =>
                      update(
                        "defaultExportProfile",
                        e.target.value as UserSettings["defaultExportProfile"]
                      )
                    }
                    className="w-full rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
                  >
                    <option value="studio-wav">אולפן איכותי (WAV 24kHz)</option>
                    <option value="yemot-ivr">מותאם למרכזייה וטלפון (ימות המשיח)</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Section 5: Flowing Colors & Vibrant Color Themes & Startup Tab */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Palette className="h-4 w-4 text-violet-400" />
              <span>זרימת צבעים ומחליף צבעי אולפן</span>
            </h3>

            {/* Live Downward Color Flow Panel */}
            <div className="rounded-xl border border-[#272C37] bg-[#0F1115] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-white">
                    זרימת צבעים יורדת ומחליפת צבע אוטומטית
                  </p>
                  <p className="text-[11px] text-slate-400">
                    הצבעים זורמים מלמעלה למטה ומתחלפים בהדרגה: סגול → ירוק → כחול → כתום → ורוד → טורקיז.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => update("colorFlowEnabled", !settings.colorFlowEnabled)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                    settings.colorFlowEnabled
                      ? "studio-accent-btn"
                      : "border border-[#272C37] bg-[#161920] text-slate-300"
                  }`}
                >
                  {settings.colorFlowEnabled ? "פעיל" : "כבוי"}
                </button>
              </div>

              {settings.colorFlowEnabled && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#272C37] pt-3">
                  <span className="text-[11px] text-slate-400">מהירות זרימת הצבעים:</span>
                  <div className="flex items-center gap-1.5">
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
                        onClick={() => update("colorFlowSpeed", spd.id)}
                        className={`rounded-lg border px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                          settings.colorFlowSpeed === spd.id
                            ? "studio-accent-btn border-transparent font-bold"
                            : "border-[#272C37] bg-[#161920] text-slate-300 hover:text-white"
                        }`}
                      >
                        {spd.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {STUDIO_THEMES.map((t) => {
                const active = !settings.colorFlowEnabled && settings.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() =>
                      onChangeSettings({
                        ...settings,
                        theme: t.id,
                        colorFlowEnabled: false,
                      })
                    }
                    className={`text-right rounded-xl border p-3 transition-all cursor-pointer ${
                      active
                        ? "border-amber-400 bg-[#1A1E27]"
                        : "border-[#272C37] bg-[#0F1115] hover:border-slate-500"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          style={{ backgroundColor: t.swatch }}
                          className="h-4 w-4 rounded-full border border-white/30"
                        />
                        <span
                          style={{ backgroundColor: t.secondary }}
                          className="h-4 w-4 rounded-full border border-white/30"
                        />
                      </div>
                      {active && <Check className="h-4 w-4 studio-accent-text" />}
                    </div>
                    <p className="mt-2 text-xs font-bold text-white">{t.label}</p>
                    <p className="text-[10px] text-slate-400">
                      {t.mode === "light" ? "ערכת צבע בהירה וקבועה" : "ערכת צבע עמוקה וקבועה"}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl border border-[#272C37] bg-[#0F1115] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-white">דף פתיחה מועדף בהפעלת האולפן</p>
                <p className="text-[11px] text-slate-400">בחר איזה כלי ייפתח ראשון כשתחזור לאפליקציה.</p>
              </div>
              <select
                value={settings.defaultStartupTab}
                onChange={(e) => update("defaultStartupTab", e.target.value as StudioTab)}
                className="rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                {STARTUP_TABS.map((tab) => (
                  <option key={tab.id} value={tab.id}>
                    {tab.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#272C37] bg-[#12151B] px-6 py-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenBackup();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-amber-400/60 cursor-pointer"
            >
              <HardDrive className="h-3.5 w-3.5 studio-accent-text" />
              <span>גיבוי פרויקט מקומי</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeSettings({ ...DEFAULT_USER_SETTINGS })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#161920] px-3 py-2 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>איפוס לברירת מחדל</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg studio-accent-btn px-5 py-2 text-xs font-bold cursor-pointer"
          >
            שמור וסגור
          </button>
        </div>
      </div>

      <VoiceLibraryModal
        isOpen={isVoicePickerOpen}
        onClose={() => setIsVoicePickerOpen(false)}
        selectedVoiceId={defaultVoice.id}
        onSelectVoice={(v) => {
          onSelectDefaultVoice(v);
        }}
        favoriteIds={favoriteVoiceIds}
        onToggleFavorite={onToggleFavoriteVoice}
        previewSpeed={settings.defaultSpeed}
      />
    </div>
  );
}
