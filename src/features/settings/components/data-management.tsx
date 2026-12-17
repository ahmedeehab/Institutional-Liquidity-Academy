'use client';

import { Download, HardDrive, ShieldCheck, ShieldAlert, Trash2, Upload } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress, RadioGroup, RadioGroupItem } from '@/components/ui/controls';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/feedback';
import { Label } from '@/components/ui/label';
import { href } from '@/config/route-utils';
import { contentVersion } from '@/content-runtime/nav-catalog';
import {
  BACKUP_FILE_EXTENSION,
  BACKUP_MIME_TYPE,
  exportBackup,
  importBackupContents,
  readArchive,
  type BackupContents,
  type BackupProgress,
  type ImportMode,
  type ImportReport,
} from '@/db/backup';
import { deleteDatabase, getDatabase } from '@/db/client';
import { DbError, dbErrorMessage, toDbError } from '@/db/errors';
import { SCHEMA_VERSION } from '@/db/schema';
import { appBroadcast } from '@/lib/broadcast';
import { downloadBlob } from '@/lib/download';
import { formatBytes, formatNumber, formatRelativeTime } from '@/lib/format';
import { logger } from '@/lib/diagnostics';
import { LOCAL_KEYS } from '@/lib/storage-keys';
import { useProfileStore } from '@/stores/profile-store';
import { useSettingsStore } from '@/stores/settings-store';

const log = logger('data-management');

const RESET_WORD = 'DELETE';

const PROGRESS_LABELS: Record<BackupProgress['phase'], string> = {
  collecting: 'Reading your data',
  compressing: 'Compressing',
  validating: 'Checking',
  writing: 'Writing the file',
  done: 'Done',
};

/** A readable sentence for any failure; database errors keep their specific explanation. */
function describe(error: unknown): string {
  const mapped = toDbError(error);
  if (mapped.code === 'invalid' || mapped.code === 'version') return mapped.message;
  return dbErrorMessage(mapped.code);
}

function total(counts: Partial<Record<string, number>>): number {
  return Object.values(counts).reduce<number>((sum, value) => sum + (value ?? 0), 0);
}

interface PendingRestore {
  fileName: string;
  contents: BackupContents;
}

/**
 * Settings › Data and storage (Blueprint §7, §20): storage durability, backup to a file, restore
 * from a file (merge or replace) and a full reset of this device. Everything stays on the device;
 * a backup file is the only way data leaves it, and only when the user downloads one.
 */
export function DataManagement() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <StorageCard />
      <BackupCard />
      <RestoreCard />
      <ResetCard />
    </div>
  );
}

