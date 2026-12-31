-- Jednorázová obnova konkrétního osobního ročního přehledu Lichess.
-- Spustit až po nasazení opravy filtru. Nejde o migraci schématu.
begin;
with reset_recap as (
  update public.innovation_candidates c
  set local_analysis_state = case when c.triage_status = 'promoted' then 'published' else 'queued' end,
      local_analyzed_at = null,
      ai_analysis = coalesce(c.ai_analysis, '{}'::jsonb) - 'quality_version'
  where c.title = 'Your 2026 Lichess Recap'
    and c.url in (
      'https://lichess.org/@/Lichess/blog/your-2026-lichess-recap/ZL05aZfs',
      'https://lichess.org/%40/Lichess/blog/your-2026-lichess-recap/ZL05aZfs',
      'https://lichess.org/@/Lichess/blog/your-2026-lichess-recap/ZL05aZfs/',
      'https://lichess.org/%40/Lichess/blog/your-2026-lichess-recap/ZL05aZfs/'
    )
    and c.local_analysis_state = 'filtered'
    and c.ai_analysis->>'screening_decision' = 'insufficient_evidence'
    and exists (select 1 from public.sources s where s.id=c.source_id and s.is_active and s.permitted)
    and (
      (c.triage_status = 'pending' and c.reviewed_at is null
        and not exists(select 1 from public.innovations i where i.candidate_id=c.id))
      or
      (c.triage_status = 'promoted' and exists(
        select 1 from public.innovations i where i.candidate_id=c.id
          and i.publication_method='local_ai' and i.score_type='automatic'
      ))
    )
  returning c.id,c.title,c.local_analysis_state
), restored as (
  update public.innovations i
  set is_relevant = true, updated_at = now()
  from reset_recap r
  where i.candidate_id=r.id and i.publication_method='local_ai' and i.score_type='automatic'
  returning i.candidate_id
)
select r.title, r.local_analysis_state,
       exists (select 1 from restored x where x.candidate_id=r.id) as previous_card_restored
from reset_recap r;
commit;
