'use client';

/**
 * The trade import wizard (Blueprint §15.1 import): choose a platform's trade report, check the columns, time format
 * and zone and the words it uses for buy and sell (a saved mapping profile fills them in when the file matches one),
 * see which trades are new and which are already in the journal, then import the new ones as unreviewed entries.
 */

import { useLiveQuery } from 'dexie-react-hooks';
import Link from 'next/link';
import { useEffect, useId, useState, type ChangeEvent } from 'react';
import { FileUp, Trash2 } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/controls';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/misc';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { href } from '@/config/route-utils';
import { getRepositories } from '@/db/client';
import { dbErrorMessage, toDbError } from '@/db/errors';
import {
  IMPORT_TIME_ZONES,
  IMPORT_TRADE_KIND_LABELS,
  JOURNAL_FIELD_LABELS,
  OHLCV_TIME_FORMATS,
  TIME_FORMAT_LABELS,
  type OhlcvTimeFormat,
} from '@/engines/importers/options';
import {
  IMPORT_TRADE_KINDS,
  JOURNAL_IMPORT_FIELDS,
  REQUIRED_JOURNAL_FIELDS,
  type ImportTradeKind,
  type JournalCsvMapping,
  type JournalImportField,
} from '@/engines/importers/types';
import { normaliseSymbol } from '@/engines/journal/derive';
import { cn } from '@/lib/cn';
import { formatInZone } from '@/lib/time';
import { newId } from '@/lib/ids';
import type { CsvPreview } from '@/workers/import-client';
import { useJournalEntries, useJournalProfile } from '../hooks/use-journal';
import { checkTradeFile, importTrades, readTradeFile, releaseTradeFile, type CheckedImport } from '../lib/import';
import { bestMapping, deleteMapping, mappingsKey, readMappings, saveMapping } from '../lib/mappings';

const NONE = '__none__';
const REQUIRED = new Set<JournalImportField>(REQUIRED_JOURNAL_FIELDS);
const VERDICT_LABELS = {
  new: 'New',
  'in-journal': 'Already in the journal',
  'repeated-in-file': 'Repeated in the file',
} as const;

const words = (text: string) =>
  [...new Set(text.split(',').map((word) => word.trim().toLowerCase()))].filter(Boolean).slice(0, 20);

export function JournalImport() {
  const profile = useJournalProfile();
  if (profile.status === 'no-profile')
    return (
      <EmptyState
        icon="journal"
        title="Create a profile to keep a journal"
        description="Imported trades are saved in your profile on this device."
        action={{ label: 'Create a profile', href: href('onboarding') }}
      />
    );
  if (profile.status !== 'ready' || !profile.profileId) return <Skeleton className="h-96 w-full rounded-xl" />;
  return <ImportWizard profileId={profile.profileId} timeZone={profile.timeZone} currency={profile.currency} />;
}