function StorageCard() {
  const storage = useSettingsStore((state) => state.storage);
  const refreshStorage = useSettingsStore((state) => state.refreshStorage);
  const requestPersistence = useSettingsStore((state) => state.requestPersistence);
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    void refreshStorage();
  }, [refreshStorage]);

  const share =
    storage.usageBytes !== null && storage.quotaBytes ? Math.min(1, storage.usageBytes / storage.quotaBytes) : null;

  const keepData = async () => {
    setRequesting(true);
    try {
      const granted = await requestPersistence();
      if (granted) toast.success('This browser will keep the academy’s data.');
      else
        toast('The browser did not grant persistent storage.', {
          description: 'Browsers grant it more readily to installed apps and sites you use often. Keep backups.',
        });
    } finally {
      setRequesting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <HardDrive className="size-4 text-muted-foreground" aria-hidden />
          This device
        </CardTitle>
        <CardDescription>Profiles, progress and journal entries are stored in this browser only.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="text-muted-foreground">Space used</span>
            <span className="numeric font-medium">
              {storage.usageBytes === null
                ? 'Unknown'
                : `${formatBytes(storage.usageBytes)} of ${formatBytes(storage.quotaBytes)}`}
            </span>
          </div>
          {share !== null && <Progress value={share * 100} aria-label="Share of the storage quota in use" />}
        </div>
        <div className="flex items-start gap-3 rounded-lg border p-3 text-sm">
          {storage.persisted ? (
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
          ) : (
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          )}
          <div className="space-y-1">
            <p className="font-medium">
              {storage.persisted ? 'Protected from automatic clean-up' : 'May be cleared by the browser'}
            </p>
            <p className="text-muted-foreground">
              {storage.persisted
                ? 'The browser keeps this data until you delete it.'
                : 'When space runs low, the browser may delete data of sites that are not installed or protected.'}
            </p>
          </div>
        </div>
      </CardContent>
      {!storage.persisted && (
        <CardFooter>
          <Button variant="outline" onClick={() => void keepData()} disabled={requesting}>
            <ShieldCheck aria-hidden />
            Keep data on this device
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}

function BackupCard() {
  const profile = useProfileStore((state) => state.profile);
  const profiles = useProfileStore((state) => state.profiles);
  const lastBackupAt = useSettingsStore((state) => state.storage.lastBackupAt);
  const markBackupDone = useSettingsStore((state) => state.markBackupDone);
  const [scope, setScope] = useState<'all' | 'active'>('all');
  const [progress, setProgress] = useState<BackupProgress | null>(null);
  const [running, setRunning] = useState(false);
  const scopeId = useId();

  const createBackup = async () => {
    setRunning(true);
    setProgress(null);
    try {
      const result = await exportBackup(getDatabase(), {
        profileIds: scope === 'active' && profile ? [profile.id] : null,
        appVersion: process.env.NEXT_PUBLIC_APP_VERSION ?? '0.0.0',
        contentVersion,
        schemaVersion: SCHEMA_VERSION,
        onProgress: setProgress,
      });
      downloadBlob(result.blob, result.fileName);
      await markBackupDone(Date.now());
      log.info('backup created', { profiles: result.manifest.profileIds.length, bytes: result.bytes.byteLength });
      toast.success('Backup downloaded', { description: result.fileName });
    } catch (error) {
      log.error('backup failed', { error: String(error) });
      toast.error('The backup could not be created.', { description: describe(error) });
    } finally {
      setRunning(false);
      setProgress(null);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Download className="size-4 text-muted-foreground" aria-hidden />
          Back up
        </CardTitle>
        <CardDescription>
          Download a file with your data. Keep it somewhere safe, such as cloud storage, to move to another device or
          recover after clearing the browser.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm">
          <span className="text-muted-foreground">Last backup: </span>
          <span className="font-medium">{lastBackupAt === null ? 'never' : formatRelativeTime(lastBackupAt)}</span>
        </p>
        {profiles.length > 1 && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Include</legend>
            <RadioGroup value={scope} onValueChange={(value) => setScope(value === 'active' ? 'active' : 'all')}>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="all" id={`${scopeId}-all`} />
                <Label htmlFor={`${scopeId}-all`}>All {profiles.length} profiles on this device</Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="active" id={`${scopeId}-active`} />
                <Label htmlFor={`${scopeId}-active`}>Only {profile?.name ?? 'the active profile'}</Label>
              </div>
            </RadioGroup>
          </fieldset>
        )}
        <div aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
          {running && progress && progress.phase !== 'done'
            ? `${PROGRESS_LABELS[progress.phase]}${progress.total > 0 ? ` (${progress.processed} of ${progress.total})` : ''}…`
            : null}
        </div>
      </CardContent>
      <CardFooter>
        <Button onClick={() => void createBackup()} disabled={running}>
          <Download aria-hidden />
          {running ? 'Creating backup…' : 'Download backup'}
        </Button>
      </CardFooter>
    </Card>
  );
}

function RestoreCard() {
  const reloadProfiles = useProfileStore((state) => state.reload);
  const refreshStorage = useSettingsStore((state) => state.refreshStorage);
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<PendingRestore | null>(null);
  const [mode, setMode] = useState<ImportMode>('merge');
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [running, setRunning] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const inputId = useId();
  const modeId = useId();

  const chooseFile = useCallback(async (file: File | undefined) => {
    setError(null);
    setReport(null);
    setPending(null);
    if (!file) return;
    try {
      const contents = readArchive(new Uint8Array(await file.arrayBuffer()), SCHEMA_VERSION);
      setPending({ fileName: file.name, contents });
    } catch (cause) {
      setError(cause instanceof DbError ? describe(cause) : 'This file is not an academy backup.');
    }
  }, []);

  // A file picked before the page finished loading fired its change event before React listened.
  useEffect(() => {
    const file = inputRef.current?.files?.[0];
    if (file) void chooseFile(file);
  }, [chooseFile]);

  const restore = async () => {
    if (!pending) return;
    setRunning(true);
    setError(null);
    try {
      const result = await importBackupContents(getDatabase(), pending.contents, { mode });
      await reloadProfiles();
      await refreshStorage();
      setReport(result);
      setPending(null);
      if (inputRef.current) inputRef.current.value = '';
      log.info('backup restored', { mode, inserted: total(result.inserted), updated: total(result.updated) });
      toast.success('Backup restored');
    } catch (cause) {
      log.error('restore failed', { error: String(cause) });
      setError(describe(cause));
      throw cause;
    } finally {
      setRunning(false);
    }
  };

  const profileNames = (pending?.contents.tables.profiles ?? [])
    .map((row) => (typeof row.name === 'string' ? row.name : null))
    .filter((name): name is string => name !== null);
  const recordCount = pending ? total(pending.contents.manifest.tableCounts) : 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Upload className="size-4 text-muted-foreground" aria-hidden />
          Restore
        </CardTitle>
        <CardDescription>Bring back data from a backup file made on this or another device.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2">
          <Label htmlFor={inputId}>Backup file</Label>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={`${BACKUP_FILE_EXTENSION},${BACKUP_MIME_TYPE},.zip`}
            onChange={(event) => void chooseFile(event.target.files?.[0])}
            className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-foreground hover:file:bg-accent"
          />
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>The backup cannot be restored</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {pending && (
          <div className="space-y-4">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg border p-3 text-sm">
              <dt className="text-muted-foreground">Made</dt>
              <dd>{new Date(pending.contents.manifest.createdAt).toLocaleString()}</dd>
              <dt className="text-muted-foreground">Profiles</dt>
              <dd>{profileNames.length > 0 ? profileNames.join(', ') : 'None'}</dd>
              <dt className="text-muted-foreground">Records</dt>
              <dd className="numeric">{formatNumber(recordCount)}</dd>
              <dt className="text-muted-foreground">App version</dt>
              <dd>{pending.contents.manifest.appVersion}</dd>
            </dl>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">How to restore</legend>
              <RadioGroup value={mode} onValueChange={(value) => setMode(value === 'replace' ? 'replace' : 'merge')}>
                <div className="flex items-start gap-2">
                  <RadioGroupItem value="merge" id={`${modeId}-merge`} className="mt-0.5" />
                  <Label htmlFor={`${modeId}-merge`} className="flex-col items-start gap-0.5 leading-snug font-normal">
                    <span className="font-medium">Merge</span>
                    <span className="text-muted-foreground">
                      Add what is missing; where both copies exist, keep the newer one.
                    </span>
                  </Label>
                </div>
                <div className="flex items-start gap-2">
                  <RadioGroupItem value="replace" id={`${modeId}-replace`} className="mt-0.5" />
                  <Label
                    htmlFor={`${modeId}-replace`}
                    className="flex-col items-start gap-0.5 leading-snug font-normal"
                  >
                    <span className="font-medium">Replace</span>
                    <span className="text-muted-foreground">
                      Delete these profiles’ data on this device first, then restore the backup exactly.
                    </span>
                  </Label>
                </div>
              </RadioGroup>
            </fieldset>
          </div>
        )}

        {report && <RestoreReport report={report} />}
      </CardContent>
      {pending && (
        <CardFooter>
          <Button
            onClick={() => (mode === 'replace' ? setConfirmReplace(true) : void restore().catch(() => undefined))}
            disabled={running}
          >
            <Upload aria-hidden />
            {running ? 'Restoring…' : 'Restore backup'}
          </Button>
        </CardFooter>
      )}
      <ConfirmDialog
        open={confirmReplace}
        onOpenChange={setConfirmReplace}
        title="Replace data with this backup?"
        description={`The current data of ${profileNames.length > 0 ? profileNames.join(', ') : 'these profiles'} on this device is deleted first. This cannot be undone.`}
        confirmLabel="Replace and restore"
        destructive
        requireTyping={null}
        onConfirm={restore}
      />
    </Card>
  );
}

function RestoreReport({ report }: { report: ImportReport }) {
  const inserted = total(report.inserted);
  const updated = total(report.updated);
  const skipped = total(report.skipped);
  return (
    <Alert>
      <AlertTitle>Restored {formatNumber(inserted + updated)} records</AlertTitle>
      <AlertDescription>
        <p>
          {formatNumber(inserted)} added, {formatNumber(updated)} updated, {formatNumber(skipped)} left as they were.
        </p>
        {report.issues.length > 0 && (
          <ul className="mt-2 list-disc space-y-0.5 pl-4">
            {report.issues.slice(0, 5).map((issue, index) => (
              <li key={`${issue.table}:${issue.id ?? index}`}>
                {issue.table}: {issue.message}
              </li>
            ))}
            {report.issues.length > 5 && <li>{report.issues.length - 5} more issues were skipped.</li>}
          </ul>
        )}
      </AlertDescription>
    </Alert>
  );
}

function ResetCard() {
  const resetDevice = async () => {
    await deleteDatabase();
    try {
      window.localStorage.removeItem(LOCAL_KEYS.displayMirror);
    } catch {
      // Storage can be unavailable in private modes; there is nothing else to clear.
    }
    log.warn('all local data deleted');
    // Other open tabs reload into onboarding; a full load here resets every store.
    appBroadcast().post({ type: 'data.reset' });
    window.location.assign(href('onboarding'));
  };

  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Trash2 className="size-4 text-destructive" aria-hidden />
          Delete all data
        </CardTitle>
        <CardDescription>
          Removes every profile, progress record, flashcard, journal entry and setting from this browser. Download a
          backup first if you may want any of it back.
        </CardDescription>
      </CardHeader>
      <CardFooter>
        <ConfirmDialog
          trigger={
            <Button variant="destructive">
              <Trash2 aria-hidden />
              Delete all data…
            </Button>
          }
          title="Delete all data on this device?"
          description="Every profile and everything recorded in this browser is deleted. Other devices and backup files are not affected. This cannot be undone."
          confirmLabel="Delete everything"
          destructive
          requireTyping={RESET_WORD}
          onConfirm={resetDevice}
        />
      </CardFooter>
    </Card>
  );
}
