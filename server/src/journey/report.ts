import type { Pool } from 'pg';

export interface JourneyReportRow {
  product: string;
  experience: string;
  source: string;
  inquiries: number;
  submitted: number;
  completion_rate: number | null;
  median_hours_to_submit: number | null;
  missing_source: number;
  missing_submit_time: number;
}

export async function journeyReport(
  database: Pick<Pool, 'query'>,
  from: Date,
  to: Date,
) {
  const { rows } = await database.query<JourneyReportRow>(
    `with scoped as (
       select
         p.product,
         p.experience,
         coalesce(
           nullif(p.attribution->>'utmSource', ''),
           nullif(p.attribution->>'landingPath', ''),
           'unavailable'
         ) as source,
         p.created_at,
         p.materials_submitted_at,
         p.attribution is null as missing_source
       from journey.projects p
       where p.created_at >= $1 and p.created_at < $2
     )
     select
       product,
       experience,
       source,
       count(*)::int as inquiries,
       count(*) filter (where materials_submitted_at is not null)::int as submitted,
       case when count(*) = 0 then null
         else round((count(*) filter (where materials_submitted_at is not null))::numeric / count(*), 4)
       end as completion_rate,
       percentile_cont(0.5) within group (
         order by extract(epoch from (materials_submitted_at - created_at)) / 3600
       ) filter (where materials_submitted_at is not null) as median_hours_to_submit,
       count(*) filter (where missing_source)::int as missing_source,
       count(*) filter (where materials_submitted_at is null)::int as missing_submit_time
     from scoped
     group by product, experience, source
     order by product, experience, source`,
    [from.toISOString(), to.toISOString()],
  );
  const totals = rows.reduce(
    (acc, row) => {
      acc.inquiries += row.inquiries;
      acc.submitted += row.submitted;
      acc.missing_source += row.missing_source;
      acc.missing_submit_time += row.missing_submit_time;
      return acc;
    },
    { inquiries: 0, submitted: 0, missing_source: 0, missing_submit_time: 0 },
  );
  return {
    period: { from: from.toISOString(), to: to.toISOString() },
    denominator: 'unique projects created in the period',
    totals: {
      ...totals,
      completion_rate: totals.inquiries
        ? Number((totals.submitted / totals.inquiries).toFixed(4))
        : null,
    },
    groups: rows,
    notes: [
      'Counts unique projects, not browser events.',
      'Source is stored only when the visitor allowed the matching measurement.',
      'GA4 and Meta can differ because of consent, blockers, devices, and lost responses.',
      'quoted_price_ils is a quote, not revenue.',
    ],
  };
}
