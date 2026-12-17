'use client';

/**
 * Importing a CSV of bars: choose the file, check the columns, the time format and zone, the instrument and the
 * price scale the importer guessed, then check the bars (rows it could not read, repairs, duplicates, the base
 * timeframe, gaps) and save them to the profile. Reading and checking run in the import worker, which keeps the
 * file's rows, so a large file does not freeze the page; the page holds a preview and the checked bars.
 */

import { useEffect, useId, useState, type ChangeEvent } from 'react';
import { FileUp } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { DatasetRecord } from '@/db/records';
import type { OhlcvImportField } from '@/engines/importers/types';
import type { OhlcvMapping } from '@/engines/importers/ohlcv';
import {
  IMPORT_TIME_ZONES,
  OHLCV_TIME_FORMATS,
  TIME_FORMAT_LABELS,
  type OhlcvTimeFormat,
} from '@/engines/importers/options';
import { INSTRUMENTS } from '@/engines/scenario/instruments';
import type { CheckedBars, CsvPreview } from '@/workers/import-client';
import { checkImportedBars, readImportFile, releaseImportFile, saveDataset } from '../lib/import';

const FIELDS: { field: OhlcvImportField; label: string; required: boolean }[] = [
  { field: 'date', label: 'Date', required: false },
  { field: 'time', label: 'Time', required: false },
  { field: 'open', label: 'Open', required: true },
  { field: 'high', label: 'High', required: true },
  { field: 'low', label: 'Low', required: true },
  { field: 'close', label: 'Close', required: true },
  { field: 'volume', label: 'Volume', required: false },
];
const NONE = '__none__';
const SCALES = [1, 0.1, 0.01, 0.001, 0.0001, 0.00001];
const TIMEFRAME_NAMES: Record<string, string> = {
  M1: '1-minute',
  M5: '5-minute',
  M15: '15-minute',
  H1: '1-hour',
  H4: '4-hour',
  D1: 'daily',
};

interface Loaded {
  preview: CsvPreview;
  fileName: string;
}

