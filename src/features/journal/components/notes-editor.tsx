'use client';

/**
 * Markdown notes: a text area with a preview (Blueprint §15.2 media and notes). The preview renders the safe subset
 * the journal supports, with the library's typography.
 */

import dynamic from 'next/dynamic';
import { useId, useState, type ReactNode } from 'react';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/cn';

// The preview's renderer loads when the preview is first shown.
const MarkdownView = dynamic(() => import('./markdown-view').then((module) => module.MarkdownView), {
  ssr: false,
  loading: () => <p className="text-sm text-muted-foreground">Loading the preview…</p>,
});

export interface NotesEditorProps {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  rows?: number;
  placeholder?: string;
  maxLength?: number;
  describedBy?: string;
  invalid?: boolean;
  /** Extra buttons beside the write/preview switch (a template, say). */
  actions?: ReactNode;
}

export function NotesEditor({
  id,
  label,
  value,
  onChange,
  onBlur,
  rows = 6,
  placeholder,
  maxLength,
  describedBy,
  invalid,
  actions,
}: NotesEditorProps) {
  const [preview, setPreview] = useState(false);
  const fallbackId = useId();
  const fieldId = id ?? fallbackId;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label={`${label}: write or preview`}
          className="inline-flex rounded-md border p-0.5 text-xs"
        >
          {(['Write', 'Preview'] as const).map((mode) => {
            const active = (mode === 'Preview') === preview;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={active}
                className={cn('rounded px-2 py-1', active ? 'bg-accent font-medium' : 'text-muted-foreground')}
                onClick={() => setPreview(mode === 'Preview')}
              >
                {mode}
              </button>
            );
          })}
        </div>
        {actions}
      </div>
      {preview ? (
        <div className="min-h-24 rounded-md border p-3" aria-label={`${label}, preview`}>
          <MarkdownView source={value} empty={<p className="text-sm text-muted-foreground">Nothing written yet.</p>} />
        </div>
      ) : (
        <Textarea
          id={fieldId}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          rows={rows}
          placeholder={placeholder}
          maxLength={maxLength}
          aria-label={label}
          aria-describedby={describedBy}
          aria-invalid={invalid ? true : undefined}
          className="font-mono text-sm"
        />
      )}
    </div>
  );
}
