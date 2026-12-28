import { DailyQuotaUsage, QuotaKind } from "../types/studio";

export const BASE_DAILY_LIMITS: Record<QuotaKind, number> = {
  voiceover: 20,
  podcast: 5,
  music: 5,
  story: 5,
};

export const QUOTA_LABELS: Record<QuotaKind, string> = {
  voiceover: "קרייניות",
  podcast: "פודקאסטים",
  music: "שירים",
  story: "סיפורים",
};

const STORAGE_KEY = "krinky_daily_quota_usage_v1";

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function createEmptyUsage(): DailyQuotaUsage {
  return {
    date: getTodayKey(),
    counts: {
      voiceover: 0,
      podcast: 0,
      music: 0,
      story: 0,
    },
  };
}

export function loadDailyUsage(): DailyQuotaUsage {
  const today = getTodayKey();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyUsage();
    const parsed = JSON.parse(raw) as Partial<DailyQuotaUsage>;
    if (parsed.date !== today || !parsed.counts) {
      return createEmptyUsage();
    }
    return {
      date: today,
      counts: {
        voiceover: Math.max(0, Number(parsed.counts.voiceover) || 0),
        podcast: Math.max(0, Number(parsed.counts.podcast) || 0),
        music: Math.max(0, Number(parsed.counts.music) || 0),
        story: Math.max(0, Number(parsed.counts.story) || 0),
      },
    };
  } catch {
    return createEmptyUsage();
  }
}

export function saveDailyUsage(usage: DailyQuotaUsage): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(usage));
  } catch {
    // ignore storage quota failures
  }
}

export function getEffectiveLimit(kind: QuotaKind, multiplier: number): number {
  const safeMult = Math.max(1, Math.min(20, Math.floor(multiplier || 1)));
  return BASE_DAILY_LIMITS[kind] * safeMult;
}

export function getRemainingQuota(
  usage: DailyQuotaUsage,
  kind: QuotaKind,
  multiplier: number
): number {
  const limit = getEffectiveLimit(kind, multiplier);
  const used = usage.counts[kind] || 0;
  return Math.max(0, limit - used);
}

export function canConsumeQuota(
  usage: DailyQuotaUsage,
  kind: QuotaKind,
  multiplier: number
): boolean {
  return getRemainingQuota(usage, kind, multiplier) > 0;
}

export function incrementQuotaUsage(
  usage: DailyQuotaUsage,
  kind: QuotaKind
): DailyQuotaUsage {
  const today = getTodayKey();
  const base = usage.date === today ? usage : createEmptyUsage();
  const next: DailyQuotaUsage = {
    date: today,
    counts: {
      ...base.counts,
      [kind]: (base.counts[kind] || 0) + 1,
    },
  };
  saveDailyUsage(next);
  return next;
}
