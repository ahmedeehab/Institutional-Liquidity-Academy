/** Cards linking onward under a heading (the home page's "Continue to"). */

import Link from 'next/link';
import type { Route } from 'next';
import { Card, CardDescription, CardHeader, CardTitle } from '../ui/card';

export interface RelatedLink {
  label: string;
  href: Route;
  description?: string;
}

/** Cards linking onward, under a "Continue to" heading; nothing when there are no links. */
export function RelatedLinks({
  id,
  links,
  title = 'Continue to',
}: {
  id: string;
  links: RelatedLink[];
  title?: string;
}) {
  if (links.length === 0) return null;
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="text-sm font-medium text-muted-foreground">
        {title}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="group block h-full rounded-xl focus-visible:outline-none">
              <Card className="h-full gap-2 py-4 transition-colors group-hover:border-primary/50 group-focus-visible:ring-[3px] group-focus-visible:ring-ring/50">
                <CardHeader className="px-4">
                  <CardTitle className="text-sm">{link.label}</CardTitle>
                  {link.description && <CardDescription className="line-clamp-2">{link.description}</CardDescription>}
                </CardHeader>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
