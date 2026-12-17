'use client';

/**
 * The trader's own tags (Blueprint §15.1 taxonomy): every custom setup, confluence, mistake and emotion, with a way to
 * add one and to remove one. Entries keep a removed tag's id, shown as its text, until they are edited.
 */

import { useState } from 'react';
import { toast } from 'sonner';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { dbErrorMessage, toDbError } from '@/db/errors';
import {
  makeCustomTag,
  TAG_CATEGORIES,
  TAG_CATEGORY_LABELS,
  type TagCategory,
  type Taxonomy,
} from '@/engines/journal/taxonomy';
import { addCustomTag, removeCustomTag } from '../lib/tags';

export function CustomTagsDialog({
  open,
  onOpenChange,
  profileId,
  taxonomy,
  usage,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: string;
  taxonomy: Taxonomy;
  /** How many entries use each tag id. */
  usage: ReadonlyMap<string, number>;
}) {
  const [category, setCategory] = useState<TagCategory>('setup');
  const [label, setLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const custom = TAG_CATEGORIES.flatMap((item) => taxonomy.byCategory[item].filter((tag) => !tag.system));

  const add = async () => {
    const made = makeCustomTag(taxonomy, category, label);
    if (!made.ok) {
      setError(made.reason);
      return;
    }
    try {
      await addCustomTag(profileId, made.tag);
      setLabel('');
      setError(null);
    } catch (cause) {
      setError(dbErrorMessage(toDbError(cause).code));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Your tags</DialogTitle>
          <DialogDescription>
            Tags of your own beside the academy’s: setups, confluences, mistakes and emotions. They can be added from
            any tag list in an entry too.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void add();
          }}
        >
          <div className="flex flex-col gap-1">
            <Label htmlFor="custom-tag-category">Kind</Label>
            <Select value={category} onValueChange={(value) => setCategory(value as TagCategory)}>
              <SelectTrigger id="custom-tag-category" className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TAG_CATEGORIES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {TAG_CATEGORY_LABELS[item]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex min-w-40 flex-1 flex-col gap-1">
            <Label htmlFor="custom-tag-label">Name</Label>
            <Input
              id="custom-tag-label"
              value={label}
              maxLength={40}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="e.g. London fakeout"
            />
          </div>
          <Button type="submit" disabled={!label.trim()}>
            <Plus aria-hidden />
            Add
          </Button>
        </form>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {custom.length === 0 ? (
          <p className="text-sm text-muted-foreground">No tags of your own yet.</p>
        ) : (
          <ul className="flex flex-col divide-y rounded-lg border" aria-label="Your tags">
            {custom.map((tag) => (
              <li key={tag.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span>
                  {tag.label}
                  <span className="text-muted-foreground">
                    {' '}
                    · {TAG_CATEGORY_LABELS[tag.category].toLowerCase()} · {usage.get(tag.id) ?? 0}{' '}
                    {(usage.get(tag.id) ?? 0) === 1 ? 'entry' : 'entries'}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove the tag ${tag.label}`}
                  onClick={async () => {
                    try {
                      await removeCustomTag(profileId, tag.id);
                      toast.success(`“${tag.label}” removed from your tags`);
                    } catch (cause) {
                      toast.error(dbErrorMessage(toDbError(cause).code));
                    }
                  }}
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
