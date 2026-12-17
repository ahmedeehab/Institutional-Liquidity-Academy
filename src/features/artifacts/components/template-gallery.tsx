/** The 31 templates, grouped by kind, each with what it makes and where its content comes from. Server component. */

import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { href } from '@/config/route-utils';
import { ARTIFACT_CATEGORIES, ARTIFACT_TEMPLATE_IDS, CATEGORY_LABELS, TEMPLATES } from '@/engines/artifacts/catalog';
import { CATEGORY_DESCRIPTIONS, TEMPLATE_TEXT } from '@/engines/artifacts/catalog-text';
import { CONCEPT_SETS } from '@/engines/artifacts/concept-sets';

const SOURCE_LABELS = {
  academy: 'Academy content',
  records: 'Your records',
  both: 'Content and your records',
} as const;

export function TemplateGallery() {
  return (
    <div className="flex flex-col gap-8">
      <p className="text-sm text-muted-foreground">
        {ARTIFACT_TEMPLATE_IDS.length} templates. Every one can be customized: the concepts and their order, which parts
        to include, the period, the paper, the text size and the colour. Guides are built from the academy’s content;
        reports read your own records on this device.
      </p>
      {ARTIFACT_CATEGORIES.map((category) => {
        const templates = ARTIFACT_TEMPLATE_IDS.filter((id) => TEMPLATES[id].category === category);
        return (
          <section key={category} aria-labelledby={`category-${category}`} className="flex flex-col gap-3">
            <div>
              <h2 id={`category-${category}`} className="text-base font-semibold">
                {CATEGORY_LABELS[category]}
              </h2>
              <p className="text-sm text-muted-foreground">{CATEGORY_DESCRIPTIONS[category]}</p>
            </div>
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {templates.map((id) => {
                const template = { ...TEMPLATES[id], ...TEMPLATE_TEXT[id] };
                const concepts = CONCEPT_SETS[id]?.length ?? 0;
                return (
                  <li key={id}>
                    <Card className="h-full gap-3 py-4" data-testid={`template-${id}`}>
                      <CardHeader className="gap-1">
                        <CardTitle className="text-sm">{template.label}</CardTitle>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant="muted" className="text-[11px]">
                            {SOURCE_LABELS[template.source]}
                          </Badge>
                          {concepts > 0 ? (
                            <Badge variant="outline" className="text-[11px]">
                              {concepts} concepts to start
                            </Badge>
                          ) : null}
                        </div>
                        <CardDescription className="text-xs leading-relaxed">{template.description}</CardDescription>
                      </CardHeader>
                      <CardContent className="mt-auto">
                        <Button size="sm" asChild>
                          <Link
                            href={href('artifactBuilder', undefined, { template: id })}
                            aria-label={`Use the ${template.label} template`}
                          >
                            Use template
                          </Link>
                        </Button>
                      </CardContent>
                    </Card>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
