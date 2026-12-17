'use client';

/**
 * Marks up a screenshot (Blueprint §15.2 annotated screenshots): pen, arrow, box, horizontal level and text, in a few
 * colours, with undo. Saving flattens the marks into a new picture, so the annotation travels with the image into
 * exports, backups and prints.
 */

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowUpRight, Minus, PenLine, Square, Type, Undo2 } from 'lucide-react';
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
import { cn } from '@/lib/cn';
import { encodeCanvas, encodeScaled, makeCanvas, THUMBNAIL_SIDE, type PreparedImage } from '@/lib/images';

const TOOLS = [
  { id: 'pen', label: 'Pen', icon: PenLine },
  { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
  { id: 'box', label: 'Box', icon: Square },
  { id: 'level', label: 'Level', icon: Minus },
  { id: 'text', label: 'Text', icon: Type },
] as const;
type Tool = (typeof TOOLS)[number]['id'];

const COLORS = [
  { id: '#ef4444', label: 'Red' },
  { id: '#22c55e', label: 'Green' },
  { id: '#eab308', label: 'Yellow' },
  { id: '#3b82f6', label: 'Blue' },
  { id: '#ffffff', label: 'White' },
] as const;

type Point = [number, number];
interface Mark {
  tool: Tool;
  color: string;
  points: Point[];
  text?: string;
}

function drawMark(context: CanvasRenderingContext2D, mark: Mark, scale: number, width: number) {
  const line = Math.max(2, Math.round(scale * 3));
  context.strokeStyle = mark.color;
  context.fillStyle = mark.color;
  context.lineWidth = line;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  const start: Point = mark.points[0] ?? [0, 0];
  const end: Point = mark.points[mark.points.length - 1] ?? start;
  switch (mark.tool) {
    case 'pen':
      context.beginPath();
      mark.points.forEach(([x, y], index) => (index === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
      context.stroke();
      break;
    case 'box':
      context.strokeRect(start[0], start[1], end[0] - start[0], end[1] - start[1]);
      break;
    case 'level':
      context.setLineDash([line * 4, line * 2]);
      context.beginPath();
      context.moveTo(0, start[1]);
      context.lineTo(width, start[1]);
      context.stroke();
      context.setLineDash([]);
      break;
    case 'arrow': {
      const [x1, y1] = start;
      const [x2, y2] = end;
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const head = line * 5;
      context.beginPath();
      context.moveTo(x1, y1);
      context.lineTo(x2, y2);
      context.stroke();
      context.beginPath();
      context.moveTo(x2, y2);
      context.lineTo(x2 - head * Math.cos(angle - Math.PI / 7), y2 - head * Math.sin(angle - Math.PI / 7));
      context.lineTo(x2 - head * Math.cos(angle + Math.PI / 7), y2 - head * Math.sin(angle + Math.PI / 7));
      context.closePath();
      context.fill();
      break;
    }
    case 'text': {
      const size = Math.max(14, Math.round(scale * 22));
      context.font = `600 ${size}px system-ui, sans-serif`;
      context.textBaseline = 'top';
      context.lineWidth = Math.max(2, size / 6);
      context.strokeStyle = mark.color === '#ffffff' ? '#000000' : '#ffffff';
      context.strokeText(mark.text ?? '', start[0], start[1]);
      context.fillText(mark.text ?? '', start[0], start[1]);
      break;
    }
  }
}

export interface ImageAnnotatorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The picture to mark up. */
  source: Blob | null;
  onSave: (image: PreparedImage) => void;
}

export function ImageAnnotator({ open, onOpenChange, source, onSave }: ImageAnnotatorProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [draft, setDraft] = useState<Mark | null>(null);
  const [tool, setTool] = useState<Tool>('arrow');
  const [color, setColor] = useState<string>(COLORS[0].id);
  const [label, setLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !source) return;
    let cancelled = false;
    let made: ImageBitmap | null = null;
    createImageBitmap(source)
      .then((image) => {
        made = image;
        if (cancelled) image.close();
        else setBitmap(image);
      })
      .catch(() => setError('This picture could not be opened.'));
    return () => {
      cancelled = true;
      made?.close();
      setBitmap(null);
      setMarks([]);
      setDraft(null);
      setError(null);
    };
  }, [open, source]);

  const scale = bitmap ? Math.max(bitmap.width, bitmap.height) / 1000 : 1;

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !bitmap) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0);
    for (const mark of draft ? [...marks, draft] : marks) drawMark(context, mark, scale, canvas.width);
  }, [bitmap, marks, draft, scale]);

  useEffect(redraw, [redraw]);

  const pointOf = (event: ReactPointerEvent<HTMLCanvasElement>): Point => {
    const canvas = event.currentTarget;
    const box = canvas.getBoundingClientRect();
    return [
      ((event.clientX - box.left) / box.width) * canvas.width,
      ((event.clientY - box.top) / box.height) * canvas.height,
    ];
  };

  const down = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!bitmap) return;
    const point = pointOf(event);
    if (tool === 'text') {
      const text = label.trim();
      if (!text) {
        setError('Type the label first, then tap where it goes.');
        return;
      }
      setError(null);
      setMarks((current) => [...current, { tool, color, points: [point], text }]);
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraft({ tool, color, points: [point] });
  };
  const move = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!draft) return;
    const point = pointOf(event);
    setDraft((current) =>
      current
        ? { ...current, points: current.tool === 'pen' ? [...current.points, point] : [current.points[0]!, point] }
        : null,
    );
  };
  const up = () => {
    if (draft) setMarks((current) => [...current, draft]);
    setDraft(null);
  };

  const save = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !bitmap) return;
    setSaving(true);
    try {
      redraw();
      const type = source?.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
      const flat = makeCanvas(canvas.width, canvas.height);
      const context = flat.getContext('2d') as CanvasRenderingContext2D | null;
      context?.drawImage(canvas, 0, 0);
      const blob = await encodeCanvas(flat, type, 0.92);
      const thumbnail = await encodeScaled(canvas, canvas.width, canvas.height, THUMBNAIL_SIDE, 'image/jpeg', 0.8);
      onSave({ blob, thumbnail: thumbnail.blob, mime: type, width: canvas.width, height: canvas.height });
      onOpenChange(false);
    } catch {
      setError('The marked-up picture could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="max-h-[95dvh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Mark up the screenshot</DialogTitle>
          <DialogDescription>
            Draw on the chart with the pen, arrows, boxes and levels, or label it. The marks become part of the picture
            when you save.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Tool" className="flex gap-1">
            {TOOLS.map((item) => (
              <Button
                key={item.id}
                type="button"
                size="icon-sm"
                variant={tool === item.id ? 'default' : 'outline'}
                aria-pressed={tool === item.id}
                aria-label={item.label}
                title={item.label}
                onClick={() => setTool(item.id)}
              >
                <item.icon aria-hidden />
              </Button>
            ))}
          </div>
          <div role="radiogroup" aria-label="Colour" className="flex gap-1">
            {COLORS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={color === item.id}
                aria-label={item.label}
                className={cn(
                  'size-7 rounded-full border-2',
                  color === item.id ? 'border-foreground' : 'border-transparent',
                )}
                style={{ backgroundColor: item.id }}
                onClick={() => setColor(item.id)}
              />
            ))}
          </div>
          {tool === 'text' && (
            <Input
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              maxLength={60}
              placeholder="Label, then tap the picture"
              aria-label="Label text"
              className="h-8 w-56"
            />
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setMarks((current) => current.slice(0, -1))}
            disabled={marks.length === 0}
          >
            <Undo2 aria-hidden />
            Undo
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setMarks([])} disabled={marks.length === 0}>
            Clear
          </Button>
        </div>
        {bitmap ? (
          <canvas
            ref={canvasRef}
            width={bitmap.width}
            height={bitmap.height}
            className="h-auto w-full touch-none rounded-md border"
            role="img"
            aria-label={`The screenshot with ${marks.length} ${marks.length === 1 ? 'mark' : 'marks'}`}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          />
        ) : (
          <p className="text-sm text-muted-foreground">{error ?? 'Opening the picture…'}</p>
        )}
        {error && bitmap && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void save()} disabled={!bitmap || saving || marks.length === 0}>
            {saving ? 'Saving…' : 'Use this picture'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
