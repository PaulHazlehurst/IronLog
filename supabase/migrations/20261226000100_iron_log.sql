-- Iron Log: private storage for the few people who share this app.
-- The publishable key is in a public repo, so every rule that matters is
-- here: nobody can make a login without the invite code, and row-level
-- security limits each login to its own rows.

create schema if not exists private;
revoke all on schema private from public;

create table private.config (
  only_row boolean primary key default true check (only_row),
  invite_code text not null default upper(substr(md5(gen_random_uuid()::text), 1, 10)),
  cron_secret text not null default gen_random_uuid()::text || gen_random_uuid()::text,
  vapid jsonb,           -- push signing keys, made by the reminders function on first use
  function_url text      -- where the reminders function lives
);
insert into private.config default values;

/* ---------------- LOGINS ---------------- */
create function private.require_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if upper(trim(coalesce(new.raw_user_meta_data ->> 'invite', ''))) is distinct from (select invite_code from private.config) then
    raise exception 'Iron Log logins need an invite code';
  end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'invite';
  return new;
end $$;
create trigger iron_log_require_invite before insert on auth.users
  for each row execute function private.require_invite();

create table public.members (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 60),
  card jsonb check (pg_column_size(card) < 200000), -- rewards: the one thing the other person can read
  created_at timestamptz not null default now()
);
alter table public.members enable row level security;
create policy "members see each other's name and card" on public.members for select to authenticated using (true);
create policy "add yourself" on public.members for insert to authenticated with check (user_id = (select auth.uid()));
create policy "change only yourself" on public.members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

/* ---------------- RECORDS ---------------- */
-- One row per workout, weigh-in, setting and so on, so two devices only
-- clash when they change the very same thing. `rev` only goes up, and a
-- device asks for everything after the last one it saw.
create sequence private.rev;

create table public.records (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  key text not null check (length(key) between 1 and 300),
  data jsonb,
  deleted boolean not null default false,
  rev bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
create index records_rev on public.records (user_id, rev);

-- What both people see: the days-together date and the old posts.
create table public.shared_records (
  key text primary key check (length(key) between 1 and 300),
  data jsonb,
  deleted boolean not null default false,
  rev bigint not null default 0,
  updated_at timestamptz not null default now()
);
create index shared_records_rev on public.shared_records (rev);

-- The lock makes revs become visible in order. Without it a slower write
-- could land behind a rev another device had already read past.
create function private.stamp_record() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(coalesce(to_jsonb(new) ->> 'user_id', 'shared'), 0));
  new.rev := nextval('private.rev');
  new.updated_at := now();
  return new;
end $$;
create trigger stamp before insert or update on public.records
  for each row execute function private.stamp_record();
create trigger stamp before insert or update on public.shared_records
  for each row execute function private.stamp_record();

alter table public.records enable row level security;
create policy "only your own" on public.records for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
alter table public.shared_records enable row level security;
create policy "shared by everyone with a login" on public.shared_records for all to authenticated
  using (true) with check (true);

-- The free plan has no backups, so the version being replaced is kept here
-- for 90 days. Reachable from the Supabase dashboard only.
create table private.record_history (
  user_id uuid references auth.users on delete cascade,  -- null for shared records
  key text not null,
  data jsonb,
  rev bigint not null,
  replaced_at timestamptz not null default now()
);
create index record_history_key on private.record_history (user_id, key, rev);
create index record_history_age on private.record_history (replaced_at);
create function private.keep_history() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.data is distinct from new.data or old.deleted is distinct from new.deleted then
    insert into private.record_history (user_id, key, data, rev)
    values ((to_jsonb(old) ->> 'user_id')::uuid, old.key, old.data, old.rev);
  end if;
  return null;
end $$;
create trigger history after update on public.records for each row execute function private.keep_history();
create trigger history after update on public.shared_records for each row execute function private.keep_history();

/* ---------------- SENDING A PLAN TO THE OTHER PERSON ---------------- */
-- It waits here until they accept it. Nobody can write to someone else's plan.
create table public.plan_shares (
  from_user uuid not null default auth.uid() references auth.users on delete cascade,
  to_user uuid not null references auth.users on delete cascade,
  plan jsonb not null,
  created_at timestamptz not null default now(),
  primary key (from_user, to_user)
);
alter table public.plan_shares enable row level security;
create policy "see plans you sent or got" on public.plan_shares for select to authenticated
  using ((select auth.uid()) in (from_user, to_user));
create policy "send as yourself" on public.plan_shares for insert to authenticated
  with check (from_user = (select auth.uid()));
create policy "resend your own" on public.plan_shares for update to authenticated
  using (from_user = (select auth.uid())) with check (from_user = (select auth.uid()));
create policy "clear plans you sent or got" on public.plan_shares for delete to authenticated
  using ((select auth.uid()) in (from_user, to_user));

