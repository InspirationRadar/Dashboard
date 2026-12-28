alter table public.innovations
  add column if not exists relevance_status text not null default 'unassigned',
  add column if not exists relevance_score smallint,
  add column if not exists relevance_reason text not null default 'Relevance dosud nebyla vyhodnocena.',
  add column if not exists relevance_evidence text[] not null default '{}';

alter table public.innovations
  drop constraint if exists innovations_relevance_status_check,
  add constraint innovations_relevance_status_check
    check (relevance_status in ('high', 'medium', 'unassigned', 'rejected')),
  drop constraint if exists innovations_relevance_score_check,
  add constraint innovations_relevance_score_check
    check (relevance_score between 0 and 100 or relevance_score is null);

create index if not exists innovations_relevance_idx
  on public.innovations (relevance_status, relevance_score desc);
