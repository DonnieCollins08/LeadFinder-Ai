-- Fix: ambiguous column in the concurrent same-lead branch of unlock_lead (found by concurrency test).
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
      update lead_usage_periods as u set unlocked_count = u.unlocked_count - 1, updated_at = now()
        where u.user_id = p_user and u.period_date = p_period;
    end if;
    return query select 'already'::text, coalesce((select l.unlocked_count from lead_usage_periods l where l.user_id = p_user and l.period_date = p_period), 0);
    return;
  end if;
  return query select 'unlocked'::text, coalesce(v_count, 0);
end $$;
