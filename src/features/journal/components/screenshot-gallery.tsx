'use client';

/**
 * An entry's screenshots (Blueprint §5 ScreenshotGallery): add from files, the clipboard or by dropping them, caption,
 * mark up, reorder and remove. Changes stay in the editor until the entry is saved; stored pictures load their
 * thumbnails from the database, and the full picture only when opened.
 */

import { useEffect, useId, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import { ArrowLeft, ArrowRight, ImagePlus, PenLine, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getRepositories } from '@/db/client';
import type { AttachmentId } from '@/engines/core';
import { ImageError, pastedImage, prepareImage, type PreparedImage } from '@/lib/images';
import { newId } from '@/lib/ids';
import type { MediaItem } from '../lib/storage';
import { ImageAnnotator } from './image-annotator';

export const MAX_SCREENSHOTS = 12;

/** Object URLs for the thumbnails of the items, revoked when they go. */
function useThumbnails(items: readonly MediaItem[]): Record<AttachmentId, string> {
  const [urls, setUrls] = useState<Record<AttachmentId, string>>({});
  const madeRef = useRef(new Map<AttachmentId, string>());
  useEffect(() => {
    const made = madeRef;
    let cancelled = false;
    const wanted = new Set(items.map((item) => item.id));
    for (const [id, url] of made.current)
      if (!wanted.has(id)) {
        URL.revokeObjectURL(url);
        made.current.delete(id);
      }
    void (async () => {
      const missing = items.filter((item) => !made.current.has(item.id));
      const stored = await getRepositories()
        .attachments.many(missing.filter((item) => !item.pending).map((item) => item.id))
        .catch(() => []);
      if (cancelled) return;
      const byId = new Map(stored.map((record) => [record.id, record] as const));
      for (const item of missing) {
        const blob = item.pending?.thumbnail ?? byId.get(item.id)?.thumbnail ?? byId.get(item.id)?.blob;
        if (blob) made.current.set(item.id, URL.createObjectURL(blob));
      }
      setUrls(Object.fromEntries(made.current));
    })();
    return () => {
      cancelled = true;
    };
  }, [items]);
  useEffect(() => {
    const made = madeRef.current;
    return () => {
      for (const url of made.values()) URL.revokeObjectURL(url);
      made.clear();
    };
  }, []);
  return urls;
}

/** The full picture of an item, as a blob. */
async function fullPicture(item: MediaItem): Promise<Blob | null> {
  if (item.pending) return item.pending.blob;
  const record = await getRepositories().attachments.get(item.id);
  return record?.blob ?? null;
}

const toItem = (image: PreparedImage, caption = ''): MediaItem => ({
  id: newId(),
  caption,
  width: image.width,
  height: image.height,
  mime: image.mime,
  pending: { blob: image.blob, thumbnail: image.thumbnail, bytes: image.blob.size },
});

export interface ScreenshotGalleryProps {
  items: MediaItem[];
  onChange: (items: MediaItem[]) => void;
}

export function ScreenshotGallery({ items, onChange }: ScreenshotGalleryProps) {
  const inputId = useId();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const thumbnails = useThumbnails(items);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<AttachmentId | null>(null);
  const [fullUrl, setFullUrl] = useState<string | null>(null);
  const [annotating, setAnnotating] = useState<{ id: AttachmentId; blob: Blob } | null>(null);
  const open = items.find((item) => item.id === openId) ?? null;
  const index = open ? items.indexOf(open) : -1;

  useEffect(() => {
    if (!open) return;
    let url: string | null = null;
    let cancelled = false;
    void fullPicture(open).then((blob) => {
      if (cancelled || !blob) return;
      url = URL.createObjectURL(blob);
      setFullUrl(url);
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
      setFullUrl(null);
    };
  }, [open]);

  const add = async (files: readonly File[]) => {
    const room = MAX_SCREENSHOTS - items.length;
    if (room <= 0) {
      setError(`An entry keeps up to ${MAX_SCREENSHOTS} screenshots.`);
      return;
    }
    setBusy(true);
    setError(null);
    const added: MediaItem[] = [];
    for (const file of files.slice(0, room)) {
      try {
        added.push(toItem(await prepareImage(file)));
      } catch (cause) {
        setError(cause instanceof ImageError ? cause.message : 'A picture could not be added.');
      }
    }
    if (files.length > room) setError(`Only ${room} more ${room === 1 ? 'screenshot fits' : 'screenshots fit'}.`);
    onChange([...items, ...added]);
    setBusy(false);
  };

  const onPaste = (event: ClipboardEvent<HTMLDivElement>) => {
    const file = pastedImage(event);
    if (!file) return;
    event.preventDefault();
    void add([file]);
  };
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    const files = Array.from(event.dataTransfer.files).filter((file) => file.type.startsWith('image/'));
    if (files.length === 0) return;
    event.preventDefault();
    void add(files);
  };
  const update = (id: AttachmentId, patch: Partial<MediaItem>) =>
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  const move = (id: AttachmentId, step: -1 | 1) => {
    const from = items.findIndex((item) => item.id === id);
    const to = from + step;
    if (from < 0 || to < 0 || to >= items.length) return;
    const next = [...items];
    [next[from], next[to]] = [next[to]!, next[from]!];
    onChange(next);
  };
  const remove = (id: AttachmentId) => {
    onChange(items.filter((item) => item.id !== id));
    setOpenId(null);
  };

  return (
    <div
      className="flex flex-col gap-3 rounded-lg border border-dashed p-3"
      onPaste={onPaste}
      onDragOver={(event) => event.preventDefault()}
      onDrop={onDrop}
    >
      {items.length > 0 ? (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4" aria-label="Screenshots">
          {items.map((item, position) => (
            <li key={item.id} className="flex flex-col gap-1">
              <button
                type="button"
                className="aspect-video overflow-hidden rounded-md border bg-muted"
                onClick={() => setOpenId(item.id)}
                aria-label={`Open screenshot ${position + 1}${item.caption ? `: ${item.caption}` : ''}`}
              >
                {thumbnails[item.id] ? (
                  // eslint-disable-next-line @next/next/no-img-element -- local object URL
                  <img src={thumbnails[item.id]} alt="" className="size-full object-cover" />
                ) : null}
              </button>
              <p className="truncate text-xs text-muted-foreground">
                {item.caption || `Screenshot ${position + 1}`}
                {item.pending && <span className="text-primary"> · not saved yet</span>}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Add the chart as you saw it: choose a picture, paste one here, or drop it on this box.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy || items.length >= MAX_SCREENSHOTS}
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlus aria-hidden />
          {busy ? 'Adding…' : 'Add screenshots'}
        </Button>
        <input
          ref={fileRef}
          id={inputId}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          tabIndex={-1}
          aria-label="Screenshot files"
          className="sr-only"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = '';
            if (files.length > 0) void add(files);
          }}
        />
        <span className="text-xs text-muted-foreground">
          {items.length} of {MAX_SCREENSHOTS}
        </span>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <Dialog open={open !== null} onOpenChange={(next) => !next && setOpenId(null)}>
        <DialogContent className="max-h-[95dvh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Screenshot {index + 1}</DialogTitle>
            <DialogDescription>
              Caption it, mark it up, move it or remove it. Changes are kept when you save the entry.
            </DialogDescription>
          </DialogHeader>
          {fullUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- local object URL
            <img
              src={fullUrl}
              alt={open?.caption.trim() ? open.caption : `Screenshot ${index + 1}`}
              className="h-auto w-full rounded-md border"
            />
          ) : (
            <div className="aspect-video w-full animate-pulse rounded-md bg-muted" />
          )}
          {open && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${inputId}-caption`}>Caption</Label>
              <Input
                id={`${inputId}-caption`}
                value={open.caption}
                maxLength={200}
                placeholder="What the picture shows"
                onChange={(event) => update(open.id, { caption: event.target.value })}
              />
            </div>
          )}
          <DialogFooter className="flex-wrap gap-2 sm:justify-between">
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => open && move(open.id, -1)}
                disabled={index <= 0}
              >
                <ArrowLeft aria-hidden />
                Earlier
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => open && move(open.id, 1)}
                disabled={index < 0 || index >= items.length - 1}
              >
                <ArrowRight aria-hidden />
                Later
              </Button>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!open}
                onClick={async () => {
                  if (!open) return;
                  const blob = await fullPicture(open);
                  if (blob) setAnnotating({ id: open.id, blob });
                }}
              >
                <PenLine aria-hidden />
                Mark up
              </Button>
              <Button type="button" variant="destructive" size="sm" onClick={() => open && remove(open.id)}>
                <Trash2 aria-hidden />
                Remove
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ImageAnnotator
        open={annotating !== null}
        onOpenChange={(next) => !next && setAnnotating(null)}
        source={annotating?.blob ?? null}
        onSave={(image) => {
          if (!annotating) return;
          const previous = items.find((item) => item.id === annotating.id);
          // A marked-up picture replaces the original (a stored one is deleted when the entry is saved).
          const replacement = toItem(image, previous?.caption ?? '');
          onChange(items.map((item) => (item.id === annotating.id ? replacement : item)));
          setOpenId(replacement.id);
        }}
      />
    </div>
  );
}
