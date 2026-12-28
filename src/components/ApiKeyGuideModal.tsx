import {
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import { useState } from "react";

export interface ApiKeySlotStatus {
  envName: string;
  label: string;
  configured: boolean;
}

interface ApiKeyGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  supportingKeysCount: number;
  maxAllowedMultiplier: number;
  slots: ApiKeySlotStatus[];
  extraKeysCount: number;
  isCheckingKeys: boolean;
  onRefreshKeysStatus: () => void;
}

const DEFAULT_FALLBACK_SLOTS: ApiKeySlotStatus[] = [
  { envName: "GEMINI_API_KEY", label: "מפתח ראשי (×1)", configured: false },
  { envName: "GEMINI_API_KEY_2", label: "מפתח נוסף #2 (×2)", configured: false },
  { envName: "GEMINI_API_KEY_3", label: "מפתח נוסף #3 (×3)", configured: false },
  { envName: "GEMINI_API_KEY_4", label: "מפתח נוסף #4 (×4)", configured: false },
  { envName: "GEMINI_API_KEY_5", label: "מפתח נוסף #5 (×5)", configured: false },
];

export default function ApiKeyGuideModal({
  isOpen,
  onClose,
  supportingKeysCount,
  maxAllowedMultiplier,
  slots,
  extraKeysCount,
  isCheckingKeys,
  onRefreshKeysStatus,
}: ApiKeyGuideModalProps) {
  const [copiedName, setCopiedName] = useState<string | null>(null);
  const [showAllSlots, setShowAllSlots] = useState(false);

  if (!isOpen) return null;

  const activeSlots = slots.length > 0 ? slots : DEFAULT_FALLBACK_SLOTS;
  const visibleSlots = showAllSlots ? activeSlots : activeSlots.slice(0, 5);

  const handleCopy = async (envName: string) => {
    try {
      await navigator.clipboard.writeText(envName);
      setCopiedName(envName);
      window.setTimeout(() => {
        setCopiedName((curr) => (curr === envName ? null : curr));
      }, 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="הדרכה וחיבור מפתחות API"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#272C37] bg-[#161920] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#272C37] bg-[#12151B] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#272C37] bg-[#1A1E27] text-sky-400">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                פתיחה וחיבור מפתחות API
              </h2>
              <p className="text-xs text-slate-400">
                מדריך קצר לפתיחת מפתח והגדרת המכסות שלך בצורה מאובטחת.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="סגור"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#272C37] bg-[#1D212B] text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Top Section: Clear 3-Step Guide to Create API Keys */}
          <section className="rounded-xl border border-[#272C37] bg-[#0F1115] p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">
                איך פותחים מפתח API חדש (3 צעדים קצרים)
              </h3>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg studio-accent-btn px-3 py-1.5 text-xs font-bold whitespace-nowrap"
              >
                <span>פתח את דף המפתחות</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            <ol className="space-y-2.5 text-xs text-slate-300 leading-relaxed">
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-500/20 font-mono text-[11px] font-bold text-sky-300">
                  1
                </span>
                <span>
                  היכנס ל־Google AI Studio דרך הכפתור למעלה ולחץ על{" "}
                  <strong className="text-white">Create API Key</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-500/20 font-mono text-[11px] font-bold text-sky-300">
                  2
                </span>
                <span>
                  העתק את המפתח שנוצר (ניתן ליצור מפתח נוסף לכל פרויקט שתרצה כדי להגדיל מכסה).
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-500/20 font-mono text-[11px] font-bold text-sky-300">
                  3
                </span>
                <span>
                  פתח את חלונית <strong className="text-white">Settings &gt; Secrets</strong>{" "}
                  בסביבת הפלטפורמה והוסף את המפתח תחת השם של הערוץ הפנוי שמופיע למטה.
                </span>
              </li>
            </ol>
          </section>

          {/* Bottom Section: Server-Side Key Slots & Live Check */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white">
                  ערוצי מפתחות זמינים להרחבת מכסה
                </h3>
                <p className="text-xs text-slate-400">
                  מזוהים כרגע: <strong className="text-emerald-400">{supportingKeysCount}</strong>{" "}
                  מפתחות פעילים · תקרת מכסה נוכחית:{" "}
                  <strong className="studio-accent-text font-mono">×{maxAllowedMultiplier}</strong>
                  {extraKeysCount > 0 && (
                    <span className="text-slate-400">
                      {" "}
                      (כולל {extraKeysCount} מפתחות נוספים מרשימת{" "}
                      <span className="font-mono text-[11px]">GEMINI_EXTRA_API_KEYS</span>)
                    </span>
                  )}
                </p>
              </div>

              <button
                type="button"
                disabled={isCheckingKeys}
                onClick={onRefreshKeysStatus}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#272C37] bg-[#0F1115] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400/60 hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isCheckingKeys ? "animate-spin" : ""}`} />
                <span>בדוק מחדש</span>
              </button>
            </div>

            <div className="space-y-2">
              {visibleSlots.map((slot) => {
                const isCopied = copiedName === slot.envName;
                return (
                  <div
                    key={slot.envName}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                      slot.configured
                        ? "border-emerald-500/35 bg-emerald-500/5"
                        : "border-[#272C37] bg-[#0F1115]"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                          slot.configured ? "bg-emerald-400" : "bg-slate-600"
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{slot.label}</p>
                        <p className="font-mono text-[11px] text-slate-400">{slot.envName}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[11px] font-bold ${
                          slot.configured ? "text-emerald-400" : "text-slate-400"
                        }`}
                      >
                        {slot.configured ? "מחובר ופעיל" : "פנוי להוספה"}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleCopy(slot.envName)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#272C37] bg-[#161920] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-amber-400/50 hover:text-white cursor-pointer"
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            <span className="text-emerald-400">הועתק</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>העתק שם</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {activeSlots.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllSlots((v) => !v)}
                className="text-xs font-semibold studio-accent-text hover:underline cursor-pointer"
              >
                {showAllSlots ? "הצג פחות ערוצים" : `הצג את כל ${activeSlots.length} הערוצים (עד ×10)`}
              </button>
            )}

            {/* Honest security explanation — no browser-side raw API key input field */}
            <div className="flex items-start gap-2.5 rounded-xl border border-sky-400/25 bg-sky-500/10 p-3 text-[11px] text-slate-200 leading-relaxed">
              <ShieldCheck className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
              <p>
                מטעמי אבטחה, אין שדה להזנת מפתחות סודיים ישירות בתוך האפליקציה והם לעולם אינם
                נשמרים בדפדפן. מעתיקים את שם הערוץ למעלה ומדביקים את המפתח רק ב־
                <strong className="text-white">Settings &gt; Secrets</strong>, ואז לוחצים{" "}
                <strong className="text-white">&quot;בדוק מחדש&quot;</strong> כדי לפתוח את המכסה
                החדשה מיד.
              </p>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-[#272C37] bg-[#12151B] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg studio-accent-btn px-5 py-2 text-xs font-bold cursor-pointer"
          >
            סגור
          </button>
        </div>
      </div>
    </div>
  );
}
