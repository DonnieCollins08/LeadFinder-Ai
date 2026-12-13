-- SUPABASE ONLY. Apply after 001/002 when DATABASE_URL points at Supabase.
-- Defense in depth: the API server connects with a privileged role and already scopes every
-- query by user. These policies make sure the public anon/authenticated keys can never read
-- another customer's rows (or any business data) directly through PostgREST.
create or replace function app_user_id() returns uuid language sql stable security definer set search_path = public as $$
  select id from users where supabase_uid = auth.uid() $$;

alter table profiles enable row level security;
create policy profiles_owner on profiles for all to authenticated using (user_id = app_user_id()) with check (user_id = app_user_id());
alter table sessions enable row level security;
create policy sessions_owner on sessions for all to authenticated using (user_id = app_user_id()) with check (user_id = app_user_id());
alter table email_tokens enable row level security;
create policy email_tokens_owner on email_tokens for all to authenticated using (user_id = app_user_id()) with check (user_id = app_user_id());
alter table subscriptions enable row level security;
create policy subscriptions_owner on subscriptions for all to authenticated using (user_id = app_user_id()) with check (user_id = app_user_id());
alter table payments enable row level security;
create policy payments_owner on payments for all to authenticated using (user_id = app_user_id()) with check (user_id = app_user_id());
alter table checkout_sessions enable row level security;
create policy checkout_sessions_owner on checkout_sessions for all to authenticated using (user_id = app_user_id()) with check (user_id = app_user_id());
alter table lead_usage_periods enable row level security;
create policy lead_usage_periods_owner on lead_usage_periods for all to authenticated using (user_id = app_user_id()) with check (user_id = app_user_id());
alter table lead_unlocks enable row level security;
create policy lead_unlocks_owner on lead_unlocks for all to authenticated using (user_id = app_user_id()) with check (user_id = app_user_id());
alter table saved_prospects enable row level security;
create policy saved_prospects_owner on saved_prospects for all to authenticated using (user_id = app_user_id()) with check (user_id = app_user_id());
alter table prospect_notes enable row level security;
create policy prospect_notes_owner on prospect_notes for all to authenticated using (user_id = app_user_id()) with check (user_id = app_user_id());
alter table contact_history enable row level security;
create policy contact_history_owner on contact_history for all to authenticated using (user_id = app_user_id()) with check (user_id = app_user_id());
alter table pipeline_events enable row level security;
create policy pipeline_events_owner on pipeline_events for all to authenticated using (user_id = app_user_id()) with check (user_id = app_user_id());
alter table follow_up_reminders enable row level security;
create policy follow_up_reminders_owner on follow_up_reminders for all to authenticated using (user_id = app_user_id()) with check (user_id = app_user_id());
alter table prospect_lists enable row level security;
create policy prospect_lists_owner on prospect_lists for all to authenticated using (user_id = app_user_id()) with check (user_id = app_user_id());
alter table search_history enable row level security;
create policy search_history_owner on search_history for all to authenticated using (user_id = app_user_id()) with check (user_id = app_user_id());
alter table generated_pitches enable row level security;
create policy generated_pitches_owner on generated_pitches for all to authenticated using (user_id = app_user_id()) with check (user_id = app_user_id());
alter table export_history enable row level security;
create policy export_history_owner on export_history for all to authenticated using (user_id = app_user_id()) with check (user_id = app_user_id());
alter table users enable row level security;  -- no policies: server role only
alter table outbound_emails enable row level security;  -- no policies: server role only
alter table webhook_events enable row level security;  -- no policies: server role only
alter table data_sources enable row level security;  -- no policies: server role only
alter table import_jobs enable row level security;  -- no policies: server role only
alter table industry_categories enable row level security;  -- no policies: server role only
alter table businesses enable row level security;  -- no policies: server role only
alter table business_contacts enable row level security;  -- no policies: server role only
alter table places enable row level security;  -- no policies: server role only
alter table website_checks enable row level security;  -- no policies: server role only
alter table opportunity_scores enable row level security;  -- no policies: server role only
alter table entitlement_checks enable row level security;  -- no policies: server role only
alter table upgrade_clicks enable row level security;  -- no policies: server role only
alter table audit_logs enable row level security;  -- no policies: server role only
alter table system_errors enable row level security;  -- no policies: server role only
alter table abuse_events enable row level security;  -- no policies: server role only
alter table correction_requests enable row level security;  -- no policies: server role only
alter table support_messages enable row level security;  -- no policies: server role only
alter table request_metrics enable row level security;  -- no policies: server role only
alter table schema_migrations enable row level security;  -- no policies: server role only
alter table list_memberships enable row level security;  -- no policies: server role only
revoke execute on function unlock_lead(uuid,bigint,date,text,integer,text) from anon, authenticated;
