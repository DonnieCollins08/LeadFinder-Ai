-- LeadFinder AI core schema. Works on plain PostgreSQL 15+ and on Supabase.
-- Geo search uses the cube + earthdistance extensions (available on Supabase and stock Postgres).
create extension if not exists citext;
create extension if not exists pg_trgm;
create extension if not exists cube;
create extension if not exists earthdistance;
create extension if not exists pgcrypto;

-- ───────────── Users, auth, profiles ─────────────
create table users (
  id uuid primary key default gen_random_uuid(),
  email citext not null unique,
  password_hash text,                       -- null when auth is delegated to Supabase
  supabase_uid uuid unique,
  email_verified_at timestamptz,
  role text not null default 'user' check (role in ('user','admin')),
  timezone text not null default 'UTC',
  stripe_customer_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table profiles (
  user_id uuid primary key references users(id) on delete cascade,
  full_name text,
  company_name text,
  service_type text,
  pitch_defaults jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  user_agent text
);
create index sessions_user_idx on sessions(user_id);

create table email_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  purpose text not null check (purpose in ('verify','reset')),
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

-- Outgoing email log (dev mode: the "mailbox" for verification/reset links).
create table outbound_emails (
  id bigserial primary key,
  to_email citext not null,
  subject text not null,
  body text not null,
  provider text not null default 'dev-log',
  created_at timestamptz not null default now()
);

-- ───────────── Billing ─────────────
create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  provider text not null check (provider in ('stripe','simulated')),
  provider_subscription_id text not null unique,
  provider_customer_id text,
  status text not null,                     -- active, trialing, past_due, canceled, unpaid, incomplete...
  price_id text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index subscriptions_user_idx on subscriptions(user_id);

create table payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  provider text not null,
  provider_invoice_id text not null unique,
  amount_cents integer not null,
  currency text not null default 'usd',
  status text not null,
  hosted_invoice_url text,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create table webhook_events (
  id text primary key,                      -- provider event id → idempotency
  provider text not null,
  type text not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text
);

create table checkout_sessions (
  id text primary key,
  user_id uuid not null references users(id) on delete cascade,
  provider text not null,
  return_to text,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

-- ───────────── Data sources & business records ─────────────
create table data_sources (
  id serial primary key,
  key text not null unique,
  name text not null,
  license text not null,
  license_url text,
  attribution text not null,
  homepage text,
  commercial_use boolean not null default false,
  share_alike boolean not null default false,
  enabled boolean not null default true,
  notes text,
  created_at timestamptz not null default now()
);

create table import_jobs (
  id bigserial primary key,
  source_id integer not null references data_sources(id),
  region text not null,
  file_name text,
  status text not null default 'running' check (status in ('running','succeeded','failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  rows_read integer not null default 0,
  inserted integer not null default 0,
  updated integer not null default 0,
  unchanged integer not null default 0,
  skipped integer not null default 0,
  duplicates integer not null default 0,
  conflicts integer not null default 0,
  deactivated integer not null default 0,
  manifest jsonb,
  error text
);

create table industry_categories (
  slug text primary key,
  name text not null,
  group_name text not null,
  keywords text[] not null default '{}',
  commercial_premises boolean not null default true
);

create table businesses (
  id bigserial primary key,
  source_id integer not null references data_sources(id),
  source_ref text not null unique,          -- e.g. osm:node:123
  source_url text,
  name text not null,
  category_slug text references industry_categories(slug),
  raw_category text,
  brand text,
  address_line text,
  city text,
  state text,
  postcode text,
  country text not null default 'US',
  lat double precision not null,
  lon double precision not null,
  phone text,                               -- E.164 when parseable, else null (raw kept in contacts)
  email text,
  website text,
  social jsonb not null default '{}'::jsonb,
  opening_hours text,
  start_date text,
  source_version integer,
  source_timestamp timestamptz,
  first_seen_at timestamptz not null default now(),
  last_imported_at timestamptz not null default now(),
  last_verified_at timestamptz,             -- most recent website check or source edit we trust
  is_active boolean not null default true,
  possibly_outdated boolean not null default false,
  conflict_flags text[] not null default '{}',
  dedupe_key text,
  duplicate_of bigint references businesses(id),
  admin_locked_fields text[] not null default '{}',
  removed_at timestamptz,                   -- set when removal requested & approved
  raw_tags jsonb not null default '{}'::jsonb,
  content_hash text
);
create index businesses_geo_idx on businesses using gist (ll_to_earth(lat, lon));
create index businesses_state_city_idx on businesses (state, lower(city));
create index businesses_postcode_idx on businesses (postcode);
create index businesses_category_idx on businesses (category_slug);
create index businesses_name_trgm_idx on businesses using gin (name gin_trgm_ops);
create index businesses_dedupe_idx on businesses (dedupe_key);

create table business_contacts (
  id bigserial primary key,
  business_id bigint not null references businesses(id) on delete cascade,
  kind text not null check (kind in ('phone','email','website','facebook','instagram','twitter','linkedin','youtube','tiktok','other')),
  value text not null,
  normalized text,
  source_tag text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  unique (business_id, kind, value)
);

create table places (
  id bigserial primary key,
  source_ref text not null unique,
  name text not null,
  place_type text not null,
  state text not null,
  lat double precision not null,
  lon double precision not null,
  population integer
);
create index places_name_idx on places (lower(name), state);

-- ───────────── Website verification & opportunity scoring ─────────────
create table website_checks (
  id bigserial primary key,
  business_id bigint not null references businesses(id) on delete cascade,
  url text,
  final_url text,
  status_class text not null check (status_class in
    ('verified','no_website_found','unavailable','social_only','unknown','conflicting')),
  http_status integer,
  https boolean,
  https_redirect boolean,
  has_viewport boolean,
  load_ms integer,
  bytes integer,
  title text,
  meta_description text,
  has_h1 boolean,
  has_booking boolean,
  has_ordering boolean,
  has_contact_info boolean,
  broken_links integer,
  links_checked integer,
  accessibility jsonb not null default '{}'::jsonb,
  social_links jsonb not null default '{}'::jsonb,
  evidence jsonb not null default '[]'::jsonb,
  error text,
  checked_at timestamptz not null default now()
);
create index website_checks_business_idx on website_checks (business_id, checked_at desc);

create table opportunity_scores (
  business_id bigint primary key references businesses(id) on delete cascade,
  score integer not null check (score between 0 and 100),
  confidence text not null check (confidence in ('low','medium','high')),
  website_status text not null,
  opportunities jsonb not null default '[]'::jsonb,   -- [{code,label,detail,weight,evidence}]
  services text[] not null default '{}',              -- service slugs these opportunities fit
  opportunity_codes text[] not null default '{}',
  computed_at timestamptz not null default now(),
  version integer not null default 1
);
create index opportunity_scores_score_idx on opportunity_scores (score desc);
create index opportunity_scores_codes_idx on opportunity_scores using gin (opportunity_codes);
create index opportunity_scores_services_idx on opportunity_scores using gin (services);

-- ───────────── Free-lead entitlements ─────────────
create table lead_usage_periods (
  user_id uuid not null references users(id) on delete cascade,
  period_date date not null,                -- calendar date in the user's timezone
  timezone text not null,
  unlocked_count integer not null default 0 check (unlocked_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, period_date)
);

create table lead_unlocks (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  business_id bigint not null references businesses(id) on delete cascade,
  period_date date not null,
  plan text not null,
  unlocked_at timestamptz not null default now(),
  unique (user_id, business_id)             -- each unique prospect counts once per user, ever
);
create index lead_unlocks_period_idx on lead_unlocks (user_id, period_date);

create table entitlement_checks (
  id bigserial primary key,
  user_id uuid references users(id) on delete set null,
  action text not null,
  allowed boolean not null,
  reason text,
  business_id bigint,
  created_at timestamptz not null default now()
);
create index entitlement_checks_created_idx on entitlement_checks (created_at desc);

create table upgrade_clicks (
  id bigserial primary key,
  user_id uuid references users(id) on delete set null,
  source text not null,
  created_at timestamptz not null default now()
);

-- Atomic unlock. Returns one row: (status, unlocked_count).
-- status: 'already' (previously unlocked, not counted), 'unlocked' (counted), 'limit' (denied, not counted).
create or replace function unlock_lead(p_user uuid, p_business bigint, p_period date, p_tz text, p_limit integer, p_plan text)
returns table(status text, unlocked_count integer)
language plpgsql as $$
declare v_count integer; v_id bigint;
begin
  if exists (select 1 from lead_unlocks where user_id = p_user and business_id = p_business) then
    return query select 'already'::text, coalesce((select l.unlocked_count from lead_usage_periods l where l.user_id = p_user and l.period_date = p_period), 0);
    return;
  end if;
  if p_limit is not null then
    insert into lead_usage_periods as l (user_id, period_date, timezone, unlocked_count)
      values (p_user, p_period, p_tz, 1)
      on conflict (user_id, period_date) do update
        set unlocked_count = l.unlocked_count + 1, updated_at = now()
        where l.unlocked_count < p_limit
      returning l.unlocked_count into v_count;
    if v_count is null then
      return query select 'limit'::text, p_limit;
      return;
    end if;
  end if;
  insert into lead_unlocks (user_id, business_id, period_date, plan)
    values (p_user, p_business, p_period, p_plan)
    on conflict (user_id, business_id) do nothing
    returning id into v_id;
  if v_id is null then
    -- A concurrent request unlocked the same prospect first; undo our increment.
    if p_limit is not null then
      update lead_usage_periods set unlocked_count = unlocked_count - 1, updated_at = now()
        where user_id = p_user and period_date = p_period;
    end if;
    return query select 'already'::text, coalesce((select l.unlocked_count from lead_usage_periods l where l.user_id = p_user and l.period_date = p_period), 0);
    return;
  end if;
  return query select 'unlocked'::text, coalesce(v_count, 0);
end $$;

-- ───────────── CRM ─────────────
create table saved_prospects (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  business_id bigint not null references businesses(id) on delete cascade,
  status text not null default 'new' check (status in
    ('new','not_contacted','contacted','no_answer','follow_up','interested','meeting','proposal','closed_won','not_interested','do_not_contact')),
  tags text[] not null default '{}',
  estimated_value_cents integer check (estimated_value_cents >= 0),
  follow_up_at date,
  do_not_contact boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, business_id)
);
create index saved_prospects_user_idx on saved_prospects (user_id, status);
create index saved_prospects_follow_idx on saved_prospects (user_id, follow_up_at);

create table prospect_notes (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  saved_prospect_id bigint not null references saved_prospects(id) on delete cascade,
  body text not null check (length(body) <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table contact_history (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  saved_prospect_id bigint not null references saved_prospects(id) on delete cascade,
  channel text not null check (channel in ('call','email','visit','message','voicemail','meeting','other')),
  outcome text,
  note text,
  occurred_at timestamptz not null default now()
);

create table pipeline_events (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  saved_prospect_id bigint not null references saved_prospects(id) on delete cascade,
  from_status text,
  to_status text not null,
  created_at timestamptz not null default now()
);

create table follow_up_reminders (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  saved_prospect_id bigint not null references saved_prospects(id) on delete cascade,
  due_on date not null,
  note text,
  done_at timestamptz,
  created_at timestamptz not null default now()
);

create table prospect_lists (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  description text,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table list_memberships (
  list_id bigint not null references prospect_lists(id) on delete cascade,
  saved_prospect_id bigint not null references saved_prospects(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (list_id, saved_prospect_id)
);

create table search_history (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  params jsonb not null,
  result_count integer not null,
  duration_ms integer not null,
  created_at timestamptz not null default now()
);
create index search_history_user_idx on search_history (user_id, created_at desc);

create table generated_pitches (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  business_id bigint not null references businesses(id) on delete cascade,
  kind text not null,
  tone text not null,
  inputs jsonb not null,
  output text not null,
  engine text not null default 'template',
  created_at timestamptz not null default now()
);

create table export_history (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  scope text not null,
  row_count integer not null,
  filters jsonb,
  created_at timestamptz not null default now()
);

-- ───────────── Operations ─────────────
create table audit_logs (
  id bigserial primary key,
  actor_user_id uuid references users(id) on delete set null,
  action text not null,
  target text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table system_errors (
  id bigserial primary key,
  route text,
  message text not null,
  stack text,
  created_at timestamptz not null default now()
);

create table abuse_events (
  id bigserial primary key,
  user_id uuid references users(id) on delete set null,
  kind text not null,
  ip_hash text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index abuse_events_created_idx on abuse_events (created_at desc);

create table correction_requests (
  id bigserial primary key,
  business_id bigint references businesses(id) on delete set null,
  kind text not null check (kind in ('correction','removal')),
  requester_email citext not null,
  message text not null check (length(message) <= 5000),
  status text not null default 'open' check (status in ('open','resolved','rejected')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table support_messages (
  id bigserial primary key,
  user_id uuid references users(id) on delete set null,
  email citext not null,
  topic text not null,
  message text not null check (length(message) <= 5000),
  created_at timestamptz not null default now()
);

create table request_metrics (
  id bigserial primary key,
  route text not null,
  status integer not null,
  duration_ms integer not null,
  created_at timestamptz not null default now()
);
create index request_metrics_created_idx on request_metrics (created_at desc);

create table schema_migrations (version text primary key, applied_at timestamptz not null default now());
