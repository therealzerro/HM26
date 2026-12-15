-- MKT-110 Part C1 (Ledger 2026-12-15) — unsubscribe and delete-my-address for the email list.
-- STATUS: APPLIED 2026-12-15 1:40 PM ET on the operator's yes, alone, through the management API;
-- recorded in the migration history as 20261215184051 mkt110_c1_lead_unsubscribe. Never re-run with "db push".
--
-- ADDITIVE ONLY: two new functions. No table, column, policy or grant on a table changes.
-- web_leads already has unsubscribed_at (2026_12_15_mkt109_web_leads.sql).
--
--   web_lead_unsubscribe(p_id)  marks ONE row unsubscribed (keeps the first time if it already was).
--                               The row stays, so the same address signing up again is still
--                               "already on the list" and still unsubscribed: nobody is put back
--                               on the list by a form. (Re-subscribe is not built.)
--   web_lead_delete(p_id)       deletes ONE row. The address is gone from the list; signing up
--                               again later starts a new row with a new consent.
-- Both return 'done' or 'none' (no such row); the page answers the same for either.
-- Callable by the service role only (the lead-unsubscribe edge function, after it has checked the
-- signed link). Not by the public key, not by a signed-in member.

create or replace function public.web_lead_unsubscribe(p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update web_leads set unsubscribed_at = coalesce(unsubscribed_at, now()) where id = p_id;
  get diagnostics n = row_count;
  return case when n = 1 then 'done' else 'none' end;
end $$;

create or replace function public.web_lead_delete(p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from web_leads where id = p_id;
  get diagnostics n = row_count;
  return case when n = 1 then 'done' else 'none' end;
end $$;

revoke all on function public.web_lead_unsubscribe(bigint) from public, anon, authenticated;
revoke all on function public.web_lead_delete(bigint) from public, anon, authenticated;
grant execute on function public.web_lead_unsubscribe(bigint) to service_role;
grant execute on function public.web_lead_delete(bigint) to service_role;

-- ROLLBACK
--   drop function public.web_lead_unsubscribe(bigint);
--   drop function public.web_lead_delete(bigint);