export function DatasetImport({
  profileId,
  onImported,
}: {
  profileId: string;
  onImported: (dataset: DatasetRecord) => void;
}) {
  const id = useId();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [mapping, setMapping] = useState<OhlcvMapping | null>(null);
  const [instrument, setInstrument] = useState('EURUSD');
  const [name, setName] = useState('');
  const [checked, setChecked] = useState<CheckedBars | null>(null);
  const result = checked?.result ?? null;
  // The import worker keeps the file's rows until the form closes.
  useEffect(() => () => releaseImportFile(), []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'reading' | 'checking' | 'saving' | null>(null);

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy('reading');
    setError(null);
    setChecked(null);
    try {
      const preview = await readImportFile(file);
      setLoaded({ preview, fileName: file.name });
      setMapping({
        columns: preview.columns,
        timeFormat: 'auto',
        timeZone: 'UTC',
        priceScale: 1,
        decimalSeparator: preview.dialect.decimalSeparator,
      });
      const guess = Object.keys(INSTRUMENTS).find((symbol) => file.name.toUpperCase().includes(symbol));
      if (guess) setInstrument(guess);
      setName(file.name.replace(/\.(csv|txt)$/i, ''));
    } catch (cause) {
      setLoaded(null);
      setError(cause instanceof Error ? cause.message : 'The file could not be read.');
    } finally {
      setBusy(null);
    }
  };

  const check = async () => {
    if (!loaded || !mapping) return;
    setBusy('checking');
    setError(null);
    try {
      setChecked(await checkImportedBars(mapping));
    } catch {
      setError('The bars could not be checked.');
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    if (!loaded || !mapping || !checked?.result.baseTimeframe || checked.result.bars.length < 10) return;
    setBusy('saving');
    try {
      const dataset = await saveDataset(
        profileId,
        { name, instrument, timeZone: mapping.timeZone, baseTimeframe: checked.result.baseTimeframe },
        checked,
      );
      onImported(dataset);
    } catch {
      setError('The data could not be saved on this device (storage may be full).');
      setBusy(null);
    }
  };

  const setColumn = (field: OhlcvImportField, value: string) => {
    if (!mapping) return;
    const columns = { ...mapping.columns };
    if (value === NONE) delete columns[field];
    else columns[field] = value;
    setMapping({ ...mapping, columns });
    setChecked(null);
  };
  const patch = (value: Partial<OhlcvMapping>) => {
    if (!mapping) return;
    setMapping({ ...mapping, ...value });
    setChecked(null);
  };

  const preview = loaded?.preview.rows.slice(0, 3) ?? [];
  const spec = INSTRUMENTS[instrument];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-file`}>CSV file of bars</Label>
        <Input id={`${id}-file`} type="file" accept=".csv,.txt,text/csv" onChange={(event) => void choose(event)} />
        <p className="text-xs text-muted-foreground">
          Exports from MetaTrader, TradingView, cTrader or HistData work: a time (or a date and a time) and open, high,
          low and close per row, in one timeframe from 1 minute to daily. Up to 40 MB.
        </p>
      </div>
      {busy === 'reading' && <p className="text-sm text-muted-foreground">Reading the file…</p>}

      {loaded && mapping && (
        <>
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-xs">
              <caption className="sr-only">The first rows of {loaded.fileName}</caption>
              <thead>
                <tr>
                  {loaded.preview.header.map((column) => (
                    <th key={column} scope="col" className="px-2 py-1 text-left font-medium">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.map((row, index) => (
                  <tr key={`row-${index + 1}`} className="border-t">
                    {loaded.preview.header.map((column, cell) => (
                      <td key={column} className="whitespace-nowrap px-2 py-1 font-mono">
                        {row[cell] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">
            {loaded.preview.rowCount.toLocaleString('en-US')} rows ·{' '}
            {loaded.preview.dialect.delimiter === '\t' ? 'tab' : `“${loaded.preview.dialect.delimiter}”`}-separated ·{' '}
            {loaded.preview.dialect.hasHeader ? 'with a header' : 'no header'}
          </p>

          <fieldset className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <legend className="mb-2 text-sm font-medium">Columns</legend>
            {FIELDS.map(({ field, label, required }) => (
              <div key={field} className="flex flex-col gap-1">
                <Label htmlFor={`${id}-${field}`} className="text-xs">
                  {label}
                  {required && ' *'}
                </Label>
                <Select value={mapping.columns[field] ?? NONE} onValueChange={(value) => setColumn(field, value)}>
                  <SelectTrigger id={`${id}-${field}`} className="h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>None</SelectItem>
                    {loaded.preview.header.map((column) => (
                      <SelectItem key={column} value={column}>
                        {column}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${id}-format`} className="text-xs">
                Time format
              </Label>
              <Select
                value={mapping.timeFormat}
                onValueChange={(value) => patch({ timeFormat: value as OhlcvTimeFormat })}
              >
                <SelectTrigger id={`${id}-format`} className="h-8">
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
              <Label htmlFor={`${id}-zone`} className="text-xs">
                The file’s time zone
              </Label>
              <Select value={mapping.timeZone} onValueChange={(value) => patch({ timeZone: value })}>
                <SelectTrigger id={`${id}-zone`} className="h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {IMPORT_TIME_ZONES.map((zone) => (
                    <SelectItem key={zone.id} value={zone.id}>
                      {zone.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${id}-instrument`} className="text-xs">
                Instrument
              </Label>
              <Select value={instrument} onValueChange={(value) => setInstrument(value)}>
                <SelectTrigger id={`${id}-instrument`} className="h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.values(INSTRUMENTS).map((item) => (
                    <SelectItem key={item.symbol} value={item.symbol}>
                      {item.symbol}: {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${id}-scale`} className="text-xs">
                Multiply prices by
              </Label>
              <Select
                value={String(mapping.priceScale)}
                onValueChange={(value) => patch({ priceScale: Number(value) })}
              >
                <SelectTrigger id={`${id}-scale`} className="h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SCALES.map((scale) => (
                    <SelectItem key={scale} value={String(scale)}>
                      {scale === 1 ? '1 (as written)' : String(scale)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1 sm:col-span-2">
              <Label htmlFor={`${id}-name`} className="text-xs">
                Name
              </Label>
              <Input
                id={`${id}-name`}
                value={name}
                maxLength={80}
                onChange={(event) => setName(event.target.value)}
                className="h-8"
              />
            </div>
          </div>
          {spec && (
            <p className="text-xs text-muted-foreground">
              {spec.symbol} prices have {spec.pricePrecision} decimals; one tick ({spec.tickSize}) is worth $
              {spec.tickValue} a {spec.assetClass === 'index-future' ? 'contract' : 'lot'}.
            </p>
          )}

          <Button
            type="button"
            variant="outline"
            onClick={() => void check()}
            disabled={busy !== null}
            className="self-start"
          >
            {busy === 'checking' ? 'Checking…' : 'Check the bars'}
          </Button>
        </>
      )}

      {result && (
        <div aria-live="polite" className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={result.baseTimeframe ? 'default' : 'destructive'}>
              {result.baseTimeframe ? `${TIMEFRAME_NAMES[result.baseTimeframe]} bars` : 'Unknown timeframe'}
            </Badge>
            <span className="tabular-nums">{result.bars.length.toLocaleString('en-US')} bars</span>
            {result.bars.length > 0 && (
              <span className="text-xs text-muted-foreground">
                {new Date(result.bars.t[0]!).toISOString().slice(0, 16).replace('T', ' ')} to{' '}
                {new Date(result.bars.t[result.bars.length - 1]!).toISOString().slice(0, 16).replace('T', ' ')} UTC
              </span>
            )}
          </div>
          <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
            {result.errorCount > 0 && <li>{result.errorCount.toLocaleString('en-US')} rows could not be read.</li>}
            {result.repaired > 0 && (
              <li>{result.repaired} bars had a high or low inside their open or close and were widened.</li>
            )}
            {result.duplicates > 0 && <li>{result.duplicates} repeated times were dropped.</li>}
            {result.gapCount > 0 && <li>{result.gapCount} gaps other than weekends.</li>}
          </ul>
          {result.errors.slice(0, 3).map((item) => (
            <p key={`${item.row}-${item.message}`} className="text-xs text-destructive">
              {item.row > 0 ? `Row ${item.row}: ` : ''}
              {item.message}
            </p>
          ))}
          {!result.baseTimeframe && result.bars.length > 1 && (
            <p className="text-xs text-destructive">
              The bars are not 1, 5 or 15 minutes, 1 or 4 hours, or a day apart.
            </p>
          )}
          <Button
            type="button"
            onClick={() => void save()}
            disabled={busy !== null || !result.baseTimeframe || result.bars.length < 10}
            className="self-start"
          >
            <FileUp aria-hidden />
            {busy === 'saving' ? 'Saving…' : 'Import'}
          </Button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
