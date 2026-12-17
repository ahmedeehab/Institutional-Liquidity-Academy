'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { THEME_LABELS } from '@/config/labels';
import { THEME_PREFERENCES, type ThemePreference } from '@/db/records';
import { cn } from '@/lib/cn';
import { useUiStore } from '@/stores/ui-store';
import { Button } from '../ui/button';
import { ToggleGroup, ToggleGroupItem } from '../ui/controls';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';

const ICONS = { light: Sun, dark: Moon, system: Monitor } as const;

function isTheme(value: string): value is ThemePreference {
  return (THEME_PREFERENCES as readonly string[]).includes(value);
}

/** Top-bar theme menu. The trigger icon follows the applied theme through CSS, so it never flashes. */
export function ThemeMenu({ className }: { className?: string }) {
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className={className} aria-label="Change theme">
          <Sun className="dark:hidden" aria-hidden />
          <Moon className="hidden dark:block" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuLabel>Appearance</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme} onValueChange={(value) => isTheme(value) && setTheme(value)}>
          {THEME_PREFERENCES.map((option) => {
            const Icon = ICONS[option];
            return (
              <DropdownMenuRadioItem key={option} value={option}>
                <Icon aria-hidden />
                {THEME_LABELS[option]}
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Inline three-way switch for sheets and settings. */
export function ThemeSwitch({ className }: { className?: string }) {
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      value={theme}
      onValueChange={(value) => isTheme(value) && setTheme(value)}
      aria-label="Appearance"
      className={cn('w-full', className)}
    >
      {THEME_PREFERENCES.map((option) => {
        const Icon = ICONS[option];
        return (
          <ToggleGroupItem key={option} value={option} className="h-11 flex-1" aria-label={THEME_LABELS[option]}>
            <Icon aria-hidden />
            {THEME_LABELS[option]}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
