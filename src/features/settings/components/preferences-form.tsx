'use client';

/**
 * Preferences of the active profile: appearance, time, learning goal, trading and risk defaults, charts and privacy.
 * Every change is saved at once to the profile (and shared with other tabs); there is nothing to submit.
 */

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { EmptyState } from '@/components/common/empty-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/controls';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { THEME_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import { THEME_PREFERENCES, type Preferences, type ThemePreference } from '@/db/records';
import { INSTRUMENTS } from '@/engines/scenario/instruments';
import { supportedTimeZones } from '@/lib/time';
import { useProfileStore } from '@/stores/profile-store';
import { useUiStore } from '@/stores/ui-store';

const GOALS = [10, 15, 20, 30, 45, 60];
const RISKS = [0.25, 0.5, 0.75, 1, 1.5, 2];
const CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'AUD', 'CAD'];
const BACKUP_DAYS = [0, 7, 14, 30];
const MOTION = { system: 'Follow the system', reduce: 'Reduce motion', full: 'Full motion' } as const;

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="flex flex-col">
        <Label htmlFor={id}>{label}</Label>
        {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
      </div>
      <div className="sm:w-64">{children}</div>
    </div>
  );
}

export function PreferencesForm() {
  const profile = useProfileStore((state) => state.profile);
  const status = useProfileStore((state) => state.status);
  const updatePreferences = useProfileStore((state) => state.updatePreferences);
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);
  const zones = useMemo(() => supportedTimeZones(), []);
  const [balance, setBalance] = useState<string | null>(null);

  if (status !== 'ready' || !profile)
    return status === 'booting' || status === 'idle' ? (
      <p className="text-sm text-muted-foreground">Loading your preferences…</p>
    ) : (
      <EmptyState
        icon="settings"
        title="No profile yet"
        description="Preferences belong to a profile. Create one to choose your time zone, goal and risk defaults."
        action={{ label: 'Create a profile', href: href('onboarding') }}
      />
    );

  const preferences = profile.preferences;
  const save = (patch: Partial<Preferences>) => {
    updatePreferences(patch).catch(() => toast.error('The change could not be saved. Try again.'));
  };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Appearance</CardTitle>
          <CardDescription>How the academy looks and moves on this device.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field id="pref-theme" label="Theme">
            <Select value={theme} onValueChange={(value) => setTheme(value as ThemePreference)}>
              <SelectTrigger id="pref-theme">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {THEME_PREFERENCES.map((option) => (
                  <SelectItem key={option} value={option}>
                    {THEME_LABELS[option]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="pref-motion" label="Motion" hint="Chart replays and transitions.">
            <Select
              value={preferences.reducedMotion}
              onValueChange={(value) => save({ reducedMotion: value as Preferences['reducedMotion'] })}
            >
              <SelectTrigger id="pref-motion">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(MOTION).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="pref-sound" label="Sound effects" hint="Short sounds for answers and fills.">
            <Switch
              id="pref-sound"
              checked={preferences.soundEffects}
              onCheckedChange={(value) => save({ soundEffects: value })}
            />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Time and goals</CardTitle>
          <CardDescription>
            Charts always show New York session times; this zone is used for your calendar, streaks and labels.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field id="pref-zone" label="Your time zone">
            <Select value={preferences.displayTimeZone} onValueChange={(value) => save({ displayTimeZone: value })}>
              <SelectTrigger id="pref-zone">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {zones.map((zone) => (
                  <SelectItem key={zone} value={zone}>
                    {zone.replaceAll('_', ' ')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="pref-goal" label="Daily goal" hint="Active minutes a day; it drives the streak.">
            <Select
              value={String(preferences.dailyGoalMinutes)}
              onValueChange={(value) => save({ dailyGoalMinutes: Number(value) })}
            >
              <SelectTrigger id="pref-goal">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GOALS.map((minutes) => (
                  <SelectItem key={minutes} value={String(minutes)}>
                    {minutes} minutes
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Trading and risk defaults</CardTitle>
          <CardDescription>
            Used by the simulator, the journal and the risk examples when you start something new.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field id="pref-instrument" label="Default instrument">
            <Select value={preferences.defaultInstrument} onValueChange={(value) => save({ defaultInstrument: value })}>
              <SelectTrigger id="pref-instrument">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.values(INSTRUMENTS).map((instrument) => (
                  <SelectItem key={instrument.symbol} value={instrument.symbol}>
                    {instrument.symbol} · {instrument.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="pref-risk" label="Risk per trade" hint="Percent of the account between entry and stop.">
            <Select
              value={String(preferences.risk.riskPercent)}
              onValueChange={(value) => save({ risk: { ...preferences.risk, riskPercent: Number(value) } })}
            >
              <SelectTrigger id="pref-risk">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RISKS.map((risk) => (
                  <SelectItem key={risk} value={String(risk)}>
                    {risk}%
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="pref-currency" label="Account currency">
            <Select
              value={preferences.risk.accountCurrency}
              onValueChange={(value) => save({ risk: { ...preferences.risk, accountCurrency: value } })}
            >
              <SelectTrigger id="pref-currency">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CURRENCIES.map((currency) => (
                  <SelectItem key={currency} value={currency}>
                    {currency}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="pref-balance" label="Starting balance" hint="For new simulator sessions.">
            <div className="flex gap-2">
              <Input
                id="pref-balance"
                inputMode="decimal"
                value={balance ?? String(preferences.risk.startingBalance)}
                onChange={(event) => setBalance(event.target.value)}
              />
              <Button
                type="button"
                variant="outline"
                disabled={balance === null}
                onClick={() => {
                  const value = Number(balance);
                  if (!Number.isFinite(value) || value < 100 || value > 100_000_000) {
                    toast.error('Enter a balance between 100 and 100,000,000.');
                    return;
                  }
                  save({ risk: { ...preferences.risk, startingBalance: Math.round(value) } });
                  setBalance(null);
                }}
              >
                Save
              </Button>
            </div>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Charts</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field id="pref-volume" label="Show volume">
            <Switch
              id="pref-volume"
              checked={preferences.chart.showVolume}
              onCheckedChange={(value) => save({ chart: { ...preferences.chart, showVolume: value } })}
            />
          </Field>
          <Field id="pref-magnet" label="Magnet drawing tools" hint="Snap drawings to candle highs, lows and closes.">
            <Switch
              id="pref-magnet"
              checked={preferences.chart.magnet}
              onCheckedChange={(value) => save({ chart: { ...preferences.chart, magnet: value } })}
            />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Data and privacy</CardTitle>
          <CardDescription>
            Everything stays on this device. Nothing is sent anywhere unless you export it.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field id="pref-backup" label="Backup reminder">
            <Select
              value={String(preferences.backupReminderDays)}
              onValueChange={(value) => save({ backupReminderDays: Number(value) })}
            >
              <SelectTrigger id="pref-backup">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BACKUP_DAYS.map((days) => (
                  <SelectItem key={days} value={String(days)}>
                    {days === 0 ? 'Never remind me' : `Every ${days} days`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="pref-telemetry" label="Share anonymous usage" hint="Off by default; the academy has no server.">
            <Switch
              id="pref-telemetry"
              checked={preferences.telemetryOptIn}
              onCheckedChange={(value) => save({ telemetryOptIn: value })}
            />
          </Field>
          <div>
            <Button asChild variant="outline">
              <Link href={href('settingsData')}>Backups, import, export and storage</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
