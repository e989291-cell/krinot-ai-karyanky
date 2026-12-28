import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FolderOpen,
  HardDrive,
  Loader2,
  Save,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AudioAsset, ClonedVoiceProfile, TimelineProject } from "../types/studio";
import {
  BackupSelectionOptions,
  buildProjectBackupBlob,
  formatBytes,
  parseAndValidateBackup,
  ProjectBackupData,
  triggerBackupDownload,
} from "../utils/projectBackup";

export type RestoreMode = "replace" | "merge";

interface ProjectBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectName: string;
  onChangeProjectName: (name: string) => void;
  project: TimelineProject;
  assets: AudioAsset[];
  clones: ClonedVoiceProfile[];
  favoriteVoiceIds: Set<string>;
  selectedVoiceId: string;
  onRestoreBackup: (backup: ProjectBackupData, mode: RestoreMode) => Promise<void>;
}

export default function ProjectBackupModal({
  isOpen,
  onClose,
  projectName,
  onChangeProjectName,
  project,
  assets,
  clones,
  favoriteVoiceIds,
  selectedVoiceId,
  onRestoreBackup,
}: ProjectBackupModalProps) {
  const [activeMode, setActiveMode] = useState<"save" | "load">("save");
  const [nameInput, setNameInput] = useState<string>(projectName);
  const [options, setOptions] = useState<BackupSelectionOptions>({
    includeAssets: true,
    includeClones: true,
    includeFavorites: true,
  });
  const [isSaving, setIsSaving] = useState(false);
  const [saveDoneMsg, setSaveDoneMsg] = useState<string | null>(null);

  // Restore state
  const [parsedBackup, setParsedBackup] = useState<ProjectBackupData | null>(null);
  const [loadedFileSize, setLoadedFileSize] = useState<number>(0);
  const [loadedFileName, setLoadedFileName] = useState<string>("");
  const [restoreMode, setRestoreMode] = useState<RestoreMode>("replace");
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setNameInput(projectName);
      setSaveDoneMsg(null);
      setErrorMsg(null);
      setParsedBackup(null);
      setLoadedFileName("");
      setLoadedFileSize(0);
    }
  }, [isOpen, projectName]);

  const estimatedBytes = useMemo(() => {
    if (!isOpen) return 0;
    let total = 1500 + project.clips.length * 400;
    if (options.includeAssets) {
      for (const a of assets) {
        total += a.audioBase64.length + 600;
      }
    }
    if (options.includeClones) {
      for (const c of clones) {
        total += c.sampleAudioBase64.length + 900;
      }
    }
    if (options.includeFavorites) {
      total += favoriteVoiceIds.size * 40;
    }
    return total;
  }, [isOpen, project.clips.length, assets, clones, favoriteVoiceIds.size, options]);

  if (!isOpen) return null;

  const hasExistingData =
    project.clips.length > 0 || assets.length > 0 || clones.length > 0;

  const handleDownloadBackup = () => {
    setErrorMsg(null);
    setSaveDoneMsg(null);
    setIsSaving(true);
    try {
      const cleanName = nameInput.trim() || "פרויקט קרינקי";
      onChangeProjectName(cleanName);
      const { blob, byteSize } = buildProjectBackupBlob({
        projectName: cleanName,
        project,
        assets,
        clones,
        favoriteVoiceIds: Array.from(favoriteVoiceIds),
        selectedVoiceId,
        options,
      });
      const fileName = triggerBackupDownload(blob, cleanName);
      setSaveDoneMsg(
        `קובץ הגיבוי "${fileName}" נשמר בהצלחה (${formatBytes(byteSize)}).`
      );
    } catch {
      setErrorMsg("אירעה שגיאה ביצירת קובץ הגיבוי. נסה להקטין את תכולת הקבצים.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setSaveDoneMsg(null);
    setParsedBackup(null);
    setIsReadingFile(true);
    try {
      const text = await file.text();
      const validated = parseAndValidateBackup(text);
      setParsedBackup(validated);
      setLoadedFileName(file.name);
      setLoadedFileSize(file.size);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "לא ניתן לקרוא את קובץ הגיבוי שנבחר."
      );
    } finally {
      setIsReadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleConfirmRestore = async () => {
    if (!parsedBackup) return;
    setErrorMsg(null);
    setIsRestoring(true);
    try {
      await onRestoreBackup(parsedBackup, restoreMode);
      onClose();
    } catch {
      setErrorMsg("אירעה שגיאה בשחזור הפרויקט מהקובץ.");
    } finally {
      setIsRestoring(false);
    }
  };

  const formatSavedDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString("he-IL", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="שמירה וטעינה של פרויקטים בקובץ גיבוי מקומי"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#272C37] bg-[#161920]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#272C37] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                שמירה וטעינת פרויקט (גיבוי מקומי)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                שמור את כל ציר הזמן, ההקלטות, השירים, הפודקאסטים והקולות המשובטים בקובץ אחד במחשב
              </p>
            </div>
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

        {/* Mode Tabs */}
        <div className="border-b border-[#272C37] bg-[#12151B] px-6 py-3">
          <div className="inline-flex rounded-lg border border-[#272C37] bg-[#0F1115] p-1 gap-1">
            <button
              type="button"
              onClick={() => {
                setActiveMode("save");
                setErrorMsg(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeMode === "save"
                  ? "bg-amber-500 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Save className="h-3.5 w-3.5" />
              <span>שמור פרויקט לקובץ</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveMode("load");
                setErrorMsg(null);
                setSaveDoneMsg(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeMode === "load"
                  ? "bg-sky-400 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>טען פרויקט מגיבוי</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {activeMode === "save" ? (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  שם הפרויקט בקובץ הגיבוי
                </label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="לדוגמה: קמפיין חגים / פרק 1 פודקאסט"
                  className="w-full rounded-lg border border-[#272C37] bg-[#0F1115] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>

              {/* Current Studio Content Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3">
                  <div className="text-[11px] text-slate-400">קליפים בעורך</div>
                  <div className="mt-1 font-mono text-lg font-bold text-amber-400 tabular-nums">
                    {project.clips.length}
                  </div>
                </div>
                <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3">
                  <div className="text-[11px] text-slate-400">קבצי אודיו</div>
                  <div className="mt-1 font-mono text-lg font-bold text-sky-400 tabular-nums">
                    {assets.length}
                  </div>
                </div>
                <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3">
                  <div className="text-[11px] text-slate-400">קולות משובטים</div>
                  <div className="mt-1 font-mono text-lg font-bold text-emerald-400 tabular-nums">
                    {clones.length}
                  </div>
                </div>
                <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-3">
                  <div className="text-[11px] text-slate-400">גודל משוער</div>
                  <div className="mt-1 font-mono text-base font-bold text-white tabular-nums" dir="ltr">
                    {formatBytes(estimatedBytes)}
                  </div>
                </div>
              </div>

              {/* What to Include */}
              <div className="rounded-lg border border-[#272C37] bg-[#0F1115] p-4 space-y-2.5">
                <div className="text-xs font-bold text-white">מה לכלול בקובץ הגיבוי?</div>

                <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={options.includeAssets}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, includeAssets: e.target.checked }))
                    }
                    className="h-3.5 w-3.5 accent-amber-500"
                  />
                  <span>כל קבצי האודיו שנוצרו או הועלו (קריינות, שירים ופודקאסטים — מומלץ)</span>
                </label>

                <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={options.includeClones}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, includeClones: e.target.checked }))
                    }
                    className="h-3.5 w-3.5 accent-amber-500"
                  />
                  <span>קולות משובטים אישיים ({clones.length})</span>
                </label>

                <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={options.includeFavorites}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, includeFavorites: e.target.checked }))
                    }
                    className="h-3.5 w-3.5 accent-amber-500"
                  />
                  <span>קולות מועדפים והקול הפעיל ({favoriteVoiceIds.size} מועדפים)</span>
                </label>

                <p className="text-[11px] text-slate-400 pt-1">
                  ציר הזמן, החיתוכים, האפקטים, ה-EQ, המיקס וההנמכה האוטומטית (Auto-Ducking) נשמרים תמיד.
                </p>
              </div>

              {!options.includeAssets && project.clips.length > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                  <span>
                    ללא הכללת קבצי האודיו, קליפים בעורך יישארו ללא קול אם תטען את הגיבוי במחשב אחר.
                  </span>
                </div>
              )}

              {saveDoneMsg && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{saveDoneMsg}</span>
                </div>
              )}
            </>
          ) : (
            <>
              {/* Upload Backup Dropzone */}
              <div
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#2F3644] bg-[#0F1115] px-6 py-8 text-center transition-colors hover:border-sky-400/70 hover:bg-[#131720] cursor-pointer"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.krinky.json,application/json"
                  className="hidden"
                  onChange={(e) => handleFileSelected(e.target.files?.[0])}
                />
                {isReadingFile ? (
                  <>
                    <Loader2 className="h-8 w-8 animate-spin text-sky-400 mb-2" />
                    <p className="text-sm font-medium text-slate-200">קורא ומאמת קובץ גיבוי...</p>
                  </>
                ) : (
                  <>
                    <Upload className="h-8 w-8 text-sky-400 mb-2" />
                    <p className="text-sm font-bold text-white">
                      לחץ כאן לבחירת קובץ גיבוי (‎.krinky.json)
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      הקובץ נטען מקומית בדפדפן בלבד ללא העלאה לשרת חיצוני
                    </p>
                  </>
                )}
              </div>

              {/* Parsed Backup Preview */}
              {parsedBackup && (
                <div className="rounded-xl border border-sky-400/40 bg-[#0F1115] p-4 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-sky-400">
                        קובץ גיבוי תקין מוכן לטעינה
                      </div>
                      <h3 className="text-base font-bold text-white mt-0.5">
                        {parsedBackup.projectName}
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                        {loadedFileName} · {formatBytes(loadedFileSize)} · נשמר ב-
                        {formatSavedDate(parsedBackup.savedAt)}
                      </p>
                    </div>
                    <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                    <div className="rounded-lg border border-[#272C37] bg-[#161920] p-2.5">
                      <div className="font-mono text-base font-bold text-amber-400 tabular-nums">
                        {parsedBackup.project.clips.length}
                      </div>
                      <div className="text-[10px] text-slate-400">קליפים בעורך</div>
                    </div>
                    <div className="rounded-lg border border-[#272C37] bg-[#161920] p-2.5">
                      <div className="font-mono text-base font-bold text-sky-400 tabular-nums">
                        {parsedBackup.assets.length}
                      </div>
                      <div className="text-[10px] text-slate-400">קבצי אודיו</div>
                    </div>
                    <div className="rounded-lg border border-[#272C37] bg-[#161920] p-2.5">
                      <div className="font-mono text-base font-bold text-emerald-400 tabular-nums">
                        {parsedBackup.clones.length}
                      </div>
                      <div className="text-[10px] text-slate-400">קולות משובטים</div>
                    </div>
                    <div className="rounded-lg border border-[#272C37] bg-[#161920] p-2.5">
                      <div className="font-mono text-base font-bold text-white tabular-nums">
                        {parsedBackup.favoriteVoiceIds.length}
                      </div>
                      <div className="text-[10px] text-slate-400">מועדפים</div>
                    </div>
                  </div>

                  {/* Restore Mode */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-white">אופן הטעינה:</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setRestoreMode("replace")}
                        className={`rounded-lg border p-3 text-right transition-colors cursor-pointer ${
                          restoreMode === "replace"
                            ? "border-amber-500 bg-amber-500/15"
                            : "border-[#272C37] bg-[#161920] hover:border-slate-500"
                        }`}
                      >
                        <div className="text-xs font-bold text-white">החלף פרויקט נוכחי</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          משחזר במדויק את כל הסטודיו כפי שנשמר בגיבוי
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRestoreMode("merge")}
                        className={`rounded-lg border p-3 text-right transition-colors cursor-pointer ${
                          restoreMode === "merge"
                            ? "border-sky-400 bg-sky-500/15"
                            : "border-[#272C37] bg-[#161920] hover:border-slate-500"
                        }`}
                      >
                        <div className="text-xs font-bold text-white">מזג עם הקיים</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          מוסיף את הקבצים והקולות המשובטים בלי למחוק קיימים
                        </div>
                      </button>
                    </div>
                  </div>

                  {restoreMode === "replace" && hasExistingData && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                      <span>
                        הפעולה תחליף את ציר הזמן והקבצים הקיימים בסטודיו. אם תרצה לשמור אותם, הורד קודם גיבוי בלשונית &quot;שמור פרויקט לקובץ&quot;.
                      </span>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#272C37] bg-[#12151B] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#272C37] bg-[#161920] px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-[#1E232D] hover:text-white cursor-pointer"
          >
            סגור
          </button>

          {activeMode === "save" ? (
            <button
              type="button"
              onClick={handleDownloadBackup}
              disabled={isSaving}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>{isSaving ? "יוצר גיבוי..." : "הורד קובץ גיבוי למחשב"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirmRestore}
              disabled={!parsedBackup || isRestoring}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-400 px-5 py-2.5 text-xs sm:text-sm font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-40 cursor-pointer"
            >
              {isRestoring ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FolderOpen className="h-4 w-4" />
              )}
              <span>
                {isRestoring
                  ? "טוען פרויקט..."
                  : restoreMode === "replace"
                    ? "שחזר והחלף פרויקט עכשיו"
                    : "מזג פרויקט עכשיו"}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