function ImportWizard({ profileId, timeZone, currency }: { profileId: string; timeZone: string; currency: string }) {
  const id = useId();
  const journal = useJournalEntries(profileId);
  const mappings =
    useLiveQuery(
      async () => readMappings(await getRepositories().settings.get(mappingsKey(profileId))),
      [profileId],
      [] as JournalCsvMapping[],
    ) ?? [];
  const [preview, setPreview] = useState<(CsvPreview & { fileName: string }) | null>(null);
  const [mapping, setMapping] = useState<JournalCsvMapping | null>(null);
  const [matched, setMatched] = useState<string | null>(null);
  const [unknownWords, setUnknownWords] = useState<string[]>([]);
  const [checked, setChecked] = useState<CheckedImport | null>(null);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState<'reading' | 'checking' | 'importing' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [imported, setImported] = useState<number | null>(null);

  useEffect(
    () => () => {
      void releaseTradeFile();
    },
    [],
  );

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy('reading');
    setError(null);
    setChecked(null);
    setImported(null);
    try {
      const read = await readTradeFile(file);
      setPreview({ ...read, fileName: file.name });
      const saved = bestMapping(mappings, read.header);
      setMatched(saved?.name ?? null);
      setUnknownWords(read.trades.unknownDirections);
      setMapping(
        saved ?? {
          id: newId(),
          name: file.name.replace(/\.(csv|txt)$/i, '').slice(0, 60) || 'My platform',
          columns: read.trades.columns,
          timeFormat: read.trades.timeFormat ?? 'auto',
          timeZone: 'UTC',
          decimalSeparator: read.trades.decimalSeparator,
          directionValues: read.trades.directionValues,
          defaultKind: 'live',
          account: '',
          currency,
        },
      );
    } catch (cause) {
      setPreview(null);
      setMapping(null);
      setError(cause instanceof Error ? cause.message : 'The file could not be read.');
    } finally {
      setBusy(null);
    }
  };

  const patch = (value: Partial<JournalCsvMapping>) => {
    if (!mapping) return;
    setMapping({ ...mapping, ...value });
    setChecked(null);
  };
  const setColumn = (field: JournalImportField, value: string) => {
    if (!mapping) return;
    const columns = { ...mapping.columns };
    if (value === NONE) delete columns[field];
    else columns[field] = value;
    patch({ columns });
  };
  const missing = mapping ? REQUIRED_JOURNAL_FIELDS.filter((field) => !mapping.columns[field]) : [];

  const check = async () => {
    if (!mapping || !journal) return;
    setBusy('checking');
    setError(null);
    try {
      setChecked(await checkTradeFile(mapping, journal));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The trades could not be checked.');
    } finally {
      setBusy(null);
    }
  };

  const run = async () => {
    if (!mapping || !checked) return;
    setBusy('importing');
    setError(null);
    try {
      if (remember) await saveMapping(profileId, mapping);
      const count = await importTrades(profileId, mapping, checked);
      setImported(count);
      setChecked(null);
    } catch (cause) {
      setError(dbErrorMessage(toDbError(cause).code));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon="journal"
        title="Import trades"
        description="Bring in a trade history from MetaTrader, cTrader, TradingView or any platform that exports a CSV. Trades already in your journal are left out."
      />

      <section aria-labelledby={`${id}-file`} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
        <h2 id={`${id}-file`} className="text-base font-semibold">
          1. Choose the file
        </h2>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-input`}>Trade report (CSV)</Label>
          <Input
            id={`${id}-input`}
            type="file"
            accept=".csv,.txt,text/csv"
            onChange={(event) => void choose(event)}
            disabled={busy !== null}
          />
        </div>
        {busy === 'reading' && <p className="text-sm text-muted-foreground">Reading the file…</p>}
        {preview && (
          <p className="text-sm text-muted-foreground">
            {preview.fileName}: {preview.rowCount.toLocaleString('en-US')} rows, {preview.header.length} columns.
            {matched ? ` The saved mapping “${matched}” fits it.` : ' Check the columns below.'}
          </p>
        )}
        {mappings.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">Saved mappings ({mappings.length})</summary>
            <ul className="mt-2 flex flex-col gap-1">
              {mappings.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 rounded-md border px-2 py-1">
                  <span>
                    {item.name}
                    {item.account && <span className="text-muted-foreground"> · {item.account}</span>}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete the mapping ${item.name}`}
                    onClick={() => void deleteMapping(profileId, item.id)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {preview && mapping && (
        <section aria-labelledby={`${id}-map`} className="flex flex-col gap-4 rounded-xl border bg-card p-4">
          <h2 id={`${id}-map`} className="text-base font-semibold">
            2. Check the columns
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {JOURNAL_IMPORT_FIELDS.map((field) => (
              <div key={field} className="flex flex-col gap-1">
                <Label htmlFor={`${id}-${field}`}>
                  {JOURNAL_FIELD_LABELS[field]}
                  {REQUIRED.has(field) && <span className="text-destructive"> *</span>}
                </Label>
                <Select value={mapping.columns[field] ?? NONE} onValueChange={(value) => setColumn(field, value)}>
                  <SelectTrigger
                    id={`${id}-${field}`}
                    aria-invalid={REQUIRED.has(field) && !mapping.columns[field] ? true : undefined}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Not in the file</SelectItem>
                    {preview.header.map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${id}-format`}>Time format</Label>
              <Select
                value={mapping.timeFormat}
                onValueChange={(value) => patch({ timeFormat: value as OhlcvTimeFormat })}
              >
                <SelectTrigger id={`${id}-format`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {OHLCV_TIME_FORMATS.map((format) => (
                    <SelectItem key={format} value={format}>
                      {TIME_FORMAT_LABELS[format]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${id}-zone`}>Times are in</Label>
              <Select value={mapping.timeZone} onValueChange={(value) => patch({ timeZone: value })}>
                <SelectTrigger id={`${id}-zone`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[
                    ...IMPORT_TIME_ZONES,
                    ...(IMPORT_TIME_ZONES.some((zone) => zone.id === timeZone)
                      ? []
                      : [{ id: timeZone, label: `My zone (${timeZone})` }]),
                  ].map((zone) => (
                    <SelectItem key={zone.id} value={zone.id}>
                      {zone.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${id}-decimal`}>Decimal separator</Label>
              <Select
                value={mapping.decimalSeparator}
                onValueChange={(value) => patch({ decimalSeparator: value as '.' | ',' })}
              >
                <SelectTrigger id={`${id}-decimal`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value=".">Point (1.0850)</SelectItem>
                  <SelectItem value=",">Comma (1,0850)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${id}-kind`}>The trades are</Label>
              <Select
                value={mapping.defaultKind}
                onValueChange={(value) => patch({ defaultKind: value as ImportTradeKind })}
              >
                <SelectTrigger id={`${id}-kind`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {IMPORT_TRADE_KINDS.map((kind) => (
                    <SelectItem key={kind} value={kind}>
                      {IMPORT_TRADE_KIND_LABELS[kind]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${id}-long`}>Buy words</Label>
              <Input
                key={`${mapping.id}-long`}
                id={`${id}-long`}
                defaultValue={mapping.directionValues.long.join(', ')}
                onBlur={(event) =>
                  patch({ directionValues: { ...mapping.directionValues, long: words(event.target.value) } })
                }
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${id}-short`}>Sell words</Label>
              <Input
                key={`${mapping.id}-short`}
                id={`${id}-short`}
                defaultValue={mapping.directionValues.short.join(', ')}
                onBlur={(event) =>
                  patch({ directionValues: { ...mapping.directionValues, short: words(event.target.value) } })
                }
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${id}-account`}>Account</Label>
              <Input
                id={`${id}-account`}
                value={mapping.account}
                maxLength={60}
                placeholder="e.g. Demo 1"
                onChange={(event) => patch({ account: event.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${id}-currency`}>Account currency</Label>
              <Input
                id={`${id}-currency`}
                value={mapping.currency}
                maxLength={8}
                onChange={(event) => patch({ currency: event.target.value.toUpperCase() })}
              />
            </div>
          </div>
          {unknownWords.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Other words in the buy-or-sell column: {unknownWords.join(', ')}. Add them above if they are trades.
            </p>
          )}
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-xs">
              <caption className="sr-only">The file’s first rows</caption>
              <thead className="bg-muted/50">
                <tr>
                  {preview.header.map((name) => (
                    <th key={name} scope="col" className="px-2 py-1 text-left font-medium whitespace-nowrap">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.rows
                  .map((cells, at) => ({ line: at + (preview.dialect.hasHeader ? 2 : 1), cells }))
                  .map((row) => (
                    <tr key={row.line} className="border-t">
                      {preview.header.map((name, column) => (
                        <td key={name} className="px-2 py-1 font-mono whitespace-nowrap">
                          {row.cells[column] ?? ''}
                        </td>
                      ))}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {missing.length > 0 && (
            <p role="alert" className="text-sm text-destructive">
              Choose the {missing.map((field) => JOURNAL_FIELD_LABELS[field].toLowerCase()).join(', ')} column.
            </p>
          )}
          <Button
            type="button"
            className="self-start"
            onClick={() => void check()}
            disabled={busy !== null || missing.length > 0 || !journal}
          >
            <FileUp aria-hidden />
            {busy === 'checking' ? 'Checking…' : 'Check the trades'}
          </Button>
        </section>
      )}

      {checked && mapping && (
        <section aria-labelledby={`${id}-check`} className="flex flex-col gap-4 rounded-xl border bg-card p-4">
          <h2 id={`${id}-check`} className="text-base font-semibold">
            3. Import
          </h2>
          <div className="flex flex-wrap gap-2 text-sm">
            <Badge>{checked.fresh} new</Badge>
            <Badge variant="secondary">{checked.inJournal} already in the journal</Badge>
            {checked.repeated > 0 && <Badge variant="secondary">{checked.repeated} repeated in the file</Badge>}
            {checked.result.skipped > 0 && (
              <Badge variant="outline">{checked.result.skipped} non-trade rows skipped</Badge>
            )}
            {checked.result.errorCount > 0 && (
              <Badge variant="destructive">{checked.result.errorCount} rows not read</Badge>
            )}
          </div>
          {checked.result.errors.length > 0 && (
            <Alert>
              <AlertTitle>Rows that could not be read</AlertTitle>
              <AlertDescription>
                <ul className="list-disc space-y-0.5 pl-5 text-xs">
                  {checked.result.errors.slice(0, 8).map((item) => (
                    <li key={`${item.row}-${item.message}`}>
                      {item.row > 0 ? `Line ${item.row}: ` : ''}
                      {item.message}
                    </li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}
          {checked.rows.length > 0 && (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-xs">
                <caption className="sr-only">The first trades read from the file</caption>
                <thead className="bg-muted/50">
                  <tr>
                    {['Opened', 'Trade', 'Size', 'Entry', 'Exit', 'Stop', 'Profit', ''].map((name) => (
                      <th key={name} scope="col" className="px-2 py-1 text-left font-medium whitespace-nowrap">
                        {name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {checked.rows.slice(0, 20).map(({ row, verdict }) => (
                    <tr key={`${row.line}`} className={cn('border-t', verdict !== 'new' && 'text-muted-foreground')}>
                      <td className="px-2 py-1 whitespace-nowrap">
                        {formatInZone(row.openTime, timeZone, 'd MMM yyyy HH:mm')}
                      </td>
                      <td className="px-2 py-1 whitespace-nowrap">
                        {row.direction === 'long' ? 'Long' : 'Short'} {normaliseSymbol(row.symbol)}
                      </td>
                      <td className="px-2 py-1">{row.quantity}</td>
                      <td className="px-2 py-1 font-mono">{row.entryPrice}</td>
                      <td className="px-2 py-1 font-mono">{row.exitPrice ?? 'open'}</td>
                      <td className="px-2 py-1 font-mono">{row.stopLoss ?? '—'}</td>
                      <td className="px-2 py-1 font-mono">{row.profit ?? '—'}</td>
                      <td className="px-2 py-1 whitespace-nowrap">{VERDICT_LABELS[verdict]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex items-center gap-2">
              <Checkbox
                id={`${id}-remember`}
                checked={remember}
                onCheckedChange={(value) => setRemember(value === true)}
              />
              <Label htmlFor={`${id}-remember`} className="text-sm font-normal">
                Save this mapping as
              </Label>
            </div>
            <Input
              aria-label="Mapping name"
              value={mapping.name}
              maxLength={60}
              className="h-8 w-56"
              disabled={!remember}
              onChange={(event) => setMapping({ ...mapping, name: event.target.value })}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Trades without a stop have no R until you add one. Profit comes from the file, so it matches your platform;
            R is measured from each trade’s stop.
          </p>
          <Button
            type="button"
            className="self-start"
            onClick={() => void run()}
            disabled={busy !== null || checked.fresh === 0 || (remember && !mapping.name.trim())}
          >
            {busy === 'importing'
              ? 'Importing…'
              : `Import ${checked.fresh} ${checked.fresh === 1 ? 'trade' : 'trades'}`}
          </Button>
        </section>
      )}

      {imported !== null && (
        <Alert>
          <AlertTitle>
            {imported} {imported === 1 ? 'trade' : 'trades'} imported
          </AlertTitle>
          <AlertDescription className="flex flex-col gap-2">
            They are waiting for your review, with nothing filled in beyond the platform’s figures.
            <span className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link href={href('journal', undefined, { status: 'closed', review: 'unreviewed' })}>Review them</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href={href('journalAnalytics')}>See the analytics</Link>
              </Button>
            </span>
          </AlertDescription>
        </Alert>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
