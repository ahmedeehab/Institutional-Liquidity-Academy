'use client';

import { Download, Keyboard, Monitor, Moon, PanelLeft, Plus, Search, Sun, UserRound } from 'lucide-react';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type ReactNode } from 'react';
import { FAMILY_LABELS, TRACK_LEVEL_LABELS } from '@/config/labels';
import { DESTINATION_IDS, ROUTE_META, type DestinationId } from '@/config/route-meta';
import { href, isStaticRoute, staticHref, type StaticRouteId } from '@/config/route-utils';
import type { RouteId } from '@/config/routes';
import { navConcepts, navTracks } from '@/content-runtime/nav-catalog';
import { displayKeys } from '@/lib/hotkeys';
import { isApplePlatform } from '@/lib/platform';
import { useProfileStore } from '@/stores/profile-store';
import { useSettingsStore } from '@/stores/settings-store';
import { useUiStore } from '@/stores/ui-store';
import { downloadDiagnostics } from '../common/error-panel';
import { Icon } from '../common/icon';
import { NewProfileDialog } from '../profile/new-profile-dialog';
import {
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '../ui/command';
import { Kbd } from '../ui/misc';
import { rankSections, type PaletteEntryBase, type PaletteSection } from './palette-model';
import { useSwitchProfile } from './profile-menu';

const GROUP_LABELS: Record<DestinationId | 'account', string> = {
  home: 'Home',
  learn: 'Learn',
  practice: 'Practice',
  'trade-lab': 'Trade Lab',
  journal: 'Journal',
  account: 'Account',
};

const PALETTE_ROUTES = (Object.keys(ROUTE_META) as RouteId[]).filter(
  (id): id is StaticRouteId => ROUTE_META[id].inPalette && isStaticRoute(id),
);

interface PaletteEntry extends PaletteEntryBase {
  icon: ReactNode;
  trailing?: ReactNode;
  perform: () => void;
}

/**
 * ⌘K palette (Blueprint §5): jump to any page, track or concept, and run app commands. Matching is
 * by word prefix over titles and keywords (see palette-model). Full-text search over content and
 * personal records lives on the search page; the last item always opens it for the query.
 */
export function CommandPalette() {
  const open = useUiStore((state) => state.paletteOpen);
  const setOpen = useUiStore((state) => state.setPaletteOpen);
  const setTheme = useUiStore((state) => state.setTheme);
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  const openShortcuts = useUiStore((state) => state.setShortcutsSheetOpen);
  const profile = useProfileStore((state) => state.profile);
  const profiles = useProfileStore((state) => state.profiles);
  const installAvailable = useSettingsStore((state) => state.installPromptAvailable);
  const promptInstall = useSettingsStore((state) => state.promptInstall);
  const switchTo = useSwitchProfile();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const apple = open && isApplePlatform();

  const sections = useMemo((): PaletteSection<PaletteEntry>[] => {
    const close = () => {
      setOpen(false);
      setQuery('');
    };
    const go = (target: Route) => () => {
      close();
      router.push(target);
    };
    const command = (
      key: string,
      title: string,
      keywords: string[],
      icon: ReactNode,
      action: () => void,
      trailing?: ReactNode,
    ): PaletteEntry => ({
      key: `command:${key}`,
      title,
      keywords,
      icon,
      trailing,
      perform: () => {
        close();
        action();
      },
    });

    const pageSections = [...DESTINATION_IDS, 'account' as const].map((group) => ({
      id: `pages:${group}`,
      heading: GROUP_LABELS[group],
      entries: PALETTE_ROUTES.filter((id) => (ROUTE_META[id].destination ?? 'account') === group).map(
        (id): PaletteEntry => ({
          key: `page:${id}`,
          title: ROUTE_META[id].title,
          keywords: [GROUP_LABELS[group], ROUTE_META[id].description],
          icon: <Icon name={ROUTE_META[id].icon} />,
          perform: go(staticHref(id)),
        }),
      ),
    }));

    const tracks = navTracks().map((track): PaletteEntry => ({
      key: `track:${track.id}`,
      title: track.title,
      keywords: ['track', TRACK_LEVEL_LABELS[track.level], track.summary],
      icon: <Icon name="track" />,
      trailing: <span className="text-xs text-muted-foreground">{TRACK_LEVEL_LABELS[track.level]}</span>,
      perform: go(href('track', { track: track.id })),
    }));

    const concepts = navConcepts().map((concept): PaletteEntry => ({
      key: `concept:${concept.id}`,
      title: concept.title,
      keywords: ['concept', FAMILY_LABELS[concept.family], ...concept.aliases],
      icon: <Icon name="concept" />,
      trailing: <span className="text-xs text-muted-foreground">{FAMILY_LABELS[concept.family]}</span>,
      perform: go(href('concept', { concept: concept.id })),
    }));

    const commands: PaletteEntry[] = [
      command('theme-dark', 'Use dark theme', ['appearance', 'mode'], <Moon aria-hidden />, () => setTheme('dark')),
      command('theme-light', 'Use light theme', ['appearance', 'mode'], <Sun aria-hidden />, () => setTheme('light')),
      command('theme-system', 'Match system theme', ['appearance', 'mode', 'auto'], <Monitor aria-hidden />, () =>
        setTheme('system'),
      ),
      command(
        'sidebar',
        'Collapse or expand the sidebar',
        ['toggle', 'navigation'],
        <PanelLeft aria-hidden />,
        toggleSidebar,
        <Shortcut keys={displayKeys('mod+b', apple)} />,
      ),
      command(
        'shortcuts',
        'Keyboard shortcuts',
        ['help', 'keys'],
        <Keyboard aria-hidden />,
        () => openShortcuts(true),
        <Shortcut keys={['?']} />,
      ),
      ...profiles
        .filter((item) => item.id !== profile?.id)
        .map((item) =>
          command(`profile:${item.id}`, `Switch to ${item.name}`, ['profile'], <UserRound aria-hidden />, () =>
            switchTo(item.id, item.name),
          ),
        ),
      command('new-profile', 'New profile', ['create', 'add'], <Plus aria-hidden />, () => setCreating(true)),
      ...(installAvailable
        ? [
            command('install', 'Install app', ['pwa', 'home', 'screen'], <Download aria-hidden />, () => {
              void promptInstall();
            }),
          ]
        : []),
      command('diagnostics', 'Download diagnostics', ['log', 'support', 'debug'], <Download aria-hidden />, () =>
        downloadDiagnostics(),
      ),
    ];

    return [
      ...pageSections,
      { id: 'tracks', heading: 'Tracks', entries: tracks, limit: 5 },
      { id: 'concepts', heading: 'Concepts', entries: concepts, limit: 8, hideWhenIdle: true },
      { id: 'commands', heading: 'Commands', entries: commands },
    ];
  }, [
    apple,
    installAvailable,
    openShortcuts,
    profile?.id,
    profiles,
    promptInstall,
    router,
    setOpen,
    setTheme,
    switchTo,
    toggleSidebar,
  ]);

  const ranked = useMemo(() => rankSections(query, sections), [query, sections]);
  const search = query.trim();

  const searchEverything = () => {
    setOpen(false);
    setQuery('');
    router.push(href('search', undefined, { q: search }));
  };

  return (
    <>
      <CommandDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setQuery('');
        }}
        title="Search and commands"
        description="Jump to a page, track or concept, or run a command"
        shouldFilter={false}
      >
        <CommandInput
          placeholder="Search pages, tracks, concepts and commands…"
          value={query}
          onValueChange={setQuery}
        />
        <CommandList>
          {search !== '' && ranked.length === 0 && (
            <p className="px-4 pt-4 pb-1 text-sm text-muted-foreground">
              No pages, tracks, concepts or commands match.
            </p>
          )}
          {ranked.map((section) => (
            <CommandGroup key={section.id} heading={section.heading}>
              {section.entries.map((entry) => (
                <CommandItem key={entry.key} value={entry.key} onSelect={entry.perform}>
                  {entry.icon}
                  <span className="flex-1 truncate">{entry.title}</span>
                  {entry.trailing}
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
          {search !== '' && (
            <>
              {ranked.length > 0 && <CommandSeparator />}
              <CommandGroup heading="Everything">
                <CommandItem value="search:everything" onSelect={searchEverything}>
                  <Search aria-hidden />
                  <span className="flex-1 truncate">Search everything for “{search}”</span>
                </CommandItem>
              </CommandGroup>
            </>
          )}
        </CommandList>
      </CommandDialog>
      <NewProfileDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}

function Shortcut({ keys }: { keys: readonly string[] }) {
  return (
    <CommandShortcut>
      {keys.map((key) => (
        <Kbd key={key}>{key}</Kbd>
      ))}
    </CommandShortcut>
  );
}
