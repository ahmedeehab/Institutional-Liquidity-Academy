# Data model index

Generated from `src/`: 659 files, 839 interfaces, 402 type aliases, 744 exported constants (vocabularies and schemas), 20 classes, 1213 exported functions.

| File | Interfaces | Types | Constants and schemas |
| --- | --- | --- | --- |
| `src/app/(focus)/journal/print/page.tsx` | — | — | metadata |
| `src/app/(focus)/lab/play/page.tsx` | — | — | metadata |
| `src/app/(focus)/lab/run/page.tsx` | — | — | metadata |
| `src/app/(focus)/learn/[track]/[module]/[lesson]/page.tsx` | — | — | dynamicParams, generateStaticParams |
| `src/app/(focus)/learn/[track]/[module]/assessment/page.tsx` | — | — | dynamicParams, generateStaticParams |
| `src/app/(focus)/onboarding/page.tsx` | — | — | metadata |
| `src/app/(focus)/playbooks/print/page.tsx` | — | — | metadata |
| `src/app/(focus)/practice/drills/play/page.tsx` | — | — | metadata |
| `src/app/(focus)/practice/flashcards/review/page.tsx` | — | — | metadata |
| `src/app/(focus)/practice/quizzes/play/page.tsx` | — | — | metadata |
| `src/app/(focus)/practice/quizzes/result/page.tsx` | — | — | metadata |
| `src/app/(shell)/a-plus-models/checklist/page.tsx` | — | — | metadata |
| `src/app/(shell)/a-plus-models/page.tsx` | — | — | metadata |
| `src/app/(shell)/about/page.tsx` | — | — | metadata |
| `src/app/(shell)/artifacts/builder/page.tsx` | — | — | metadata |
| `src/app/(shell)/artifacts/exports/page.tsx` | — | — | metadata |
| `src/app/(shell)/artifacts/history/page.tsx` | — | — | metadata |
| `src/app/(shell)/artifacts/library/page.tsx` | — | — | metadata |
| `src/app/(shell)/artifacts/page.tsx` | — | — | metadata |
| `src/app/(shell)/artifacts/templates/page.tsx` | — | — | metadata |
| `src/app/(shell)/artifacts/view/page.tsx` | — | — | metadata |
| `src/app/(shell)/compare/[pair]/page.tsx` | — | — | dynamicParams, generateStaticParams |
| `src/app/(shell)/compare/page.tsx` | — | — | metadata |
| `src/app/(shell)/concepts/[concept]/[tab]/page.tsx` | — | — | dynamicParams, generateStaticParams |
| `src/app/(shell)/concepts/[concept]/page.tsx` | — | — | dynamicParams, generateStaticParams |
| `src/app/(shell)/concepts/page.tsx` | — | — | metadata |
| `src/app/(shell)/conditions/[condition]/page.tsx` | — | — | dynamicParams, generateStaticParams |
| `src/app/(shell)/conditions/page.tsx` | — | — | metadata |
| `src/app/(shell)/disclaimer/page.tsx` | — | — | metadata |
| `src/app/(shell)/entry-models/page.tsx` | — | — | metadata |
| `src/app/(shell)/glossary/[[...term]]/page.tsx` | — | — | dynamicParams, generateStaticParams |
| `src/app/(shell)/inducement/page.tsx` | — | — | metadata |
| `src/app/(shell)/journal/analytics/page.tsx` | — | — | metadata |
| `src/app/(shell)/journal/entry/page.tsx` | — | — | metadata |
| `src/app/(shell)/journal/import/page.tsx` | — | — | metadata |
| `src/app/(shell)/journal/page.tsx` | — | — | metadata |
| `src/app/(shell)/journal/review/page.tsx` | — | — | metadata |
| `src/app/(shell)/lab/[lab]/page.tsx` | — | — | dynamicParams, generateStaticParams |
| `src/app/(shell)/lab/page.tsx` | — | — | metadata |
| `src/app/(shell)/learn/[track]/[module]/page.tsx` | — | — | dynamicParams, generateStaticParams |
| `src/app/(shell)/learn/[track]/page.tsx` | — | — | dynamicParams, generateStaticParams |
| `src/app/(shell)/learn/page.tsx` | — | — | metadata |
| `src/app/(shell)/page.tsx` | — | — | metadata |
| `src/app/(shell)/playbooks/edit/page.tsx` | — | — | metadata |
| `src/app/(shell)/playbooks/page.tsx` | — | — | metadata |
| `src/app/(shell)/playbooks/view/page.tsx` | — | — | metadata |
| `src/app/(shell)/practice/drills/page.tsx` | — | — | metadata |
| `src/app/(shell)/practice/flashcards/page.tsx` | — | — | metadata |
| `src/app/(shell)/practice/page.tsx` | — | — | metadata |
| `src/app/(shell)/practice/quizzes/page.tsx` | — | — | metadata |
| `src/app/(shell)/price-action/page.tsx` | — | — | metadata |
| `src/app/(shell)/profile/page.tsx` | — | — | metadata |
| `src/app/(shell)/progress/page.tsx` | — | — | metadata |
| `src/app/(shell)/search/page.tsx` | — | — | metadata |
| `src/app/(shell)/sessions/page.tsx` | — | — | metadata |
| `src/app/(shell)/settings/data/page.tsx` | — | — | metadata |
| `src/app/(shell)/settings/page.tsx` | — | — | metadata |
| `src/app/(shell)/simulator/page.tsx` | — | — | metadata |
| `src/app/(workspace)/chart/page.tsx` | — | — | metadata |
| `src/app/(workspace)/replay/page.tsx` | — | — | metadata |
| `src/app/(workspace)/simulator/debrief/page.tsx` | — | — | metadata |
| `src/app/(workspace)/simulator/session/page.tsx` | — | — | metadata |
| `src/app/layout.tsx` | — | — | metadata, viewport |
| `src/app/manifest.ts` | — | — | dynamic |
| `src/app/not-found.tsx` | — | — | metadata |
| `src/app/offline/page.tsx` | — | — | metadata |
| `src/app/robots.ts` | — | — | dynamic |
| `src/app/sitemap.ts` | — | — | dynamic |
| `src/chart-engine/a11y/types.ts` | ChartDescription, Describer | — | — |
| `src/chart-engine/core/colors.ts` | ChartColors | — | toRgba, withAlpha, readChartColors |
| `src/chart-engine/core/types.ts` | ChartContext, ChartTheme, PriceFormatSpec, TimeAdapter, PaneConfig, ChartControllerOptions, ChartClickEvent, ChartCrosshairEvent, ChartEventMap, ChartController | WorkspaceMode, PaneRole, Unsubscribe | WORKSPACE_MODES |
| `src/chart-engine/drawing/types.ts` | DrawingSession, DrawingChange, DrawingController | InteractionMode, SnapMode | INTERACTION_MODES |
| `src/chart-engine/feeds/types.ts` | FeedDescriptor, BarWindowRequest, DataFeed | FeedEvent | — |
| `src/chart-engine/layers/types.ts` | LayerConfig, LayerState, LayerRegistry | LevelOfDetail | — |
| `src/chart-engine/primitives/annotation-layer.ts` | AnnotationLayerState | — | AnnotationLayer, coordinateAt |
| `src/chart-engine/primitives/types.ts` | PrimitiveStyle, ZonePrimitiveOptions, LevelPrimitiveOptions, SessionBandOptions, StructureLabelOptions, FibRangeOptions, DeliveryPathOptions, HeatmapRow, LiquidityHeatmapOptions, MarkerSpec, PrimitiveHit, OverlayPrimitive, PrimitiveFactory | PrimitiveKind | PRIMITIVE_KINDS |
| `src/chart-engine/replay/types.ts` | ReplayCursor, ReplayBookmark, ReplayEventTick, ReplayFrame, ReplayController | ReplayStatus, ReplaySpeed | REPLAY_STATUSES, REPLAY_SPEEDS |
| `src/chart-engine/sync/types.ts` | SyncOptions, SyncGroup, SyncController | — | — |
| `src/components/charts/equity-chart.tsx` | EquityChartProps | EquityUnit | EquityChart |
| `src/components/charts/lazy-scenario-chart.tsx` | — | — | ScenarioChart |
| `src/components/charts/scenario-chart.tsx` | ChartMark, ChartMarker, ChartPick, ScenarioChartProps | — | NY_STANDARD_OFFSET_MS, ScenarioChart |
| `src/components/charts/scenario-request.ts` | — | — | requestScenario, requestScenarioOnce |
| `src/components/charts/trade-snapshot.ts` | SnapshotLevel, SnapshotMarker, SnapshotInput, Snapshot | — | SNAPSHOT_WIDTH, SNAPSHOT_HEIGHT |
| `src/components/charts/use-scenario.ts` | — | ScenarioState | useScenario |
| `src/components/common/confirm-dialog.tsx` | — | — | ConfirmDialog |
| `src/components/common/deferred.tsx` | — | — | Deferred |
| `src/components/common/empty-state.tsx` | — | — | EmptyState |
| `src/components/common/error-panel.tsx` | — | — | downloadDiagnostics, ErrorPanel |
| `src/components/common/icon.tsx` | IconProps | — | ICONS, Icon |
| `src/components/common/loading-state.tsx` | — | — | PageSkeleton |
| `src/components/common/logo.tsx` | — | — | LogoMark, Logo |
| `src/components/common/motion.tsx` | — | — | MOTION_VARIANTS, MotionProvider, MotionIn |
| `src/components/common/offline-indicator.tsx` | — | — | OfflineIndicator |
| `src/components/common/page-header.tsx` | PageHeaderProps | — | PageHeader |
| `src/components/common/related-links.tsx` | RelatedLink | — | RelatedLinks |
| `src/components/common/search-field.tsx` | — | — | SearchField |
| `src/components/common/stat-tile.tsx` | — | — | StatTile |
| `src/components/common/types.ts` | EmptyStateProps, ErrorPanelProps, StatTileProps, ConfirmDialogProps | MotionPreset | MOTION_PRESETS |
| `src/components/content/content-blocks.tsx` | — | — | ContentBlocks, InlineContent |
| `src/components/domain/add-to-playbook.tsx` | — | — | AddToPlaybook |
| `src/components/domain/chips.tsx` | — | — | GateChip, FactorPoints, GradeBadge, ClassificationBadge, TimeframeChip, ConditionChip, ArchetypeChip, SessionChip |
| `src/components/domain/concept-visit.tsx` | — | — | ConceptVisit |
| `src/components/domain/market-condition-select.tsx` | — | — | MarketConditionSelect |
| `src/components/domain/numbers.tsx` | — | — | PriceText, RMultiple, PnLText, DirectionIcon |
| `src/components/domain/rule-check.tsx` | — | — | RuleCheck |
| `src/components/domain/types.ts` | ClassificationBadgeProps, TimeframeChipProps, ConditionChipProps, ArchetypeChipProps, SessionChipProps, PriceTextProps, RMultipleProps, PnLTextProps | — | — |
| `src/components/layout/account-sheet.tsx` | — | — | ACCOUNT_SHEET, AccountSheet |
| `src/components/layout/app-shell.tsx` | — | — | AppShell |
| `src/components/layout/bottom-nav.tsx` | — | — | BottomNav |
| `src/components/layout/breadcrumbs-model.ts` | — | — | routeLabel, routeChain, buildBreadcrumbs |
| `src/components/layout/breadcrumbs.tsx` | — | — | Breadcrumbs |
| `src/components/layout/command-palette.tsx` | — | — | CommandPalette |
| `src/components/layout/concept-tabs.tsx` | — | — | ConceptTabs |
| `src/components/layout/focus-shell.tsx` | — | — | FocusShell |
| `src/components/layout/global-hotkeys.tsx` | — | — | GlobalHotkeys |
| `src/components/layout/nav-link.tsx` | — | — | BADGE_LABELS, NavBadge, NavLink |
| `src/components/layout/nav-rail.tsx` | — | — | NavRail |
| `src/components/layout/palette-model.ts` | PaletteEntryBase, PaletteSection, RankedSection | — | rankSections |
| `src/components/layout/profile-menu.tsx` | — | — | useSwitchProfile, ProfileMenu |
| `src/components/layout/search-trigger.tsx` | — | — | SearchTrigger |
| `src/components/layout/shortcuts-sheet.tsx` | — | — | ShortcutsSheet |
| `src/components/layout/sidebar.tsx` | — | — | Sidebar |
| `src/components/layout/skip-link.tsx` | — | — | SkipLink |
| `src/components/layout/theme-toggle.tsx` | — | — | ThemeMenu, ThemeSwitch |
| `src/components/layout/top-bar.tsx` | — | — | TopBar |
| `src/components/layout/trade-lab-tabs.ts` | — | — | tradeLabTabs |
| `src/components/layout/types.ts` | BreadcrumbItem, AppShellProps, TopBarProps, BottomNavProps, FocusShellProps | — | — |
| `src/components/layout/use-current-route.ts` | CurrentRoute | — | useCurrentRoute |
| `src/components/layout/use-nav-badges.ts` | — | NavBadges | useNavBadges |
| `src/components/layout/workspace-shell.tsx` | WorkspaceTab | — | WorkspaceShell |
| `src/components/practice/question-card.tsx` | QuestionOutcome, QuestionCardProps | — | QuestionCard |
| `src/components/practice/quiz-runner.tsx` | QuizRunnerProps | — | QuizRunner |
| `src/components/practice/quiz-session.tsx` | QuizSessionProps | — | QuizSession |
| `src/components/profile/create-profile-form.tsx` | — | — | CreateProfileForm |
| `src/components/profile/new-profile-dialog.tsx` | — | — | NewProfileDialog |
| `src/components/profile/onboarding-card.tsx` | — | — | OnboardingCard |
| `src/components/providers/app-bootstrap.tsx` | — | — | AppBootstrap |
| `src/components/providers/app-providers.tsx` | — | — | AppProviders |
| `src/components/providers/progress-runtime.tsx` | — | — | ProgressRuntime |
| `src/components/providers/pwa.tsx` | — | — | ServiceWorkerManager, InstallPromptListener, StorageGuard |
| `src/components/providers/theme-controller.tsx` | — | — | ThemeController |
| `src/components/providers/web-vitals.tsx` | — | — | WebVitalsReporter |
| `src/components/ui/badge.tsx` | BadgeProps | — | badgeVariants, Badge |
| `src/components/ui/button.tsx` | ButtonProps | — | buttonVariants, Button |
| `src/components/ui/card.tsx` | — | — | Card, CardHeader, CardTitle, CardDescription, CardAction, CardContent, CardFooter |
| `src/components/ui/command.tsx` | — | — | Command, CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandSeparator, CommandItem, CommandShortcut |
| `src/components/ui/controls.tsx` | — | — | toggleVariants, Switch, Checkbox, RadioGroup, RadioGroupItem, Progress, Toggle, ToggleGroup, ToggleGroupItem |
| `src/components/ui/dialog.tsx` | — | — | Dialog, DialogTrigger, DialogClose, DialogPortal, DialogOverlay, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription |
| `src/components/ui/dropdown-menu.tsx` | — | — | DropdownMenu, DropdownMenuTrigger, DropdownMenuGroup, DropdownMenuSub, DropdownMenuRadioGroup, DropdownMenuContent, DropdownMenuItem, DropdownMenuCheckboxItem, DropdownMenuRadioItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuSubTrigger, DropdownMenuSubContent |
| `src/components/ui/feedback.tsx` | — | — | Alert, AlertTitle, AlertDescription, Avatar, Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableCaption |
| `src/components/ui/form.tsx` | — | — | Form, FormField, useFormField, FormItem, FormLabel, FormControl, FormDescription, FormMessage |
| `src/components/ui/input.tsx` | — | — | inputClassName, Input |
| `src/components/ui/label.tsx` | — | — | Label |
| `src/components/ui/misc.tsx` | — | — | VisuallyHidden, Separator, Skeleton, Kbd |
| `src/components/ui/popover.tsx` | — | — | Popover, PopoverTrigger, PopoverAnchor, PopoverContent |
| `src/components/ui/select.tsx` | — | — | Select, SelectGroup, SelectValue, SelectTrigger, SelectContent, SelectLabel, SelectItem, SelectSeparator |
| `src/components/ui/sheet.tsx` | — | — | Sheet, SheetTrigger, SheetClose, SheetContent, SheetHeader, SheetFooter, SheetTitle, SheetDescription |
| `src/components/ui/sonner.tsx` | — | — | Toaster |
| `src/components/ui/tabs.tsx` | — | — | Tabs, TabsList, TabsTrigger, TabsContent |
| `src/components/ui/textarea.tsx` | — | — | Textarea |
| `src/components/ui/tooltip.tsx` | — | — | Tooltip, TooltipTrigger, TooltipProvider, TooltipContent |
| `src/config/app-config.ts` | — | — | APP_CONFIG, APP_SHORT_NAME, SITE_URL, APP_DESCRIPTION, TOMBSTONE_RETENTION_DAYS |
| `src/config/icons.ts` | — | IconName | ICON_NAMES |
| `src/config/labels.ts` | — | — | ARCHETYPE_LABELS, FAMILY_LABELS, FAMILY_GROUP_LABELS, LIBRARY_LABELS, DOMAIN_LABELS, TRACK_LEVEL_LABELS, CONCEPT_TAB_LABELS, EXPERIENCE_LEVEL_LABELS, THEME_LABELS, INTENT_LABELS, INTENT_DESCRIPTIONS, TIER_LABELS, MTF_ROLE_LABELS, MTF_RELATIONSHIP_LABELS, COMPARISON_DIMENSION_LABELS, EXIT_REASON_LABELS, TRADE_KIND_LABELS, timeframeLabel, comparisonPairLabel |
| `src/config/navigation.ts` | ActiveNav | — | PRIMARY_NAV, UTILITY_NAV, itemsIn, activeNav, destinationShortcuts |
| `src/config/page-metadata.ts` | — | — | pageMetadata |
| `src/config/route-meta.ts` | RouteMeta | DestinationId | DESTINATION_IDS, ROUTE_META, routeAncestry |
| `src/config/route-utils.ts` | RouteMatch | HrefArgs, StaticRouteId | href, matchRoute, isStaticRoute, staticHref, safeNextPath |
| `src/config/routes.ts` | RoutePathParams, RouteQueryParams | RouteId, RouteGroup, ConceptTab, JournalQuery | ROUTES, LIBRARY_INDEX_ROUTES, ROUTE_GROUPS, CONCEPT_TABS, ROUTE_GROUP_OF |
| `src/config/shortcuts.ts` | — | — | SHORTCUTS, SHORTCUT_SCOPE_LABELS |
| `src/config/types.ts` | NavItem, Shortcut, AppConfig | Breakpoint, NavPlacement, BadgeSource, FeatureFlagId, FeatureFlags | BADGE_SOURCES, FEATURE_FLAG_IDS |
| `src/content-runtime/catalog.ts` | — | — | manifest, listTracks, getTrack, listModules, getModule, listLessons, getLesson, lessonNeighbours, listConcepts, getConcept, listTerms, getTerm |
| `src/content-runtime/chunks.ts` | — | — | ChunkError, loadLabInputs, loadLabLibrary, loadPracticeLibrary, loadSearchChunk, clearLoadedChunks, loadGuideCatalog, loadGuideLibrary |
| `src/content-runtime/guide-types.ts` | GuideModel, GuideGrading, GuideConcept, GuideChunk, GuideCatalog, GuideChunkIndex | — | — |
| `src/content-runtime/library-types.ts` | EntryModelProfile, CompiledModelGrading, CompiledConceptBundle, ConceptCard, LookalikePair, LibraryIndex, PracticeChunkIndex, PracticeConceptChunk, PracticeLibraryChunk, SearchEntry, SearchChunk, LabCatalog, LabChunkIndex, LabInputsChunk, LabConceptChunk, LabLibraryChunk | CompiledMarkdown, SearchEntryType | SEARCH_ENTRY_TYPES |
| `src/content-runtime/library.server.ts` | — | — | libraryIndex, conceptBundle, conceptCards, libraryCards, libraryLookalikeCount, conceptCard, indexMarkdown, conditionDefinition, comparisonMatrix, scenarioInputs |
| `src/content-runtime/nav-catalog.ts` | — | — | navManifest, contentVersion, navTracks, navTrack, navModule, navLesson, navConcepts, navConcept, navTerm, navLab, conceptLibrary, lookalikePairLabel, isMarketCondition, isComparisonPair |
| `src/content-runtime/seed-manifest.ts` | — | — | SEED_MANIFEST |
| `src/content-runtime/study-guide.ts` | CleanExample | — | cleanExample, studyGuideOf |
| `src/content-runtime/study-types.ts` | StudyExample, StudyRisk, StudyGuide | StudyExampleKind | STUDY_ACCOUNT, STUDY_EXAMPLE_KINDS |
| `src/content-runtime/types.ts` | ChunkInfo, ManifestConcept, ManifestTrack, ManifestModule, ManifestLesson, ManifestTerm, CoverageSummary, NavManifest, ContentManifest, ContentLoader, CompileDiagnostic, ConceptCoverageRow, CoverageReport | ContentChunk, ContentChunkType, DiagnosticSeverity | — |
| `src/db/backup/archive.ts` | FileRef, BackupContents | BackupTables | BACKUP_FILE_EXTENSION, BACKUP_MIME_TYPE, isFileRef, writeArchive, readArchive, backupFileName |
| `src/db/backup/export.ts` | ExportOptions, ExportResult | — | — |
| `src/db/backup/import.ts` | ImportOptions | — | — |
| `src/db/backup/types.ts` | BackupManifest, ImportIssue, ImportReport, BackupProgress | ImportMode | BACKUP_FORMAT, BACKUP_FORMAT_VERSION, IMPORT_MODES |
| `src/db/client.ts` | MigrationLogEntry | DatabaseEvent | onDatabaseEvent, isIndexedDbAvailable, getDatabase, openDatabase, setDatabaseForTests, getRepositories |
| `src/db/defaults.ts` | NewProfileInput | — | PROFILE_NAME_MAX_LENGTH, defaultPreferences, createProfileRecord |
| `src/db/errors.ts` | — | DbErrorCode | DB_ERROR_CODES, DbError, dbErrorMessage, toDbError |
| `src/db/maintenance.ts` | MaintenanceReport | — | TOMBSTONE_TABLES, purgeTombstones |
| `src/db/migrations/index.ts` | SchemaVersion | — | SCHEMA_VERSIONS, LATEST_SCHEMA_VERSION |
| `src/db/pagination.ts` | KeysetCursor | — | encodeCursor, decodeCursor, isAfterCursorDesc |
| `src/db/record-meta.ts` | — | — | newRecordMeta, stampWrite, stampDelete, isLive |
| `src/db/records/artifacts.ts` | ArtifactStats, ArtifactHistoryEntry, ArtifactRecord, ArtifactRevisionRecord, ArtifactExportRecord | ArtifactId, ExportMethod | EXPORT_METHODS |
| `src/db/records/base.ts` | RecordMeta, ProfileScoped | — | — |
| `src/db/records/caches.ts` | ScenarioCacheRecord, AnalysisCacheRecord | — | — |
| `src/db/records/charts.ts` | DrawingRecord, WorkspacePaneSpec, WorkspaceRecord | — | — |
| `src/db/records/index.ts` | TableRecordMap | TableName, CacheTableName, BackupTableName | BACKUP_TABLE_NAMES |
| `src/db/records/journal.ts` | JournalEntryRecord, AttachmentRecord | AttachmentOwnerType | ATTACHMENT_OWNER_TYPES |
| `src/db/records/lab.ts` | LabRoundRecord, LabRunRecord | LabRoundTruth | — |
| `src/db/records/learning.ts` | ProgressEventRecord, MasteryRecord, LessonProgressRecord, QuizAttemptRecord, QuestionStatsRecord, AchievementRecord, ActivityDayRecord | — | — |
| `src/db/records/market-data.ts` | DatasetRecord, DatasetChunkRecord | — | — |
| `src/db/records/personal.ts` | NoteRecord, BookmarkRecord, SearchHistoryRecord | NoteOwnerType, BookmarkTargetType | NOTE_OWNER_TYPES, BOOKMARK_TARGET_TYPES |
| `src/db/records/playbooks.ts` | PlaybookRecord, PlaybookVersionRecord | PlaybookStatus | PLAYBOOK_STATUSES |
| `src/db/records/practice.ts` | CardQuery, DeckRecord, UserCardRecord, CardStateRecord, ReviewLogRecord | UserCardSource | — |
| `src/db/records/profile.ts` | ChartDefaults, RiskDefaults, Preferences, ProfileRecord, KvRecord, MetaRecord | ExperienceLevel, ThemePreference, ChartLayout, MetaKey | EXPERIENCE_LEVELS, THEME_PREFERENCES, CHART_LAYOUTS, META_KEYS |
| `src/db/records/simulator.ts` | SimSessionResult, SimSessionRecord | SimEventRecord | — |
| `src/db/repositories/artifacts.ts` | — | — | MAX_ARTIFACT_REVISIONS, revisionId, createArtifactRepository |
| `src/db/repositories/attachments.ts` | — | — | createAttachmentRepository |
| `src/db/repositories/caches.ts` | — | — | createCacheRepository, evictCaches |
| `src/db/repositories/index.ts` | Repositories | — | createRepositories |
| `src/db/repositories/journal.ts` | — | — | JOURNAL_CONFLICT, EMPTY_TRADE_FILTER, matchesTradeFilter, createJournalRepository |
| `src/db/repositories/lab.ts` | — | — | createLabRunRepository |
| `src/db/repositories/learning.ts` | — | — | createProgressRepository, createMasteryRepository, createLessonProgressRepository, createQuizRepository, createAchievementRepository, createActivityRepository |
| `src/db/repositories/market-data.ts` | DatasetRepositoryWithChunks | — | emptyColumns, sliceChunks, createDatasetRepository |
| `src/db/repositories/personal.ts` | — | — | createNoteRepository, createBookmarkRepository |
| `src/db/repositories/playbooks.ts` | — | — | PLAYBOOK_CONFLICT, createPlaybookRepository |
| `src/db/repositories/practice.ts` | — | — | createCardRepository |
| `src/db/repositories/profile-settings.ts` | — | — | createProfileRepository, createSettingsRepository |
| `src/db/repositories/shared.ts` | — | Clock | MIN_KEY, MAX_KEY, createStampedCrud, createPlainCrud, liveOnly |
| `src/db/repositories/simulator.ts` | — | — | createSimulatorRepository |
| `src/db/repositories/types.ts` | PageRequest, Page, CrudRepository, ProfileRepository, SettingsRepository, ProgressRepository, MasteryRepository, LessonProgressRepository, QuizRepository, ArtifactRepository, LabRunRepository, CardRepository, JournalRepository, AttachmentChanges, AttachmentRepository, NewPlaybook, ImportedPlaybook, PlaybookRepository, SimulatorRepository, DatasetRepository, CacheRepository, NoteRepository, BookmarkRepository, AchievementRepository, ActivityIncrement, ActivityRepository | SimSessionPatch | — |
| `src/db/schema.ts` | — | — | DB_NAME, SCHEMA_VERSION, IlaDatabase |
| `src/db/storage.ts` | StorageEstimateResult, BackupDueInput | — | isBackupDue, readLastBackupAt, writeLastBackupAt |
| `src/db/stores.ts` | — | — | STORES_V1, STORES_V2, STORES_V3, STORES_V4 |
| `src/engines/artifacts/catalog-text.ts` | TemplateText | — | CATEGORY_DESCRIPTIONS, TEMPLATE_TEXT |
| `src/engines/artifacts/catalog.ts` | TemplateMeta | ArtifactTemplateId, ArtifactCategory, TemplateControl | ARTIFACT_TEMPLATE_IDS, ARTIFACT_CATEGORIES, CATEGORY_LABELS, TEMPLATE_CONTROLS, TEMPLATES, LIBRARY_GUIDE_TEMPLATES, isTemplateId, usesConcepts |
| `src/engines/artifacts/charts.ts` | ShapeSet, BarScale | Shape | niceTicks, figureShapes, barScale, barShapes, lineShapes |
| `src/engines/artifacts/concept-sets.ts` | — | — | CONCEPT_SETS, defaultConcepts |
| `src/engines/artifacts/dates.ts` | — | — | formatDay, formatShortDay, formatDateTime, isoDay, formatMinutes |
| `src/engines/artifacts/export.ts` | ExportSource, ExportFile | — | packageOf, availableFormats, exportFile, bundleFiles |
| `src/engines/artifacts/figure.ts` | — | — | chartFigure |
| `src/engines/artifacts/from-content.ts` | — | — | contentInlines, mergeRuns, contentBlocks |
| `src/engines/artifacts/palette.ts` | — | ColorRole, Palette | COLOR_ROLES, ACCENT_LABELS, palette, toneColors, figureToneColors, rgb |
| `src/engines/artifacts/pdf/encoding.ts` | EncodedText | — | encodeWinAnsi, unsupportedCharacters, pdfLiteral, pdfTextString |
| `src/engines/artifacts/pdf/file.ts` | — | — | PdfFile, num, pdfDate, fileId |
| `src/engines/artifacts/pdf/fonts.ts` | — | FontId | FONT_IDS, FONT_NAMES, FONT_RESOURCES, codeWidth, measureCodes, measureText, fontOf, fitText |
| `src/engines/artifacts/pdf/layout.ts` | LayoutPage, OutlineEntry, Layout | Op | PAGE_DIMENSIONS, layoutDocument |
| `src/engines/artifacts/pdf/metrics.ts` | — | — | HELVETICA_WIDTHS, HELVETICA_BOLD_WIDTHS, COURIER_WIDTH, HELVETICA_ASCENT, HELVETICA_DESCENT |
| `src/engines/artifacts/pdf/render.ts` | PdfResult | — | writePdf, renderPdf |
| `src/engines/artifacts/render/csv.ts` | — | — | toCsv, datasetCsv, ankiText |
| `src/engines/artifacts/render/html.ts` | — | HtmlOptions | inlineHtml, htmlParts, renderHtml |
| `src/engines/artifacts/render/markdown.ts` | — | — | inlineMarkdown, renderMarkdown |
| `src/engines/artifacts/render/svg.ts` | — | — | escapeXml, svgMarkup |
| `src/engines/artifacts/settings.ts` | PeriodSetting, ArtifactSettings, ResolvedPeriod | GuidePart, Depth, PackagePart, PeriodKind, CardSource, CardLayout, AnswerKey, ArtifactRender | GUIDE_PARTS, GUIDE_PART_LABELS, DEPTHS, DEPTH_LABELS, DEPTH_PARTS, PACKAGE_PARTS, PACKAGE_PART_LABELS, PERIOD_KINDS, CARD_SOURCES, CARD_SOURCE_LABELS, CARD_LAYOUT_LABELS, ANSWER_KEY_LABELS, CARD_LAYOUTS, ANSWER_KEYS, SETTINGS_VERSION, defaultPeriod, defaultSettings, normalizeSettings, resolvePeriod, inPeriod, recentPeriods, weekLabel, monthLabel |
| `src/engines/artifacts/text.ts` | — | — | text, plain, collapse, markdownInline, markdownText, markdownBlocks, blockText, documentText, wordCount, fileStem |
| `src/engines/artifacts/types.ts` | Inline, TableColumn, ChecklistItem, StatItem, BarItem, LinePoint, CardItem, QaItem, FigureLevel, FigureZone, FigureMarker, FigureSegment, FigureBand, ChartFigure, ArtifactSection, ArtifactDataset, ArtifactDocument, RenderOptions, ArtifactPackage | Tone, FigureTone, Block, BlockType, PageSize, TypeScale, Accent, ExportFormat | TONES, ARTIFACT_DOCUMENT_VERSION, PAGE_SIZES, TYPE_SCALES, ACCENTS, DEFAULT_RENDER_OPTIONS, EXPORT_FORMATS, EXPORT_EXTENSIONS, EXPORT_MIME, ARTIFACT_PACKAGE_FORMAT, ARTIFACT_PACKAGE_VERSION |
| `src/engines/classification/types.ts` | InteractionStep, InteractionFeatures, ClassificationResult, LiquidityInteraction, TimeframeClassification, ClassifierInput, EventMatcher, PatternStep, SequencePattern, ModelRecognition | InteractionPhase, EventMatchKind | INTERACTION_PHASES, EVENT_MATCH_KINDS |
| `src/engines/comparison/types.ts` | ComparisonCell, ComparisonMatrix, ComparisonOverride, ClassDistanceReadout, TwinRequest, SeparatingSignal, CounterfactualTwin | — | — |
| `src/engines/conditions/types.ts` | ConditionFeatures, ConditionLabel, ConditionWindowResult, NewsCalendarEvent, ConditionClassifierInput | — | — |
| `src/engines/content/blocks.ts` | DirectiveAttributeMap, TextNode, ElementNode, CompiledSection, CompiledLesson | DirectiveName, CalloutType, AllowedTag, DirectiveNode, ContentNode | DIRECTIVE_NAMES, CALLOUT_TYPES, ALLOWED_TAGS |
| `src/engines/content/concept.ts` | EditorialInfo, ConceptMechanics, VolatilityProfileSpec, FailureCharacteristic, ClassificationProfile, ConditionBehavior, MtfProfile, MtfRelationshipNote, ConceptMtf, NarrativeStepSpec, ExampleSlot, Concept, ConceptExamplesFile | MtfRole, NarrativeAnchor, ConceptFile, ConceptBody, ConceptConditionsFile | MTF_ROLES |
| `src/engines/content/curriculum.ts` | Domain, Track, ModuleAssessmentSpec, Module, PracticeLinks, LessonFrontMatter | TrackLevel, LessonType, SectionKind | TRACK_LEVELS, LESSON_TYPES, SECTION_KINDS |
| `src/engines/content/flashcards.ts` | ScenarioFace, CardFace, FlashcardItem, FlashcardsFile, DeckDefinition | FlashcardType | FLASHCARD_TYPES |
| `src/engines/content/questions.ts` | QuestionOption, GroundTruthAnswer, AnswerTolerance, QuestionHint, QuestionTags, QuestionItem, QuestionTemplate, QuestionsFile, QuizBlueprint, QuizScoring, QuizDefinition, DrillDefinition, AssessmentDefinition | QuestionType, CognitiveLevel, AnswerKey, GroundTruthPath, CursorRule, QuestionMedia, DistractorStrategy, SeedPolicy, QuizMode, FeedbackTiming, QuizSelection | QUESTION_TYPES, COGNITIVE_LEVELS, QUIZ_MODES |
| `src/engines/content/reference.ts` | GlossaryTerm, GlossaryFile, MarketConditionDefinition, ArchetypeDefinition, ComparisonMatrixFile, PlaybookTemplate | — | — |
| `src/engines/core/annotations.ts` | ChartPoint, AnnotationLifecycle, AnnotationRelation, AnnotationLabels, LiquidityScore, PoolAnnotation, PdArrayAnnotation, SwingAnnotation, StructureBreakAnnotation, DealingRangeAnnotation, EventClassification, InteractionEventAnnotation, DisplacementEventAnnotation, NewsEventAnnotation, SessionAnnotation, ModelAnnotation, PatternPoint, PatternAnnotation, PathAnnotation, NoteAnnotation | AnnotationKind, AnnotationSource, MarkerShape, Geometry, GeometryType, AnnotationRelationType, LiquidityPoolType, PoolState, PdArrayType, PdArrayState, StructureLabel, StructureBreakKind, StructureScope, SwingTier, StructureAnnotation, EventAnnotation, ModelId, CandleFormationId, ChartPatternId, PricePatternId, Annotation, OverlayLayerId | ANNOTATION_KINDS, ANNOTATION_SOURCES, MARKER_SHAPES, ANNOTATION_RELATION_TYPES, LIQUIDITY_POOL_TYPES, POOL_STATES, PD_ARRAY_TYPES, PD_ARRAY_STATES, STRUCTURE_LABELS, STRUCTURE_BREAK_KINDS, MODEL_IDS, CANDLE_FORMATION_IDS, CHART_PATTERN_IDS, PRICE_PATTERN_IDS, OVERLAY_LAYER_IDS |
| `src/engines/core/drawings.ts` | DrawingStyle, DrawingObject | DrawingTool, LineStyleName | DRAWING_TOOLS, DRAWING_TOOL_POINTS |
| `src/engines/core/format.ts` | — | — | formatPrice, formatR |
| `src/engines/core/ids.ts` | — | Uuid, ContentId, HexHash, ConceptId, TrackId, ModuleId, LessonId, SectionId, RecipeId, QuestionId, QuestionTemplateId, QuizId, DrillId, AssessmentId, TermId, PlaybookTemplateId, AchievementId, ExampleSlotId, RuleId, CardId, DeckId, ProfileId, EntryId, AttachmentId, PlaybookId, PlaybookVersionId, SimSessionId, OrderId, FillId, PositionId, TradeId, DatasetId, DrawingId, WorkspaceId, AttemptId, NoteId, BookmarkId, InstrumentSymbol, InstrumentProfileId, SessionProfileId, AnnotationId | — |
| `src/engines/core/labels.ts` | — | — | CONDITION_LABELS, CLASS_LABELS, PD_ARRAY_LABELS, BIAS_LABELS, POOL_TYPE_LABELS, LIQUIDITY_TIER_LABELS, BREAK_KIND_LABELS |
| `src/engines/core/market.ts` | InstrumentSpec, Bar, BarColumns, BarSeries | AssetClass, Direction, Side, Bias, VerticalDirection, NewsImpact | ASSET_CLASSES, NEWS_IMPACTS |
| `src/engines/core/primitives.ts` | EngineError, PrngState, Prng, ScenarioRef | EngineErrorCode, Result, Seed, BooleanTree, DataSourceRef | ENGINE_ERROR_CODES |
| `src/engines/core/rulebook.ts` | SwingParams, DetectionParams, SweepRule, GrabRule, ReclaimRule, BreakoutRule, ClassificationParams, LiquidityScoreWeights, ConditionThresholds, RulebookOverride, Rulebook | — | — |
| `src/engines/core/sessions.ts` | SessionWindow, ReferenceOpen, SessionTransition, SessionProfile, BarSessionContext | SessionWindowKind | SESSION_WINDOW_KINDS |
| `src/engines/core/taxonomy.ts` | — | DomainId, ConceptFamily, LibraryId, MarketCondition, ExampleArchetype, LiquidityClass, BaseLiquidityClass, InstitutionalIntent, ReliabilityTier, ComparisonPairId, LookalikePairId, ComparisonDimension, MtfRelationshipType, LiquiditySide, LiquidityTier, PdZone, FrameworkConceptId, PriceActionConceptId, InducementConceptId, EntryModelConceptId, APlusModelConceptId, SessionsConceptId, CurriculumTrackId, ContentStatus | DOMAIN_IDS, CONCEPT_FAMILIES, LIBRARY_IDS, LIBRARY_FAMILIES, MARKET_CONDITIONS, EXAMPLE_ARCHETYPES, LIQUIDITY_CLASSES, BASE_LIQUIDITY_CLASSES, INSTITUTIONAL_INTENTS, RELIABILITY_TIERS, COMPARISON_PAIRS, COMPARISON_PAIR_IDS, COMPARISON_DIMENSIONS, MTF_RELATIONSHIPS, LIQUIDITY_SIDES, LIQUIDITY_TIERS, PD_ZONES, ENGINEERED_LIQUIDITY_CONCEPTS, LIQUIDITY_CREATION_MODELS, MANIPULATION_MODELS, ADVANCED_LIQUIDITY_CONCEPTS, FRAMEWORK_CONCEPT_GROUPS, FRAMEWORK_CONCEPT_IDS, MARKET_STRUCTURE_CONCEPTS, CANDLE_BEHAVIOR_CONCEPTS, PRICE_DELIVERY_ARRAY_CONCEPTS, PRICE_PATTERN_CONCEPTS, PRICE_ACTION_CONCEPT_GROUPS, PRICE_ACTION_CONCEPT_IDS, STRUCTURAL_INDUCEMENT_CONCEPTS, POOL_INDUCEMENT_CONCEPTS, POI_INDUCEMENT_CONCEPTS, TRAP_INDUCEMENT_CONCEPTS, INDUCEMENT_CONCEPT_GROUPS, INDUCEMENT_CONCEPT_IDS, ICT_MODEL_CONCEPTS, ARRAY_ENTRY_CONCEPTS, SESSION_MODEL_CONCEPTS, REVERSAL_MODEL_CONCEPTS, ENTRY_MODEL_CONCEPT_GROUPS, ENTRY_MODEL_CONCEPT_IDS, HTF_REVERSAL_CONCEPTS, TREND_CONTINUATION_CONCEPTS, KILLZONE_MODEL_CONCEPTS, CONFLUENCE_STACK_CONCEPTS, A_PLUS_MODEL_CONCEPT_GROUPS, A_PLUS_MODEL_CONCEPT_IDS, TIME_SESSION_CONCEPTS, SMT_CONCEPTS, MTF_LIQUIDITY_CONCEPTS, SESSIONS_CONCEPT_GROUPS, SESSIONS_CONCEPT_IDS, LIBRARY_CONCEPT_GROUPS, CURRICULUM_TRACK_IDS, CONTENT_STATUSES, libraryOfFamily, lookalikePairId, parseLookalikePairId |
| `src/engines/core/time.ts` | TimeRange, ClockTime, ClockWindow | UtcMs, UtcSeconds, IsoDate, IsoDateTime, IanaTimeZone, DurationMs, Weekday | WEEKDAYS |
| `src/engines/core/timeframes.ts` | TimeframeSpec | TimeframeId, TimeframeKind | TIMEFRAME_IDS, TIMEFRAMES |
| `src/engines/core/units.ts` | — | Price, AtrMultiple, Ticks, Fraction, Percent, Probability, RMultiple, CurrencyCode, NumericRange, Markdown, Difficulty | — |
| `src/engines/core/zones.ts` | — | — | isTimeZone, zoneOffsetAt, zonedWallToUtc |
| `src/engines/detection/types.ts` | HtfContext, DetectionInput, DisplacementCandle, DetectionResult, DetectionCheckpoint, Detector | DetectorId | DETECTOR_IDS |
| `src/engines/evaluation/debrief.ts` | DebriefInput | — | MISTAKE_LABELS, COMPONENT_LABELS, QUADRANT_INFO, evaluateTrades, opportunitiesOf, mistakeCosts, buildDebrief, marketClockLabel, tradeSamples |
| `src/engines/evaluation/process.ts` | EvaluationContext | — | DEFAULT_PROCESS_WEIGHTS, GOOD_PROCESS, evaluateTrade |
| `src/engines/evaluation/setup.ts` | — | — | poolName, setupFacts |
| `src/engines/evaluation/types.ts` | ProcessCheck, ProcessScore, KeyMoment, SetupFacts, TradeEvaluation, SetupOpportunity, MistakeCost, Debrief | ProcessComponent, ProcessWeights, OutcomeQuadrant, MistakeTag | PROCESS_COMPONENTS, OUTCOME_QUADRANTS, MISTAKE_TAGS |
| `src/engines/evidence/types.ts` | OutcomeSpec, EvidenceBinding, EvidenceObservation, StatResult, StratumResult, ReliabilityResult, VolatilityProfileResult, FailureFeatureStat, EvidenceReport | EvidenceSource, OutcomeCondition, EvidenceStratum | EVIDENCE_SOURCES, EVIDENCE_STRATA |
| `src/engines/execution/events.ts` | ScenarioWindow, SimPlaybookRef, SimSessionConfig, SimEventEnvelope, SimNote, SimState, SimSnapshot | SimMarketRef, FillPresetId, SimEndReason, CancelReason, SimEvent, SimEventType | FILL_PRESET_IDS |
| `src/engines/execution/instrument.ts` | — | — | directionOf, entrySide, exitSide, sign, roundToTick, ticksBetween, moneyFor, pnl, floorQuantity, sizeByRisk, splitQuantity |
| `src/engines/execution/market.ts` | MarketClock, MarketNews, Market, ViewWindow, BarCosts | — | scenarioClock, exchangeClock, chartTimeframes, scenarioRange, marketFromScenario, marketFromBars, closeTime, priceAt, windowStart, viewBars, excursion, costsAt, newsNear |
| `src/engines/execution/orders.ts` | Quote, BracketPlan | — | plannedEntry, intentProblem, buildBracket, plannedR |
| `src/engines/execution/presets.ts` | — | RulePresetId | SIMULATOR_MODE_INFO, FILL_PRESETS, RULE_PRESET_IDS, RULE_PRESETS, STARTING_BALANCES, RISK_PERCENTS, CHALLENGE_DAYS, GAUNTLET_MARKETS, PLAY_SPEEDS, fillModelFor |
| `src/engines/execution/rules.ts` | PassCheck, RuleGauge | — | ruleAmount, dailyLossFloor, drawdownFloor, targetBalance, dailyResults, passCheck, ruleGauges |
| `src/engines/execution/select.ts` | MarketDraw | — | MODE_WINDOWS, hasSetup, sessionConcepts, drawMarkets |
| `src/engines/execution/session.ts` | SimContext, StampedEvent, CommandResult | — | dayKey, currentQuote, openMarket, placeOrder, cancelOrder, replaceEntry, moveTarget, moveStop, breakEven, closePosition, addNote, endSession, advance, coalesceClock, previewEntry |
| `src/engines/execution/state.ts` | — | — | initialState, stateInstrument, applyEvent, foldEvents, positionPnl, openPnl, equityAt, workingOrders, workingEntry, positionOrders |
| `src/engines/execution/types.ts` | Order, TargetSpec, OrderIntent, Fill, StopMove, Position, ClosedTrade, AccountConfig, AccountState, SlippageModel, SpreadModel, CommissionModel, FillModelConfig, DailyLossRule, MaxDrawdownRule, PropRuleSet, RuleBreach, RiskSizingResult | OrderType, OrderRole, OrderStatus, TimeInForce, SizingMode, ExitReason, AmountRule, PropRuleId, ChallengeStatus, SimulatorMode | ORDER_TYPES, ORDER_ROLES, ORDER_STATUSES, EXIT_REASONS, PROP_RULE_IDS, CHALLENGE_STATUSES, SIMULATOR_MODES |
| `src/engines/grading/bands.ts` | — | — | gradeFromFactors |
| `src/engines/grading/grade.ts` | — | — | GRADER_VERSION, gradeScenario |
| `src/engines/grading/measure.ts` | — | LiquidityKind | DAY_MS, REFERENCE_POOLS, poolSignificant, takeExtremeTime, barExtremes, takeAnnotations, dailyBiasMove, drawAssessment, liquidityAssessment, inducementAssessment, shiftAssessment, legRetracement, confluenceAssessment |
| `src/engines/grading/types.ts` | GradeFactorSpec, GradeBand, GradingParams, GradingRubric, ModelGrading, FactorResult, GradeSummary, SetupGradeReport | GradeFactorId, GradeFactorGroup, SetupGrade | GRADE_FACTOR_IDS, GRADE_FACTOR_GROUPS, SETUP_GRADES |
| `src/engines/importers/journal.ts` | — | — | guessJournalColumns, readNumber, parseJournalCsv |
| `src/engines/importers/ohlcv.ts` | CsvTable, OhlcvMapping, OhlcvParseResult | — | normaliseHeader, decodeCsv, readCsv, guessColumns, readTimestamp, detectTimeFormat, parseOhlcv, detectTimeframe, findGaps |
| `src/engines/importers/options.ts` | — | OhlcvTimeFormat | OHLCV_TIME_FORMATS, TIME_FORMAT_LABELS, IMPORT_TIME_ZONES, MAX_IMPORT_BYTES, MAX_IMPORT_ROWS, CHUNK_BARS, IMPORT_TIMEFRAMES, JOURNAL_FIELD_LABELS, IMPORT_TRADE_KIND_LABELS, MAX_JOURNAL_IMPORT_ROWS |
| `src/engines/importers/storage.ts` | BarChunk | — | chunkBars, checksumBars |
| `src/engines/importers/types.ts` | CsvDialect, DateTimeFormatSpec, JournalCsvMapping, JournalCsvGuess, MarketDataCsvMapping, ImportRowError, ImportPreview, ParsedTradeRow, JournalParseResult, DatasetImportResult | JournalImportField, ImportTradeKind, OhlcvImportField | JOURNAL_IMPORT_FIELDS, REQUIRED_JOURNAL_FIELDS, IMPORT_TRADE_KINDS, OHLCV_IMPORT_FIELDS |
| `src/engines/journal/capture.ts` | CaptureContext, SimulatorCapture, IdeaCapture | — | evaluationFacts, entryFromSimulatorTrade, entryFromIdea |
| `src/engines/journal/derive.ts` | DerivedFigures | — | NEW_YORK, JOURNAL_SESSIONS, TRADING_SESSIONS, totalQuantity, averagePrice, normaliseSymbol, instrumentSpec, specPointValue, newYorkMinute, sessionOfTime, sessionOf, inWindowOf, plannedROf, deriveFigures, deriveEntry, formatHolding |
| `src/engines/journal/entry.ts` | NewEntryOptions | — | EMPTY_CONTEXT, EMPTY_PLAN, EMPTY_OUTCOME, EMPTY_PSYCHOLOGY, EMPTY_REVIEW, newEntryData, duplicateEntryData |
| `src/engines/journal/excursions.ts` | ExcursionInput, Excursions | — | excursionsFromBars |
| `src/engines/journal/export.ts` | CsvExportOptions, ExportedAttachment, JournalExport | — | JOURNAL_EXPORT_FORMAT, JOURNAL_EXPORT_VERSION, isoInZone, csvCell, entriesToCsv, entriesToJson, exportFileName |
| `src/engines/journal/filter.ts` | JournalFilter | Outcome, JournalSort | OUTCOMES, EMPTY_JOURNAL_FILTER, JOURNAL_SORTS, journalFilterOf, activeFilterCount, searchText, matchesJournalFilter, sortEntries |
| `src/engines/journal/import.ts` | ImportOptions, ExistingKeys, CheckedRow | RowVerdict | tradeKey, entryKey, existingKeys, checkDuplicates, impliedPointValue, entryFromImportedRow |
| `src/engines/journal/review.ts` | ReviewKey, PeriodFigures | ReviewPeriod | REVIEW_PERIODS, LIQUIDITY_PROMPTS, PROCESS_PROMPTS, reviewOwnerId, parseReviewOwnerId, isoWeekOf, weekDays, shiftDate, shiftWeek, reviewTitle, periodFigures, dailyTemplate, weeklyTemplate, periodRange |
| `src/engines/journal/samples.ts` | — | — | zonedParts, checklistCompliance, factsOf, isCountable, sampleOf, samplesOf |
| `src/engines/journal/taxonomy.ts` | TagDefinition, CustomTag, Taxonomy | TagCategory, CustomTagResult | TAG_CATEGORIES, TAG_CATEGORY_LABELS, MAX_CUSTOM_TAGS, MAX_TAG_LABEL, CAUTION_EMOTIONS, SYSTEM_TAGS, buildTaxonomy, tagLabel, slugTag, makeCustomTag, splitTags |
| `src/engines/journal/types.ts` | JournalFill, JournalContext, JournalPlan, JournalOutcome, JournalPsychology, JournalReview, JournalEntryData, JournalEntryLike | JournalEntryStatus, ReviewStatus, Confidence, JournalSource | JOURNAL_ENTRY_STATUSES, REVIEW_STATUSES, CONFIDENCE_LEVELS |
| `src/engines/lab/score.ts` | — | — | simulatePlan, scoreResponse, perfectResponse |
| `src/engines/lab/select.ts` | — | — | labsForRecipe, labArchetypes, inScope, scopeConcepts, roundCell |
| `src/engines/lab/tasks.ts` | TaskContext | — | MAP_VIEW_BARS, MAP_MAX_VIEW_BARS, labPool, buildTask, roundTimeframes, buildTaskOn |
| `src/engines/lab/types.ts` | LabRunSettings, LabConceptRef, LabCell, LabPool, MapTask, ClassifyTask, DrawTask, PlanTask, GradeTask, LabScorePart, LabResult | LabId, LabLevel, LabScope, LabTask, LabResponse, LabFeedback | LAB_VERSION, LAB_IDS, LAB_LEVELS, LEVEL_ARCHETYPES, LAB_ROUND_COUNTS |
| `src/engines/mastery/analysis.ts` | ConceptRef | CoverageAxis | STALE_DAYS, LOW_P, COVERAGE_AXES, AXIS_VALUES, dependentWeights, domainScores, coverageOf, coveredValues, weakSpots, levelCounts, countAtLeast |
| `src/engines/mastery/config.ts` | — | — | MASTERY_MODEL_VERSION, DEFAULT_MASTERY_CONFIG, NO_ARCHETYPE_WEIGHT |
| `src/engines/mastery/evidence.ts` | — | — | answerType, evidenceFrom |
| `src/engines/mastery/model.ts` | — | — | levelRank, atLeast, bktUpdate, levelOf, emptyMastery, replayConcept, computeMastery, masteryChanged |
| `src/engines/mastery/types.ts` | BktParams, MasteryEvidence, MasteryModelConfig, CoverageCell, ConceptMastery, DomainMastery, LevelReached, WeakSpot | MasteryLevel, MasteryEvidenceType | MASTERY_LEVELS, MASTERY_EVIDENCE_TYPES |
| `src/engines/mtf/types.ts` | ResampleOptions, FormingCandle, TimeframeState, MtfRelationship, ConfluenceFactor, ConfluenceBreakdown, MtfSnapshot, ConfluenceWeights | — | — |
| `src/engines/paths/types.ts` | PathGraphNode, GraphLayout, PathGraph, PathNode, ProgressSnapshot, Recommendation, PlacementResult, CustomPath | UnlockPredicate, UnlockRule, PathNodeState, PathNodeType, LessonStatus, RecommendationKind, RecommendationFactor, RecommendationWeights | PATH_NODE_STATES, RECOMMENDATION_KINDS, RECOMMENDATION_FACTORS |
| `src/engines/playbook/checklist.ts` | — | — | hashText, ruleChecklist, syncChecklist, checklistOutOfDate, checklistShare |
| `src/engines/playbook/clock.ts` | — | — | weekdayId, windowsAt |
| `src/engines/playbook/definition.ts` | — | — | blankDefinition, withChecklist, setRuleSection, customChecklistItem, diffDefinitions |
| `src/engines/playbook/describe.ts` | — | ConceptTitle | ENTRY_MODEL_LABELS, ORDER_TYPE_WORDS, STOP_ANCHOR_LABELS, TARGET_KIND_LABELS, RULE_SECTION_LABELS, formatNumber, formatWithUnit, joinWords, lowerFirst, describeCondition, describeNegated, describeRule, describeRuleLines, describeStop, describeTarget, describeTargets, describeManagement, describeEntry, describeRisk |
| `src/engines/playbook/evaluate.ts` | — | — | effectiveVerdict, compareCondition, evaluateRule, riskRule, sectionRule, evaluatePlaybook, firstFailingSection, conditionCounts |
| `src/engines/playbook/exchange.ts` | ExportSource | — | playbookToExport, tidyDefinition, exportFileName |
| `src/engines/playbook/journal.ts` | — | JournalRuleInput | journalSnapshot, journalEvaluation, statSourceOf, versionStatsFromJournal |
| `src/engines/playbook/reading.ts` | PlanAt, ReadingOptions, TakeReading, MarketReading | — | NO_NEWS_MINUTES, readMarket |
| `src/engines/playbook/registry.ts` | — | Weekday | FEATURE_REGISTRY_VERSION, FEATURE_GROUP_LABELS, OPERATOR_LABELS, LIST_OPERATOR_LABELS, WEEKDAYS, WINDOW_OPTIONS, FEATURES, RETIRED_FEATURES, featureDefinition, featuresByGroup, optionLabel, defaultCondition, valueForOperator |
| `src/engines/playbook/scan.ts` | ScanDraw | — | SCAN_SIZES, isOccurrence, scanCells, scanMarket, scanStats, summarizeScan |
| `src/engines/playbook/trade.ts` | — | EntryFill, Placed | MAX_FILL_WAIT_MS, OTE_LEVEL, chartAtr, placeEntry, placeStop, placeTargets, walkTrade |
| `src/engines/playbook/tree.ts` | LeafAt | GroupOp | emptyRule, leafNode, isEmptyRule, nodeAt, replaceAt, insertChild, removeAt, toggleNot, setGroupOp, wrapInGroup, moveChild, leavesOf, normalizeRule, mapLeaves |
| `src/engines/playbook/types.ts` | FeatureOption, FeatureDefinition, RetiredFeature, FeatureCondition, StopRule, ChecklistItem, PlaybookExampleRef, PlaybookDefinition, ConditionResult, RuleEvaluation, PlaybookEvaluation, ValidationIssue, ScanCell, PlaybookTrade, ScanOccurrence, ScanMiss, ScanStats, ScanSummary, PlaybookTradeCheck, VersionStats, ExportedPlaybookVersion, PlaybookExport | FeatureGroup, FeatureKey, FeatureValueType, FeatureOperator, FeatureValue, FeatureSource, PlaybookRule, SnapshotValue, FeatureSnapshot, EntryModel, StopAnchor, TargetKind, TargetRule, ManagementKind, ManagementRule, PlaybookSection, RuleSection, EvaluatedSection, Verdict, ValidationCode, ScanMissReason, TradeOutcome, StatSource | FEATURE_GROUPS, FEATURE_KEYS, FEATURE_OPERATORS, FEATURE_SOURCES, ENTRY_MODELS, STOP_ANCHORS, TARGET_KINDS, MANAGEMENT_KINDS, PLAYBOOK_SECTIONS, RULE_SECTIONS, EVALUATED_SECTIONS, REQUIRED_SECTIONS, VALIDATION_CODES, SCAN_MISS_REASONS, STAT_SOURCES, PLAYBOOK_EXPORT_FORMAT, PLAYBOOK_EXPORT_VERSION |
| `src/engines/playbook/validate.ts` | — | — | HIGH_RISK_PERCENT, MAX_RISK_PERCENT, hasErrors, validatePlaybook |
| `src/engines/progress/achievements.ts` | — | — | ACHIEVEMENTS_VERSION, ACHIEVEMENTS, achievementStatuses, newlyUnlocked, nextAchievements |
| `src/engines/progress/activity.ts` | StreakInput | — | MINUTE_MS, GOAL_RANGE, clampGoal, legacyDays, streakSummary, streakCalendar |
| `src/engines/progress/calendar.ts` | — | — | addDays, daysBetween, weekdayOf, weekStartOf, isoWeekOf, isoWeekStart, monthOf, monthStart, monthEnd, addMonths, isMonthKey, daysFrom |
| `src/engines/progress/dates.ts` | — | — | DAY_MS, safeZone, dayOf |
| `src/engines/progress/facts.ts` | — | — | CLEAN_SHEET_MIN, progressFacts |
| `src/engines/progress/inputs.ts` | AttemptInput, LabRoundInput, LabRunInput, SimSessionInput, ReviewNoteInput, ProgressSources, JournalEntryInput, ProgressClock | LabTruthInput | — |
| `src/engines/progress/journal.ts` | — | — | journalStats |
| `src/engines/progress/learning.ts` | — | — | libraryProgress, overallLevels |
| `src/engines/progress/periods.ts` | — | — | LAB_PASS_SCORE, GOOD_PROCESS, periodRange, shiftPeriod, periodFromKey, dailyTotals, periodSummary, change |
| `src/engines/progress/practice.ts` | — | — | ABANDON_AFTER_MS, MISSED_LIMIT, firstResponses, plainText, attemptSummary, practiceStats |
| `src/engines/progress/recognition.ts` | — | — | emptyMatrix, classRight, recognitionStats, cellRate, commonestConfusions |
| `src/engines/progress/simulator.ts` | — | — | simTrades, disciplineRun, simulatorStats |
| `src/engines/progress/snapshot.ts` | — | — | SNAPSHOT_KEY, progressSnapshot, readSnapshot |
| `src/engines/progress/statements.ts` | LearningResult, LearningContext, LearningStatement | LearningVerb, LearningObjectType, LearningSource | LEARNING_VERBS, LEARNING_OBJECT_TYPES, LEARNING_SOURCES |
| `src/engines/progress/types.ts` | ActivityDay, StreakDay, StreakSummary, PeriodRange, DayTotals, PeriodSummary, PracticeItemResult, PracticeAttemptSummary, QuestionHistory, PracticeStats, LabRoundFact, LabRunFact, AccuracyCell, LabStats, ConfusionMatrix, RecognitionStats, SimTradeFact, SimSessionFact, SimStats, JournalStats, ProgressConcept, LibraryProgress, AchievementRule, AchievementDefinition, AchievementStatus, ProgressSnapshot | ActivityArea, DayStatus, PeriodKind, ProgressMetric, ProgressFacts, AchievementCategory, AchievementTier | ACTIVITY_AREAS, DAY_STATUSES, PERIOD_KINDS, PROGRESS_METRICS, ACHIEVEMENT_CATEGORIES, ACHIEVEMENT_TIERS |
| `src/engines/quiz/assemble.ts` | AssembleOptions | — | TEXT_QUESTION_TYPES, seededRandom, seededShuffle, isTextQuestion, toInstance, assembleQuiz |
| `src/engines/quiz/score.ts` | ItemScore | — | scoreTextResponse, percentOf |
| `src/engines/quiz/types.ts` | QuestionInstance, ScoredResponse, Scorer, AssembledQuiz, ConceptScore, QuizResult, AdaptiveSelectionInput | QuestionResponse, ScorerRegistry | — |
| `src/engines/scenario/bars.ts` | Gap | — | emptyColumns, barAt, toBars, concatColumns, bucketStart, aggregate, indexAtTime, atr, findFvgs, findSwings, barMinuteOfDay |
| `src/engines/scenario/builder.ts` | Guard, StepOptions, BuilderSettings | — | PathBuilder, tfMinutes |
| `src/engines/scenario/bundle.ts` | ScenarioMeta, NarrativeStep, GroundTruthEvent, GroundTruth, ScenarioNewsEvent, QaMismatch, ScenarioQaReport, ScenarioBundle | TimeframeBars | — |
| `src/engines/scenario/examples.ts` | ExampleCell, ScenarioInputs, ScenarioInputSource | — | scenarioInputsFrom, exampleInstrument, exampleRequest, exampleKey |
| `src/engines/scenario/generate.ts` | — | — | scenarioGenerator, baseSigma, impliedAtr, scenarioKey, generateScenario |
| `src/engines/scenario/generator.ts` | VolatilityModel, ReturnModel, SeasonalityPoint, SeasonalityCurve, BridgeOptions, ConstraintSolverOptions, GeneratorOptions, GenerationRequest, GenerationProgress, ScenarioGenerator | GenerationStage | GENERATION_STAGES |
| `src/engines/scenario/ground-truth.ts` | GroundTruthInput, InteractionFeatures, GroundTruthOutput | — | sessionLabel, measureInteraction, buildGroundTruth |
| `src/engines/scenario/instruments.ts` | — | — | DEFAULT_SESSION_PROFILE_ID, INSTRUMENTS, INSTRUMENT_PRICE_RANGE, PROFILE_INSTRUMENTS, getInstrument, roundToTick |
| `src/engines/scenario/pattern-checks.ts` | PatternCheck | — | checkCandleFormation, checkChartPattern, patternName, zigzag |
| `src/engines/scenario/prng.ts` | — | — | hashString, createPrng, restorePrng |
| `src/engines/scenario/realize.ts` | RealizedPool, RealizedPattern, RealizedZone, RealizedSwing, RealizedBreak, RealizedInteraction, RealizedDisplacement, RealizedEvent, RealizedNews, TradePlan, SmtMark, Realization, ContextPlan, RealizeSettings | ZoneRole | realize, sessionAt |
| `src/engines/scenario/recipe.ts` | RegimeSegment, ScenarioHorizon, BuildLiquidityEvent, TakeLiquidityEvent, DisplacementEvent, RetraceEvent, DeliverEvent, InducementEvent, ConsolidateEvent, DivergenceEvent, OpeningGapEvent, NewsEventSpec, CorrelatedInstrumentSpec, ScenarioRecipe, ConditionOverlay, ArchetypeModifier | Regime, EventAnchor, LiquidityTargetRef, LiquidityBuildPattern, TakeCandleShape, RetraceTarget, PoiTarget, EngineeredEventSpec, EngineeredEventType, ScenarioConstraint, RecipeOrientation | REGIMES, LIQUIDITY_BUILD_PATTERNS, CHART_PATTERN_BUILDS, TAKE_CANDLE_SHAPES, RETRACE_TARGETS, POI_TARGETS, RECIPE_ORIENTATIONS |
| `src/engines/scenario/session-clock.ts` | — | — | MINUTE_MS, DAY_MINUTES, NY_OFFSET_MINUTES, DAY_BOUNDARY_MINUTE, DEFAULT_SESSION_PROFILE, TRADING_WINDOW_IDS, SESSION_OPEN_IDS, nyMinuteOfDay, nyDate, nyWeekday, nyTimeToUtc, tradingDayOf, tradingDayStart, addDays, nextTradingDay, previousTradingDay, tradingDays, windowLabels, inWindow, inTradingWindow, sessionOpenMinutes, sessionAt, seasonality |
| `src/engines/scenario/transform.ts` | ResolvedScenario, ResolveOptions | — | NEUTRAL_MODIFIER, higherTimeframe, mirrorLabel, mirrorEvents, targetSide, mainTake, recipeDirection, resolveScenario |
| `src/engines/scenario/version.ts` | — | — | GENERATOR_VERSION |
| `src/engines/search/search.ts` | SearchDoc, SearchMatch, SearchIndex | — | buildSearchIndex, runSearch |
| `src/engines/search/types.ts` | SearchFacets, SearchDocument, SearchQuery, SearchHit, FacetCount, SearchResults, IndexConfig | SearchDocType, SynonymGroups | SEARCH_DOC_TYPES |
| `src/engines/srs/queue.ts` | QueueOptions | — | interleave, buildReviewQueue, nextDueAt |
| `src/engines/srs/scheduler.ts` | — | — | DEFAULT_DECK_SETTINGS, nextMemory, previewMemory, retrievability, intervalLabel |
| `src/engines/srs/types.ts` | FsrsMemoryState, DeckSettings, SchedulableCard, ReviewQueueItem, ReviewSessionPlan, ReviewOutcome, SchedulerAdapter | Rating, CardStateName, QueueKind | RATINGS, CARD_STATES |
| `src/engines/statistics/analytics.ts` | AnalyticsOptions | DimensionLabels | MIN_SAMPLE, R_BIN_WIDTH, R_HISTOGRAM_MIN, R_HISTOGRAM_MAX, WEEKDAY_LABELS, breakdown, dateInZone, calendarDays, mistakeCosts, tradeAnalytics |
| `src/engines/statistics/insights.ts` | InsightOptions | — | tradeInsights |
| `src/engines/statistics/summary.ts` | — | — | BREAKEVEN_BAND_R, wilson, outcomeOf, equityCurve, summarize, distribution, histogram |
| `src/engines/statistics/types.ts` | ConfidenceInterval, RateEstimate, DistributionSummary, HistogramBin, TradeFacts, TradeSample, SummaryStats, BreakdownRow, Breakdown, EquityPoint, CalendarDay, MistakeCost, TradeFilter, InsightFigure, Insight, TradeAnalytics | TradeKind, BreakdownDimension, StopPlacement, EntryTiming, WindowSide, InsightKind, InsightVerdict | TRADE_KINDS, BREAKDOWN_DIMENSIONS, STOP_PLACEMENTS, ENTRY_TIMINGS, WINDOW_SIDES, INSIGHT_KINDS, INSIGHT_VERDICTS |
| `src/features/artifacts/components/artifact-builder.tsx` | — | — | ArtifactBuilder |
| `src/features/artifacts/components/artifact-card.tsx` | — | — | ArtifactCard |
| `src/features/artifacts/components/artifact-dashboard.tsx` | — | — | ArtifactDashboard |
| `src/features/artifacts/components/artifact-history.tsx` | — | — | ArtifactHistory |
| `src/features/artifacts/components/artifact-library.tsx` | — | — | ArtifactLibrary |
| `src/features/artifacts/components/artifact-preview.tsx` | — | — | ArtifactPreview |
| `src/features/artifacts/components/artifact-view.tsx` | — | — | ArtifactView |
| `src/features/artifacts/components/builder-sections.tsx` | — | Update | Fieldset, ConceptPicker, PartsPicker, PeriodPicker, PlaybookPicker, QuizOptions, CardOptions, PackageOptions, LookOptions, SourceBadge |
| `src/features/artifacts/components/export-manager.tsx` | — | — | ExportManager |
| `src/features/artifacts/components/export-panel.tsx` | — | — | ExportPanel |
| `src/features/artifacts/components/import-package.tsx` | — | — | ImportPackage |
| `src/features/artifacts/components/template-gallery.tsx` | — | — | TemplateGallery |
| `src/features/artifacts/hooks/use-artifact-profile.ts` | ArtifactProfile | — | useArtifactProfile |
| `src/features/artifacts/hooks/use-artifacts.ts` | — | — | useArtifacts, useExports, useArtifact |
| `src/features/artifacts/lib/builders/common.ts` | ContextConcept, BuildContext, BuildData | Builder | chapter, section, paragraph, heading, formatR, formatPercent, formatMoney, formatCount, ratio, documentOf, introSection, inlinesOf, textOf, qaItem, conceptQuestions, conceptCards, answerKeySection, librariesOf, chosenGuides, datasetOfCards |
| `src/features/artifacts/lib/builders/guides.ts` | — | — | buildStudyNotes, buildTradingChecklist, conceptChapter, buildGuide |
| `src/features/artifacts/lib/builders/package.ts` | — | — | buildLearningPackage |
| `src/features/artifacts/lib/builders/playbook.ts` | — | — | buildPersonalPlaybook |
| `src/features/artifacts/lib/builders/practice.ts` | — | — | buildFlashcardPack |
| `src/features/artifacts/lib/builders/reports.ts` | — | — | buildQuizReport, buildProgressReport, buildSimulatorReport, buildJournalReport, buildWeeklyReview, buildMonthlyReview, journalChapters |
| `src/features/artifacts/lib/concepts.ts` | — | — | pickerConcepts |
| `src/features/artifacts/lib/exporting.ts` | — | — | FORMAT_LABELS, FORMAT_DESCRIPTIONS, ShareCancelled, renderOf, buildExport, canShareFiles, downloadFile, openHtml, bundle |
| `src/features/artifacts/lib/generate.ts` | Needs, GenerateInput | — | needsOf, buildContext, buildDocument |
| `src/features/artifacts/lib/sources.ts` | RecordsData | RecordNeed | EMPTY_RECORDS |
| `src/features/artifacts/lib/storage.ts` | — | — | MAX_TAGS, ArtifactImportError |
| `src/features/artifacts/server.ts` | — | — | artifactsPageData |
| `src/features/artifacts/types.ts` | ArtifactsPageData, ArtifactConcept | — | — |
| `src/features/compare/components/comparison-table.tsx` | ComparisonTableProps | — | ComparisonTable |
| `src/features/compare/components/dimension-grid.tsx` | DimensionColumn | — | DimensionGrid |
| `src/features/compare/components/lookalike-table.tsx` | — | — | LookalikeTable, LookalikeCard |
| `src/features/compare/lookalikes.server.ts` | LookalikeCell, LookalikeSide, LookalikeComparison | — | lookalikePairs, lookalikesOf, lookalikeComparison, lookalikeGroups |
| `src/features/concepts/components/chart-lab.tsx` | ChartLabData | — | ChartLab |
| `src/features/concepts/components/concept-example.tsx` | — | — | ConceptExample |
| `src/features/concepts/components/concept-library.tsx` | — | — | ConditionStrip, LibraryTotals, ConceptLibrary |
| `src/features/concepts/components/concept-sections.tsx` | — | — | TIER_STYLES, TierBadge, DifficultyDots, ConceptHeader, ClassificationFields, MechanicsSteps, ConditionsMatrix, MtfTable, RelatedConcepts, DomainList, ModelCard, GradingCard, SectionCard |
| `src/features/concepts/components/example-columns.tsx` | ExampleColumn | — | ExampleColumns |
| `src/features/concepts/components/example-viewer.tsx` | ExampleViewerProps | — | ExampleViewer |
| `src/features/concepts/components/journal-idea-button.tsx` | — | — | JournalIdeaButton |
| `src/features/concepts/components/library-page.tsx` | — | — | LibraryPage |
| `src/features/concepts/components/mtf-stack.tsx` | MtfStackProps | — | MtfStack |
| `src/features/concepts/components/practice-panel.tsx` | PracticePanelProps | — | PracticePanel |
| `src/features/concepts/components/setup-scorecard.tsx` | SetupScorecardProps | — | SetupScorecard |
| `src/features/concepts/components/study-guide.tsx` | — | — | StudyExamples, SmartMoneyNarrative, RealMarketWalkthrough, RiskManagementExample |
| `src/features/concepts/lib/journal-idea.ts` | IdeaRequest | — | — |
| `src/features/concepts/server.ts` | — | ConceptPageData | conceptPageData |
| `src/features/concepts/showcase.server.ts` | ConditionShowcase | — | conditionShowcase |
| `src/features/concepts/study.server.ts` | — | — | studyGuide |
| `src/features/conditions/components/condition-parameters.tsx` | — | — | ConditionParameters |
| `src/features/glossary/glossary-index.tsx` | GlossaryEntry | — | GlossaryIndex |
| `src/features/grading/components/pre-trade-checklist.tsx` | ChecklistModel, PreTradeChecklistProps | — | PreTradeChecklist |
| `src/features/journal/components/context-fields.tsx` | TagCreator | — | tagCreator, ContextFields |
| `src/features/journal/components/custom-tags-dialog.tsx` | — | — | CustomTagsDialog |
| `src/features/journal/components/editor-fields.tsx` | ChoiceOption | — | useFieldError, FieldError, FieldShell, TextField, SelectField, EditorSection |
| `src/features/journal/components/entry-drawer.tsx` | — | — | EntryDrawer |
| `src/features/journal/components/entry-editor.tsx` | — | — | EntryEditorRoute |
| `src/features/journal/components/entry-summary.tsx` | — | — | EntrySummary |
| `src/features/journal/components/image-annotator.tsx` | ImageAnnotatorProps | — | ImageAnnotator |
| `src/features/journal/components/journal-analytics.tsx` | — | — | JournalAnalytics |
| `src/features/journal/components/journal-calendar.tsx` | — | — | monthOf, shiftMonth, JournalCalendar |
| `src/features/journal/components/journal-filters.tsx` | JournalFiltersProps | — | JournalFilters |
| `src/features/journal/components/journal-import.tsx` | — | — | JournalImport |
| `src/features/journal/components/journal-list.tsx` | JournalListProps | — | JournalList |
| `src/features/journal/components/journal-page.tsx` | — | — | JournalPage |
| `src/features/journal/components/journal-print.tsx` | — | — | MAX_PRINT, JournalPrint |
| `src/features/journal/components/journal-review.tsx` | — | — | JournalReviewRoute |
| `src/features/journal/components/journal-reviews.tsx` | — | — | JournalReviews |
| `src/features/journal/components/markdown-view.tsx` | — | — | MarkdownView |
| `src/features/journal/components/notes-editor.tsx` | NotesEditorProps | — | NotesEditor |
| `src/features/journal/components/plan-fields.tsx` | — | — | PlanFields |
| `src/features/journal/components/psychology-fields.tsx` | — | — | PsychologyFields, ReviewFields |
| `src/features/journal/components/screenshot-gallery.tsx` | ScreenshotGalleryProps | — | MAX_SCREENSHOTS, ScreenshotGallery |
| `src/features/journal/components/tag-picker-list.tsx` | — | — | TagPickerList |
| `src/features/journal/components/tag-picker.tsx` | PickerOption, TagPickerProps | — | TagPicker |
| `src/features/journal/components/trade-fields.tsx` | — | — | TradeFields, OutcomeSummary |
| `src/features/journal/hooks/use-journal.ts` | JournalProfile, PlaybookVersionOption | JournalStatus | useJournalProfile, useJournalEntries, useCustomTags, useTaxonomy, usePlaybookVersions |
| `src/features/journal/lib/checklist.ts` | — | — | rubricGrade, checklistIds, prunedChecklist |
| `src/features/journal/lib/display.ts` | — | Tone | TONE_TEXT, entryTitle, entryWhen, entryDate, resultTone, entryResult, entryMoney, entryFillText |
| `src/features/journal/lib/export.ts` | ExportOptions | — | downloadCsv |
| `src/features/journal/lib/form-schema.ts` | — | — | entryFormSchema |
| `src/features/journal/lib/form.ts` | — | FillValues, EntryFormValues | MAX_NOTES, MAX_FILLS, MAX_TARGETS, MAX_RULE_BREAKS, readField, toLocalInput, fromLocalInput, formFills, validateEntryForm, entryToForm, formToEntry, formRuleInput |
| `src/features/journal/lib/import.ts` | CheckedImport | — | TradeImportError |
| `src/features/journal/lib/labels.ts` | — | — | STATUS_LABELS, REVIEW_STATUS_LABELS, STOP_PLACEMENT_LABELS, ENTRY_TIMING_LABELS, OUTCOME_LABELS, WINDOW_LABELS, CONFIDENCE_LABELS, SOURCE_LABELS |
| `src/features/journal/lib/mappings.ts` | — | — | MAX_MAPPINGS, mappingsKey, bestMapping |
| `src/features/journal/lib/reviews.ts` | — | — | MAX_REVIEW |
| `src/features/journal/lib/storage.ts` | MediaItem, SaveRequest | — | — |
| `src/features/journal/lib/tags.ts` | — | — | tagsKey, readCustomTags |
| `src/features/journal/lib/url.ts` | JournalQueryState | — | startOfDay, readJournalQuery, journalQuery, compactQuery |
| `src/features/journal/server.ts` | — | — | journalPageData |
| `src/features/journal/types.ts` | JournalConceptOption, JournalPageData | JournalView | JOURNAL_VIEWS |
| `src/features/lab/components/classify-round.tsx` | — | — | ClassifyRound |
| `src/features/lab/components/draw-round.tsx` | — | — | DrawRound |
| `src/features/lab/components/grade-round.tsx` | — | — | GradeRound |
| `src/features/lab/components/lab-cards.tsx` | — | — | LabCards, ConceptLabLinks |
| `src/features/lab/components/lab-history.tsx` | — | — | LabHistory |
| `src/features/lab/components/lab-icon.tsx` | — | — | LabIcon |
| `src/features/lab/components/lab-player.tsx` | — | — | LabPlayerRoute |
| `src/features/lab/components/lab-round.tsx` | LabRoundProps | — | LabRound |
| `src/features/lab/components/lab-setup.tsx` | — | — | LabSetup |
| `src/features/lab/components/map-round.tsx` | — | — | MapRound |
| `src/features/lab/components/plan-round.tsx` | — | — | PlanRound |
| `src/features/lab/components/round-parts.tsx` | RoundProps | — | WORK_LAYERS, REVEAL_LAYERS, RoundChart, RoundLayout, ReplayControls, RoundResult, SubmitButton |
| `src/features/lab/components/run-review.tsx` | — | — | RunReviewRoute |
| `src/features/lab/components/run-rounds.tsx` | — | — | scoreTone, RoundList |
| `src/features/lab/components/run-summary.tsx` | — | — | verdict, RunSummary |
| `src/features/lab/hooks/use-lab-catalog.ts` | — | CatalogState | useLabCatalog |
| `src/features/lab/hooks/use-prepared-round.ts` | — | RoundState | usePreparedRound |
| `src/features/lab/hooks/use-replay.ts` | Replay | — | useReplay |
| `src/features/lab/lib/format.ts` | — | — | CLASS_OPTIONS, parsePrice, roundPrice, nyTime, chartLabel, poolText, classDefinitions |
| `src/features/lab/lib/rounds.ts` | LabCatalog, PreparedRound | Generate | MAX_ATTEMPTS, labCatalog, runConcepts |
| `src/features/lab/lib/settings.ts` | — | DraftSettings | DEFAULT_LEVEL, DEFAULT_ROUNDS, scopeToParam, scopeFromParam, settingsToQuery, settingsFromQuery, newSeed |
| `src/features/lab/lib/storage.ts` | — | — | PASS_SCORE, LabRunConflictError, loadRun, sameSettings, logRound, roundTruth, runScore |
| `src/features/lab/server.ts` | — | — | labPageData, labConceptOptions |
| `src/features/lab/types.ts` | LabGuide, LabLevelInfo, LabConceptOption, LabPageData | — | — |
| `src/features/learn/components/lesson-checkpoint.tsx` | LessonCheckpointProps | — | LessonCheckpoint |
| `src/features/learn/components/lesson-progress.tsx` | LessonLink | — | useTrackProgress, LessonList, LessonCount, LessonTracker |
| `src/features/learn/components/module-assessment.tsx` | — | — | ModuleAssessment |
| `src/features/learn/components/walkthrough.tsx` | — | — | AcademyWalkthrough |
| `src/features/learn/server.ts` | — | — | trackView, moduleViewOf |
| `src/features/learn/types.ts` | LessonListItem, ModuleView, TrackView | — | — |
| `src/features/playbooks/components/builder-panels.tsx` | — | — | exampleHref, ChecklistEditor, ExamplesEditor, ValidationPanel, VersionHistory |
| `src/features/playbooks/components/builder-sections.tsx` | — | — | PLAYBOOK_INSTRUMENTS, BuilderSection, SectionIssues, MetaFields, EntryFields, RiskFields, TargetsFields, ManagementFields |
| `src/features/playbooks/components/playbook-builder.tsx` | — | — | AUTOSAVE_MS, PlaybookBuilderRoute |
| `src/features/playbooks/components/playbook-document.tsx` | — | — | PlaybookRules, PlaybookChecklist, PlaybookExamples |
| `src/features/playbooks/components/playbook-print.tsx` | — | — | PlaybookPrint |
| `src/features/playbooks/components/playbook-view.tsx` | — | — | PlaybookViewRoute |
| `src/features/playbooks/components/playbooks-page.tsx` | — | — | PlaybooksPage |
| `src/features/playbooks/components/rule-tree-editor.tsx` | ConceptChoice | — | RuleTreeEditor, RuleSummary |
| `src/features/playbooks/components/scan-panel.tsx` | — | — | scanExample, ScanPanel |
| `src/features/playbooks/components/stats-table.tsx` | — | — | SOURCE_LABELS, rateText, StatsBySource |
| `src/features/playbooks/hooks/use-playbooks.ts` | PlaybookProfile | PlaybookProfileStatus | usePlaybookProfile, usePlaybookList, usePlaybookRecord, usePlaybookVersions, useLinkedEntries, useScans, useJournalEntries, useVersionStats |
| `src/features/playbooks/lib/exchange.ts` | — | — | MAX_PLAYBOOK_FILE_BYTES, PlaybookFileError, exportPlaybook |
| `src/features/playbooks/lib/scan.ts` | ScanOptions, ScanProgress | — | ScanStopped |
| `src/features/playbooks/lib/scans.ts` | — | — | scanKey, readScan |
| `src/features/playbooks/lib/storage.ts` | — | — | discardDraft, setArchived, duplicatePlaybook, deletePlaybook, VersionBlocked, templateDefinition, saveDraft |
| `src/features/playbooks/server.ts` | — | — | playbooksPageData |
| `src/features/playbooks/types.ts` | PlaybookConceptOption, PlaybooksPageData | — | — |
| `src/features/practice/components/deck-list.tsx` | — | — | DeckList |
| `src/features/practice/components/drill-launch.tsx` | — | — | DrillLaunch |
| `src/features/practice/components/drill-list.tsx` | — | — | DrillList |
| `src/features/practice/components/quiz-builder.tsx` | — | — | QuizBuilder |
| `src/features/practice/components/quiz-play.tsx` | — | — | QuizPlay |
| `src/features/practice/components/quiz-result.tsx` | — | — | QuizResult |
| `src/features/practice/components/review-session.tsx` | — | — | ReviewSession |
| `src/features/practice/lib/dates.ts` | — | — | todayKey, startOfToday |
| `src/features/practice/lib/decks.ts` | DeckCard | — | libraryDeckId, deckScope, deckCards, schedulableCards |
| `src/features/practice/lib/drills.ts` | Drill | — | DRILLS, drillById, drillQuery, runMatchesDrill |
| `src/features/practice/server.ts` | — | — | practicePageData |
| `src/features/practice/types.ts` | PracticePageData | — | — |
| `src/features/progress/components/achievements-view.tsx` | — | — | AchievementsView |
| `src/features/progress/components/activity-view.tsx` | — | — | GOAL_CHOICES, ActivityView |
| `src/features/progress/components/charts.tsx` | RadarAxis, BarRow, DayBar | — | STATUS_TONES, STATUS_LABELS, RadarChart, BarList, LevelBar, DayBars, StreakHeatmap, ConfusionTable |
| `src/features/progress/components/goal-ring.tsx` | — | — | GoalRing |
| `src/features/progress/components/journal-view.tsx` | — | — | JournalView |
| `src/features/progress/components/mastery-view.tsx` | — | — | MasteryView |
| `src/features/progress/components/overview.tsx` | — | — | ProgressOverview |
| `src/features/progress/components/parts.tsx` | — | — | Section, LevelBadge, AchievementBadge, Change, Figure, EmptyNote |
| `src/features/progress/components/practice-view.tsx` | — | — | PracticeView |
| `src/features/progress/components/profile-overview.tsx` | — | — | ProfileOverview |
| `src/features/progress/components/progress-page.tsx` | — | — | ProgressPage |
| `src/features/progress/components/recognition-view.tsx` | — | — | RecognitionView |
| `src/features/progress/components/simulator-view.tsx` | — | — | SimulatorView |
| `src/features/progress/components/today-loader.tsx` | — | — | TodayLoader |
| `src/features/progress/components/today-panel.tsx` | — | — | TodayPanel |
| `src/features/progress/hooks/use-progress-profile.ts` | — | — | useProgressProfile |
| `src/features/progress/hooks/use-progress.ts` | — | — | useProgressSources, useProgressConcepts, useProgressModel |
| `src/features/progress/hooks/use-snapshot.ts` | ProgressSummary | — | useProgressSummary |
| `src/features/progress/labels.ts` | — | — | VIEW_LABELS, AREA_LABELS, AREA_TONES, LEVEL_TONES, CATEGORY_LABELS, TIER_LABELS, TIER_TONES, SIM_MODE_LABELS, QUESTION_TYPE_LABELS, WEAK_SPOT_TEXT, MASTERY_LEVEL_LABELS, MASTERY_LEVEL_HINTS, formatMinutes |
| `src/features/progress/lib/model.ts` | — | — | progressModel |
| `src/features/progress/server.ts` | — | — | progressPageData |
| `src/features/progress/types.ts` | ProgressConceptRow, ProgressPageData, ProgressProfile, ProgressModel | ProgressView | PROGRESS_VIEWS |
| `src/features/search/components/search-page.tsx` | — | — | SearchPage |
| `src/features/search/server.ts` | — | — | searchPageData |
| `src/features/settings/components/data-management.tsx` | — | — | DataManagement |
| `src/features/settings/components/preferences-form.tsx` | — | — | PreferencesForm |
| `src/features/simulator/components/account-panel.tsx` | — | — | AccountPanel |
| `src/features/simulator/components/challenge-badge.tsx` | — | — | ChallengeBadge |
| `src/features/simulator/components/clock-bar.tsx` | — | — | ClockBar |
| `src/features/simulator/components/dataset-import.tsx` | — | — | DatasetImport |
| `src/features/simulator/components/dataset-panel.tsx` | — | — | DatasetPanel |
| `src/features/simulator/components/debrief-view.tsx` | — | — | DebriefRoute |
| `src/features/simulator/components/missing-session.tsx` | — | — | MissingSession |
| `src/features/simulator/components/order-ticket.tsx` | — | — | OrderTicket |
| `src/features/simulator/components/playbook-gate.tsx` | — | — | PlaybookGate |
| `src/features/simulator/components/position-panel.tsx` | — | — | PositionPanel |
| `src/features/simulator/components/replay-home.tsx` | — | — | ReplayHome |
| `src/features/simulator/components/session-list.tsx` | — | — | SessionList |
| `src/features/simulator/components/session-log.tsx` | — | — | SessionLog |
| `src/features/simulator/components/session-overlays.tsx` | — | — | GuidedCard, BreakCard, EndedCard |
| `src/features/simulator/components/session-setup.tsx` | — | — | SessionSetup |
| `src/features/simulator/components/session-workspace.tsx` | — | — | SessionWorkspaceRoute |
| `src/features/simulator/components/sim-chart.tsx` | PickTarget | — | SimChart |
| `src/features/simulator/components/simulator-home.tsx` | — | — | SimulatorHome |
| `src/features/simulator/components/trade-review.tsx` | — | — | TradeReview, SetupChart |
| `src/features/simulator/hooks/use-datasets.ts` | DatasetsState | — | useDatasets |
| `src/features/simulator/hooks/use-debrief-journal.ts` | DebriefJournal | — | useDebriefJournal |
| `src/features/simulator/hooks/use-debrief.ts` | — | DebriefState | useDebrief |
| `src/features/simulator/hooks/use-session-controller.ts` | — | — | useSessionController |
| `src/features/simulator/hooks/use-session-playbook.ts` | — | SessionPlaybook | useSessionPlaybook |
| `src/features/simulator/hooks/use-sessions.ts` | SessionsState | — | useSessions, useSessionPlaybooks |
| `src/features/simulator/lib/chart.ts` | — | — | ORDER_TYPE_LABELS, orderName, sessionMarks, fillMarkers |
| `src/features/simulator/lib/controller.ts` | GuidedStep, MarketBreak, TradeNotice, ControllerView, MarketLoader, ControllerDeps | ControllerStatus | SessionController, libraryLoader |
| `src/features/simulator/lib/datasets.ts` | — | — | listDatasets, deleteDataset |
| `src/features/simulator/lib/debrief.ts` | LoadedDebrief | — | DebriefError |
| `src/features/simulator/lib/format.ts` | — | — | formatMoney, formatBalance, formatQuantity, clockTime, clockLabel |
| `src/features/simulator/lib/gate.ts` | GateState | — | EMPTY_GATE, followedPlan, gateRefusal, checkOfTrade |
| `src/features/simulator/lib/import.ts` | DatasetDraft | — | ImportFileError, releaseImportFile |
| `src/features/simulator/lib/journal.ts` | JournalTradeInput | — | captureContext |
| `src/features/simulator/lib/markets.ts` | SimCatalog | — | MarketLoadError, sessionLibraries |
| `src/features/simulator/lib/playbook.ts` | — | — | ticketPlan, ticketEvaluation, tradeCheck |
| `src/features/simulator/lib/setup.ts` | SetupValues | SetupMode | newSeed, tradingDayOpen, tradingDayOf, buildConfig, againConfig |
| `src/features/simulator/lib/storage.ts` | StoredSession, SessionStorage | — | SessionConflictError, databaseStorage, memoryStorage, sessionStorageFor |
| `src/features/simulator/lib/ticket.ts` | TargetDraft, TicketDraft, TicketPreview | — | TARGET_SHARES, emptyDraft, draftToIntent, previewDraft, priceText |
| `src/features/simulator/server.ts` | — | — | simulatorPageData |
| `src/features/simulator/types.ts` | SimConceptOption, SimLevelInfo, SimulatorPageData | — | — |
| `src/lib/activity-areas.ts` | — | — | activityAreaOf |
| `src/lib/activity-clock.ts` | ActivityClockOptions | — | IDLE_MS, TICK_MS, FLUSH_MS, ActivityClock |
| `src/lib/broadcast.ts` | Broadcast | BroadcastMessage | createBroadcast, appBroadcast |
| `src/lib/cn.ts` | — | — | cn |
| `src/lib/debounce.ts` | Debounced | — | debounce |
| `src/lib/diagnostics.ts` | DiagnosticsLog, Logger | — | DIAGNOSTICS_CAPACITY, diagnostics, createDiagnosticsLog, logger |
| `src/lib/download.ts` | — | — | downloadBlob |
| `src/lib/event-bus.ts` | — | — | appEvents, createEventBus |
| `src/lib/events.ts` | AppEventMap, AppEvent, EventBus | AppEventName | — |
| `src/lib/format.ts` | PriceFormat | — | DISPLAY_LOCALE, formatNumber, formatCompactNumber, formatPercent, formatProbability, formatPrice, formatR, formatCurrency, formatPnl, formatBytes, formatDuration, formatRelativeTime |
| `src/lib/hooks/use-breakpoint.ts` | — | — | BREAKPOINT_QUERIES, useBreakpoint, useCoarsePointer |
| `src/lib/hooks/use-hotkeys.ts` | HotkeyBinding | — | useHotkeys |
| `src/lib/hooks/use-hydrated.ts` | — | — | useHydrated |
| `src/lib/hooks/use-idle.ts` | — | — | useIdle |
| `src/lib/hooks/use-media-query.ts` | — | — | useMediaQuery |
| `src/lib/hooks/use-now.ts` | — | — | useNow |
| `src/lib/hooks/use-online-status.ts` | — | — | useOnlineStatus |
| `src/lib/hooks/use-query-sync.ts` | — | — | useQuerySync, queryList |
| `src/lib/hotkeys.ts` | KeyCombo, ParsedHotkey, KeyEventLike | — | SEQUENCE_TIMEOUT_MS, parseHotkey, matchesCombo, displayKeys, createSequenceMatcher |
| `src/lib/idle.ts` | — | — | whenIdle |
| `src/lib/ids.ts` | — | — | newId, isUuid, compositeId, parseCompositeId |
| `src/lib/images.ts` | PreparedImage | — | MAX_IMAGE_SIDE, MAX_IMAGE_BYTES, THUMBNAIL_SIDE, IMAGE_TYPES, ImageError, makeCanvas, encodeCanvas, fit, pastedImage, blobToDataUrl |
| `src/lib/journal-capture.ts` | — | CapturedPicture | — |
| `src/lib/markdown.ts` | — | — | safeHref, parseInline, parseMarkdown, markdownToText |
| `src/lib/math.ts` | — | — | clamp, decimalsOf, roundToTick, roundTo, sum |
| `src/lib/platform.ts` | — | — | isBrowser, isStandalone, isApplePlatform, isIosSafari, prefersReducedMotion, isEditableTarget |
| `src/lib/practice-content.ts` | — | PracticeScope | scopeFromParam, scopeConcepts, scopeLibraries, scopeTitle, mergedMarkdown, seedFromText |
| `src/lib/progress-log.ts` | LessonProgressInput, PracticeAnswerInput, CardReviewInput | — | practiceQuizId, instanceOf |
| `src/lib/progress-record.ts` | ProgressContext | — | whenProfileReady, recordConceptView, recordLessonProgress, recordPracticeAnswer, recordQuizFinish, recordCardReview |
| `src/lib/progress-sources.ts` | LoadedProgress | — | — |
| `src/lib/progress-tracker.ts` | TrackerResult | — | — |
| `src/lib/stable-keys.ts` | — | — | stableKey, carryKeys, carryTreeKeys |
| `src/lib/storage-keys.ts` | — | — | LOCAL_KEYS, KV_KEYS, BROADCAST_CHANNEL |
| `src/lib/strings.ts` | — | — | humanizeId, pluralize, truncate, initials, normalizeWhitespace |
| `src/lib/text-match.ts` | MatchCandidate, ScoredMatch | — | normalizeForMatch, matchWords, matchScore, scoreMatches, rankMatches |
| `src/lib/theme/color.ts` | Rgba | — | oklchToRgb, parseOklch, rgbaToCss, toCanvasColor |
| `src/lib/theme/display.ts` | DisplayMirror | ResolvedTheme, MotionPreference | DEFAULT_DISPLAY, THEME_COLORS, resolveTheme, systemPrefersDark, readDisplayMirror, writeDisplayMirror, applyTheme, applyMotion, applySidebar |
| `src/lib/theme/theme-script.ts` | — | — | THEME_SCRIPT |
| `src/lib/time.ts` | — | — | DAY_MS, FALLBACK_TIME_ZONE, now, systemTimeZone, isValidTimeZone, supportedTimeZones, formatInZone, dayKey, startOfDayInZone, addDaysInZone, previousDayKey, dayStreak, toIsoDateTime |
| `src/lib/types.ts` | StorageStatus, DiagnosticsEntry, UrlCodec | DiagnosticsLevel | — |
| `src/lib/url-codec.ts` | — | — | chartContextCodec, createUrlCodec |
| `src/schemas/artifact.ts` | — | ParsedArtifactPackage | ArtifactDocumentSchema, ArtifactPackageSchema |
| `src/schemas/assert.ts` | — | Same, Assert | — |
| `src/schemas/backup.ts` | — | — | BackupManifestSchema |
| `src/schemas/chart-context.ts` | — | — | ChartContextParamsSchema, ChartContextSchema |
| `src/schemas/content/concept.ts` | — | — | ConceptFileSchema, ConceptBodySchema, ConceptConditionsFileSchema, ConceptExamplesFileSchema |
| `src/schemas/content/curriculum.ts` | — | — | DomainSchema, TrackSchema, ModuleSchema, LessonFrontMatterSchema |
| `src/schemas/content/defaults.ts` | — | LibraryDefaults | LibraryDefaultsSchema |
| `src/schemas/content/directives.ts` | — | — | DIRECTIVE_ATTRIBUTE_SCHEMAS |
| `src/schemas/content/flashcards.ts` | — | — | FlashcardItemSchema, FlashcardsFileSchema |
| `src/schemas/content/grading.ts` | — | GradingRubricFile | GradingRubricFileSchema |
| `src/schemas/content/index.ts` | — | — | CONTENT_FILE_SCHEMAS, MARKDOWN_PART_SCHEMAS |
| `src/schemas/content/lab.ts` | — | LabsFile | LabsFileSchema |
| `src/schemas/content/questions.ts` | — | — | QuestionItemSchema, QuestionTemplateSchema, QuestionsFileSchema, QuizDefinitionSchema, DrillDefinitionSchema, AssessmentDefinitionSchema |
| `src/schemas/content/reference.ts` | — | — | GlossaryFileSchema, MarketConditionDefinitionSchema, ArchetypeDefinitionSchema, ComparisonMatrixFileSchema, FeatureConditionSchema, PlaybookRuleSchema, PlaybookDefinitionSchema, PlaybookTemplateSchema |
| `src/schemas/content/rulebook.ts` | — | — | RulebookSchema |
| `src/schemas/content/scenario.ts` | — | — | RegimeSchema, EventAnchorSchema, EngineeredEventSpecSchema, NewsEventSpecSchema, ScenarioRecipeSchema, ConditionOverlaySchema, ArchetypeModifierSchema |
| `src/schemas/content/shared.ts` | — | — | OutcomeConditionSchema, EvidenceBindingSchema, ComparisonOverrideSchema, ComparisonMatrixSchema, UnlockRuleSchema, QuizBlueprintSchema, DeckSettingsSchema |
| `src/schemas/csv-mapping.ts` | — | — | JournalCsvMappingSchema, MarketDataCsvMappingSchema |
| `src/schemas/playbook.ts` | — | — | PlaybookExportSchema |
| `src/schemas/primitives.ts` | — | — | IdSchema, SlugSchema, MarkdownSchema, IsoDateSchema, UuidSchema, FractionSchema, PercentSchema, PositiveIntSchema, NonNegativeIntSchema, SemverSchema, NumericRangeSchema, DifficultySchema, TimeframeIdSchema, DomainIdSchema, ConceptFamilySchema, MarketConditionSchema, ExampleArchetypeSchema, LiquidityClassSchema, BaseLiquidityClassSchema, InstitutionalIntentSchema, ReliabilityTierSchema, ComparisonPairIdSchema, ComparisonDimensionSchema, MtfRelationshipSchema, LiquiditySideSchema, LiquidityTierSchema, PdZoneSchema, ContentStatusSchema, OverlayLayerIdSchema, LiquidityPoolTypeSchema, PdArrayTypeSchema, AnnotationKindSchema, NewsImpactSchema, AssetClassSchema, MarkerShapeSchema, VerticalDirectionSchema, ClockTimeSchema, ChartPointSchema, GeometrySchema, ScenarioRefSchema, booleanTreeSchema, csvListSchema |
| `src/stores/create-scoped-store.tsx` | ScopedStore | — | createScopedStore |
| `src/stores/kv-storage.ts` | — | — | kvStateStorage |
| `src/stores/profile-store.ts` | — | — | useProfileStore, resetProfileStoreForTests |
| `src/stores/settings-store.ts` | — | — | UNKNOWN_STORAGE, useSettingsStore |
| `src/stores/types.ts` | PersistedSliceMeta, UiState, UiActions, ProfileState, ProfileActions, SettingsState, SettingsActions, WorkersState, WorkersActions | Store, MotionOverride, UiStore, ProfileSummary, ProfileStore, SettingsStore, WorkersStore | — |
| `src/stores/ui-store.ts` | — | — | useUiStore, syncUiFromMirror |
| `src/stores/workers-store.ts` | — | — | useWorkersStore |
| `src/workers/contracts.ts` | ScenarioWorkerApi, AnalysisRequest, AnalysisResult, AnalysisWorkerApi, SearchWorkerApi, WorkerTask | WorkerName, ProgressCallback | WORKER_NAMES |
| `src/workers/import-client.ts` | CheckedBars | — | releaseCsvFile |
| `src/workers/import-protocol.ts` | CsvPreview | CsvTarget, ImportRequest, ImportResponse | PREVIEW_ROWS, previewOf |
| `src/workers/scenario-client.ts` | ScenarioWorkerStatus | — | onScenarioWorkerStatus, generateScenarioOnce, requestScenario |
| `src/workers/scenario-worker.ts` | WorkerRequest | WorkerResponse | — |
