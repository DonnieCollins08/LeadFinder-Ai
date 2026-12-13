-- Three-tier pricing: free (no subscription row), pro, business.
alter table subscriptions add column if not exists plan text not null default 'pro' check (plan in ('pro','business'));
alter table checkout_sessions add column if not exists plan text not null default 'pro' check (plan in ('pro','business'));
alter table support_messages add column if not exists priority boolean not null default false;
