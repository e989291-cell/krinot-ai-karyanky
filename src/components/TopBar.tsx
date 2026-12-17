import { ChevronDown, Menu, Mic2, X } from "lucide-react";
import { useState } from "react";
import { StudioTab, VoicePersona } from "../types/studio";

interface TopBarProps {
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  selectedVoice: VoicePersona;
  onOpenVoicePicker: () => void;
}

const NAV_ITEMS: Array<{ id: StudioTab; label: string }> = [
  { id: "voiceover", label: "קריינות חכמה" },
  { id: "podcast", label: "פודקאסט" },
  { id: "clone", label: "שיבוט קול" },
  { id: "music", label: "יצירת שירים" },
  { id: "editor", label: "עורך אודיו" },
  { id: "yemot", label: "ימות המשיח" },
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
        {/* Subtle studio sound waves */}
        <path
          d="M5.5 13.5C4.2 15.3 4.2 18.7 5.5 20.5"
          stroke="#38BDF8"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.75"
        />
        <path
          d="M30.5 13.5C31.8 15.3 31.8 18.7 30.5 20.5"
          stroke="#38BDF8"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.75"
        />
        {/* Studio condenser capsule */}
        <rect
          x="12.5"
          y="4"
          width="11"
          height="17"
          rx="5.5"
          fill="#F59E0B"
        />
        {/* Grille lines */}
        <line x1="15" y1="9" x2="21" y2="9" stroke="#0F1115" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="15" y1="12.5" x2="21" y2="12.5" stroke="#0F1115" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="15" y1="16" x2="21" y2="16" stroke="#0F1115" strokeWidth="1.5" strokeLinecap="round" />
        {/* Shock-mount cradle */}
        <path
          d="M9 16.5C9 21.4706 13.0294 25.5 18 25.5C22.9706 25.5 27 21.4706 27 16.5"
          stroke="#E2E8F0"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        {/* Stand stem & base */}
        <line x1="18" y1="25.5" x2="18" y2="31" stroke="#E2E8F0" strokeWidth="2.1" strokeLinecap="round" />
        <line x1="12.5" y1="31.5" x2="23.5" y2="31.5" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      <span className="font-display text-[15px] font-bold tracking-tight text-[#F8FAFC] mt-0.5 whitespace-nowrap">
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
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#272C37] bg-[#13161D]/95 backdrop-blur-md">
      <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Custom Microphone Logo with "קרינקי" underneath */}
        <button
          type="button"
          onClick={() => onSelectTab("voiceover")}
          aria-label="קרינקי — דף הבית"
          className="shrink-0 cursor-pointer rounded-lg px-2 py-1 transition-transform duration-150 hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <KrinyMicrophoneLogo />
        </button>

        {/* Zone 2: 6 clean single-line Hebrew navigation links */}
        <nav className="hidden md:flex items-center gap-5 lg:gap-6" aria-label="ניווט ראשי">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-5 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-sm ${
                  isActive
                    ? "text-amber-400"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-amber-400 rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Voice Picker in Top Menu (10,000 Male Voices) + Mobile drawer toggle */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenVoicePicker}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <Mic2 className="h-4 w-4 shrink-0" />
            <span className="max-w-[140px] sm:max-w-[190px] truncate">
              בחר קול: {selectedVoice.displayName}
            </span>
            <ChevronDown className="h-4 w-4 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? "סגור תפריט" : "פתח תפריט"}
            className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#272C37] bg-[#161920] text-slate-200 hover:bg-[#1E232D] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav className="md:hidden border-t border-[#272C37] bg-[#13161D] px-4 py-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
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
                    ? "bg-[#1E232D] text-amber-400"
                    : "text-slate-300 hover:bg-[#1A1E27] hover:text-white"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
