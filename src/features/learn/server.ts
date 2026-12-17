/** Build-time data for the curriculum pages, from the content manifest. Server only. */

import { getModule, getTrack, listLessons, listModules } from '@/content-runtime/catalog';
import type { ManifestModule } from '@/content-runtime/types';
import type { ModuleView, TrackView } from './types';

function moduleView(trackId: string, module: ManifestModule): ModuleView {
  const lessons = listLessons(trackId, module.id).map((lesson) => ({
    id: lesson.id,
    title: lesson.title,
    type: lesson.type,
    minutes: lesson.estimatedMinutes,
    order: lesson.order,
  }));
  return {
    id: module.id,
    trackId,
    title: module.title,
    summary: module.summary,
    order: module.order,
    lessons,
    minutes: lessons.reduce((sum, lesson) => sum + lesson.minutes, 0),
    assessment:
      module.conceptIds.length > 0 ? 'quiz' : lessons.some((lesson) => lesson.type === 'case-study') ? 'lab' : 'none',
  };
}

export function trackView(trackId: string): TrackView | null {
  const track = getTrack(trackId);
  if (!track) return null;
  return {
    id: track.id,
    title: track.title,
    summary: track.summary,
    level: track.level,
    order: track.order,
    hours: track.estimatedHours,
    modules: listModules(track.id).map((module) => moduleView(track.id, module)),
  };
}

export function moduleViewOf(trackId: string, moduleId: string): ModuleView | null {
  const found = getModule(trackId, moduleId);
  return found ? moduleView(trackId, found) : null;
}