/* ---------------- STEPS FROM AN IPHONE SHORTCUT ---------------- */
-- A Shortcut can't sign in, so it carries a key that can add steps for one
-- person and do nothing else.
create table public.step_keys (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  key text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
alter table public.step_keys enable row level security;
create policy "only your own" on public.step_keys for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function public.add_steps(step_key text, steps text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
  m text[];
  n integer;
  added integer := 0;
begin
  select k.user_id into owner from public.step_keys k where k.key = step_key;
  if owner is null then raise exception 'Unknown step key' using errcode = '28000'; end if;
  for m in
    select r from regexp_matches(left(steps, 5000), '(\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))\D+?(\d[\d,]{0,8})(?!\d)', 'g') r limit 60
  loop
    n := replace(m[2], ',', '')::integer;
    continue when n > 200000;
    -- An older reading never replaces a newer, higher one from the phone.
    insert into public.records as r (user_id, key, data)
    values (owner, 'body/steps/' || m[1], jsonb_build_object('n', n, 'src', 'phone'))
    on conflict (user_id, key) do update set data = excluded.data, deleted = false
      where r.deleted or r.data ->> 'src' is distinct from 'phone' or (r.data ->> 'n')::numeric < n;
    added := added + 1;
  end loop;
  return added;
end $$;

/* ---------------- REMINDERS ---------------- */
create table public.reminders (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  enabled boolean not null default true,
  at_time time not null default '17:00',
  tz text not null default 'UTC' check ((timestamptz '2000-01-01 00:00+00' at time zone tz) is not null),
  sent_on date
);
alter table public.reminders enable row level security;
create policy "only your own" on public.reminders for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.push_subscriptions (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null check (endpoint like 'https://%' and length(endpoint) < 2000),
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, endpoint)
);
alter table public.push_subscriptions enable row level security;
create policy "only your own" on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Who is due right now: it's within an hour after their time, today's plan
-- has a workout (after any reshuffle or vacation swap), none is logged, and
-- they haven't chosen to rest.
create function private.due_reminders(at_moment timestamptz default now())
returns table (user_id uuid, today date, exercises jsonb)
language sql stable set search_path = '' as $$
  with me as (
    select r.user_id, r.at_time, r.sent_on, (at_moment at time zone r.tz) as here
    from public.reminders r where r.enabled
  ), day as (
    select me.user_id, me.here::date as today, date_trunc('week', me.here)::date as monday,
      extract(isodow from me.here)::int - 1 as idx
    from me
    where me.here::time >= me.at_time and me.here::time - me.at_time < interval '1 hour'
      and me.sent_on is distinct from me.here::date
  ), session as (
    select d.user_id, d.today, coalesce(v.data, p.data) as exercises
    from day d
    left join public.records v on v.user_id = d.user_id and not v.deleted and v.key = 'vacationOverrides/' || d.today
    left join public.records w on w.user_id = d.user_id and not w.deleted and w.key = 'weekOverrides/' || d.monday
    left join public.records p on p.user_id = d.user_id and not p.deleted and p.key = 'plan/days/' || coalesce(
      w.data -> 'order' ->> d.idx,
      (array['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'])[d.idx + 1])
  )
  select s.user_id, s.today, s.exercises from session s
  where jsonb_typeof(s.exercises) = 'array' and s.exercises <> '[]'::jsonb
    and not exists (select 1 from public.records l
      where l.user_id = s.user_id and not l.deleted and l.key like 'logs/%' and l.data ->> 'date' = s.today::text)
    -- They tapped "Rest today instead".
    and not exists (select 1 from public.records r
      where r.user_id = s.user_id and not r.deleted and r.key = 'restDays/' || s.today and r.data = 'true')
$$;

-- Called by the reminders function. Marks each one as sent before handing it
-- over, so a retry can never buzz anyone twice.
create function public.take_due_reminders(secret text)
returns table (user_id uuid, endpoint text, p256dh text, auth text, exercises integer, first_exercise text)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if secret is distinct from (select cron_secret from private.config) then
    raise exception 'Wrong secret' using errcode = '28000';
  end if;
  return query
  with due as (select * from private.due_reminders()),
  marked as (
    update public.reminders r set sent_on = due.today from due
    where r.user_id = due.user_id and r.sent_on is distinct from due.today -- checked again once the row is locked
    returning r.user_id, due.exercises
  )
  select s.user_id, s.endpoint, s.p256dh, s.auth, jsonb_array_length(m.exercises), m.exercises -> 0 ->> 'name'
  from marked m join public.push_subscriptions s on s.user_id = m.user_id;
end $$;

create function public.push_keys(new_keys jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if new_keys is not null then update private.config set vapid = new_keys where vapid is null; end if;
  return (select vapid from private.config);
end $$;

/* ---------------- WHO MAY CALL WHAT ---------------- */
-- Said outright, because Supabase's defaults have changed over time.
revoke all on public.members, public.records, public.shared_records, public.plan_shares,
  public.step_keys, public.reminders, public.push_subscriptions from anon, authenticated;
grant select, insert, update on public.members, public.records, public.shared_records to authenticated;
grant select, insert, update, delete on public.plan_shares, public.step_keys, public.reminders, public.push_subscriptions to authenticated;
grant select, delete on public.push_subscriptions to service_role;

revoke all on function public.add_steps(text, text), public.take_due_reminders(text), public.push_keys(jsonb) from public, anon, authenticated;
grant execute on function public.add_steps(text, text) to anon, authenticated;
grant execute on function public.take_due_reminders(text), public.push_keys(jsonb) to service_role;
revoke all on all functions in schema private from public, anon, authenticated;
