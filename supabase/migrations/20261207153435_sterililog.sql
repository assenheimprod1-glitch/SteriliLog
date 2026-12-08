
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create type public.member_role as enum ('owner', 'operator', 'viewer');
create type public.cycle_status as enum ('in_progress', 'awaiting_results', 'completed', 'cancelled');
create type public.control_result as enum ('pass', 'fail', 'not_checked');

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '', email text not null default '', avatar_url text,
  preferred_language text not null default 'he' check (preferred_language in ('he','en','ru')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.businesses (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null unique references public.profiles,
  name text not null check (length(trim(name)) between 1 and 120),
  timezone text not null default 'Asia/Jerusalem', default_sterilizer_id uuid,
  preferences jsonb not null default '{"methods":["steam","dry_heat","other"],"temperatures":[121,132,134],"pressures":[1,1.5,2,2.1],"pressure_unit":"bar","report_language":"all"}',
  created_at timestamptz not null default now()
);
create table public.business_members (
  id uuid primary key default gen_random_uuid(), business_id uuid not null references public.businesses,
  user_id uuid not null references public.profiles, role public.member_role not null,
  created_at timestamptz not null default now(), unique (business_id,user_id)
);
create index business_members_user_idx on public.business_members(user_id);
create table public.sterilizers (
  id uuid primary key default gen_random_uuid(), business_id uuid not null references public.businesses,
  name text not null check (length(trim(name)) between 1 and 120), manufacturer text not null,
  model text not null, serial_number text not null, default_method text not null, is_active boolean not null default true,
  created_at timestamptz not null default now(), unique (business_id,serial_number), unique (business_id,id)
);
alter table public.businesses add foreign key (id,default_sterilizer_id) references public.sterilizers(business_id,id);
create table public.instrument_types (
  id uuid primary key default gen_random_uuid(), business_id uuid not null references public.businesses,
  name text not null check (length(trim(name)) between 1 and 120), icon text, is_active boolean not null default true,
  sort_order integer not null default 0, default_quantity integer not null default 1 check (default_quantity between 1 and 10000),
  unique (business_id,name)
);
create table public.sterilization_programs (
  id uuid primary key default gen_random_uuid(), sterilizer_id uuid not null references public.sterilizers,
  name text not null check (length(trim(name)) between 1 and 120), method text not null,
  target_temperature numeric check (target_temperature between -273.15 and 1000),
  target_pressure numeric check (target_pressure between 0 and 10000), pressure_unit text not null default 'bar',
  expected_duration_seconds integer check (expected_duration_seconds between 1 and 604800),
  is_default boolean not null default false, is_active boolean not null default true,
  unique (sterilizer_id,name), unique (sterilizer_id,id)
);
create unique index program_default_idx on public.sterilization_programs(sterilizer_id) where is_default and is_active;
create table public.sterilization_cycles (
  id uuid primary key default gen_random_uuid(), business_id uuid not null references public.businesses,
  sterilizer_id uuid not null, operator_id uuid not null references public.profiles,
  cycle_number bigint not null check (cycle_number > 0), device_cycle_number text,
  operator_name_snapshot text not null, sterilizer_name_snapshot text not null,
  sterilizer_model_snapshot text not null, serial_number_snapshot text not null,
  program_id uuid, program_snapshot jsonb, sterilization_method text not null,
  started_at timestamptz not null, ended_at timestamptz, elapsed_seconds integer check (elapsed_seconds >= 0),
  actual_duration_seconds integer check (actual_duration_seconds between 1 and 604800),
  actual_temperature numeric check (actual_temperature between -273.15 and 1000),
  actual_pressure numeric check (actual_pressure between 0 and 10000), pressure_unit text check (length(trim(pressure_unit)) between 1 and 24),
  control_result public.control_result, status public.cycle_status not null default 'in_progress',
  notes text not null default '' check (length(notes) <= 3000), result_notes text not null default '' check (length(result_notes) <= 3000),
  faults text check (faults in ('no_faults','interrupted','temperature_issue','pressure_issue','indicator_failure','device_error','other')),
  issue_description text not null default '' check (length(issue_description) <= 3000),
  signature_path text, signed_at timestamptz, signed_by uuid references public.profiles, cancellation_reason text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  start_request_id uuid not null, finish_request_id uuid,
  unique (sterilizer_id,cycle_number), unique (operator_id,start_request_id),
  foreign key (business_id,sterilizer_id) references public.sterilizers(business_id,id),
  foreign key (sterilizer_id,program_id) references public.sterilization_programs(sterilizer_id,id),
  check (ended_at is null or ended_at >= started_at),
  check ((status = 'in_progress') = (ended_at is null)),
  check (status <> 'cancelled' or length(trim(cancellation_reason)) between 1 and 3000 and cancellation_reason is not null),
  check (status <> 'completed' or (
    actual_temperature is not null and actual_pressure is not null and pressure_unit is not null and actual_duration_seconds is not null
    and control_result is not null and faults is not null and signature_path is not null and signed_at is not null and signed_by is not null
  )),
  check ((control_result is distinct from 'fail' and faults is distinct from 'other') or trim(issue_description) <> '')
);
create unique index cycle_one_running_idx on public.sterilization_cycles(sterilizer_id) where status = 'in_progress';
create index cycle_history_idx on public.sterilization_cycles(business_id,started_at desc,id desc);
create index cycle_operator_idx on public.sterilization_cycles(operator_id);
create table public.cycle_instruments (
  id uuid primary key default gen_random_uuid(), cycle_id uuid not null references public.sterilization_cycles,
  instrument_type_id uuid not null references public.instrument_types, instrument_name_snapshot text not null,
  quantity integer not null check (quantity between 1 and 10000), unique (cycle_id,instrument_type_id)
);
create index cycle_instruments_type_idx on public.cycle_instruments(instrument_type_id,cycle_id);
create table public.cycle_audit_logs (
  id uuid primary key default gen_random_uuid(), cycle_id uuid not null references public.sterilization_cycles,
  user_id uuid not null references public.profiles, operator_name text not null, action text not null,
  previous_values jsonb not null, new_values jsonb not null, reason text not null,
  request_id uuid, created_at timestamptz not null default now(), unique (cycle_id,user_id,request_id)
);
create index cycle_audit_timeline_idx on public.cycle_audit_logs(cycle_id,created_at,id);

create function private.profile_from_auth() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id,full_name,email,avatar_url)
    values(new.id,left(coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name',''),120),
      coalesce(new.email,''),new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;
  return new;
end $$;
create trigger create_profile after insert on auth.users for each row execute function private.profile_from_auth();
insert into public.profiles(id,full_name,email,avatar_url)
select id,left(coalesce(raw_user_meta_data->>'full_name',raw_user_meta_data->>'name',''),120),coalesce(email,''),raw_user_meta_data->>'avatar_url'
from auth.users on conflict (id) do nothing;

create function private.member(b uuid, roles public.member_role[] default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.business_members bm where bm.business_id=b and bm.user_id=(select auth.uid())
      and (roles is null or bm.role=any(roles))
  )
$$;
create function private.operate(b uuid) returns boolean
language sql stable set search_path = '' as $$
  select private.member(b,array['owner','operator']::public.member_role[])
$$;
create function private.owns(b uuid) returns boolean language sql stable set search_path = '' as $$
  select private.member(b,array['owner']::public.member_role[])
$$;
create function private.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
create trigger profile_touch before update on public.profiles for each row execute function private.touch();
create trigger cycle_touch before update on public.sterilization_cycles for each row execute function private.touch();
create function private.valid_transition() returns trigger language plpgsql set search_path = '' as $$
begin
  if (old.status,new.status) in (
    ('in_progress'::public.cycle_status,'awaiting_results'::public.cycle_status),
    ('in_progress'::public.cycle_status,'cancelled'::public.cycle_status),
    ('awaiting_results'::public.cycle_status,'completed'::public.cycle_status),
    ('awaiting_results'::public.cycle_status,'cancelled'::public.cycle_status)
  ) or (old.status = 'completed' and new.status = 'completed') then return new; end if;
  raise exception 'invalid_transition' using errcode='23514';
end $$;
create trigger cycle_transition before update on public.sterilization_cycles for each row execute function private.valid_transition();

alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.sterilizers enable row level security;
alter table public.instrument_types enable row level security;
alter table public.sterilization_programs enable row level security;
alter table public.sterilization_cycles enable row level security;
alter table public.cycle_instruments enable row level security;
alter table public.cycle_audit_logs enable row level security;
revoke all on public.profiles, public.businesses, public.business_members, public.sterilizers,
  public.instrument_types, public.sterilization_programs, public.sterilization_cycles, public.cycle_instruments,
  public.cycle_audit_logs from public, anon, authenticated;
grant select on public.profiles, public.businesses, public.business_members, public.sterilizers,
  public.instrument_types, public.sterilization_programs, public.sterilization_cycles, public.cycle_instruments,
  public.cycle_audit_logs to authenticated;
grant update(full_name,preferred_language) on public.profiles to authenticated;
grant update(name,timezone,default_sterilizer_id,preferences) on public.businesses to authenticated;
grant insert(business_id,name,manufacturer,model,serial_number,default_method,is_active),
  update(name,manufacturer,model,serial_number,default_method,is_active) on public.sterilizers to authenticated;
grant insert(business_id,name,is_active,default_quantity), update(name,is_active,default_quantity) on public.instrument_types to authenticated;

create policy profile_read on public.profiles for select to authenticated using (id=(select auth.uid()));
create policy profile_edit on public.profiles for update to authenticated using (id=(select auth.uid())) with check (id=(select auth.uid()));
create policy business_read on public.businesses for select to authenticated using (private.member(id));
create policy business_edit on public.businesses for update to authenticated using (private.owns(id)) with check (private.owns(id));
create policy membership_read on public.business_members for select to authenticated using (private.member(business_id));
create policy sterilizer_read on public.sterilizers for select to authenticated using (private.member(business_id));
create policy sterilizer_add on public.sterilizers for insert to authenticated with check (private.owns(business_id));
create policy sterilizer_edit on public.sterilizers for update to authenticated using (private.owns(business_id)) with check (private.owns(business_id));
create policy instrument_read on public.instrument_types for select to authenticated using (private.member(business_id));
create policy instrument_add on public.instrument_types for insert to authenticated with check (private.owns(business_id));
create policy instrument_edit on public.instrument_types for update to authenticated using (private.owns(business_id)) with check (private.owns(business_id));
create policy program_read on public.sterilization_programs for select to authenticated using (
  exists(select from public.sterilizers s where s.id=sterilizer_id)
);
create policy cycle_read on public.sterilization_cycles for select to authenticated using (private.member(business_id));
create policy cycle_instruments_read on public.cycle_instruments for select to authenticated using (
  exists(select from public.sterilization_cycles c where c.id=cycle_id)
);
create policy cycle_audit_read on public.cycle_audit_logs for select to authenticated using (
  exists(select from public.sterilization_cycles c where c.id=cycle_id)
);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('signatures','signatures',false,262144,array['image/png']);

create policy signature_read on storage.objects for select to authenticated using (bucket_id='signatures' and exists(
  select from public.sterilization_cycles c where c.signature_path=storage.objects.name
));
create policy signature_upload on storage.objects for insert to authenticated with check (bucket_id='signatures' and exists(
  select from public.sterilization_cycles c where
    c.business_id::text=split_part(storage.objects.name,'/',1) and c.id::text=split_part(storage.objects.name,'/',2)
    and (select auth.uid())::text=split_part(storage.objects.name,'/',3)
    and split_part(storage.objects.name,'/',4) ~ '^[0-9a-f-]{36}[.]png$' and split_part(storage.objects.name,'/',5)=''
    and c.status='awaiting_results' and private.operate(c.business_id)
));

create function private.setup(p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); b uuid; s uuid; device jsonb := p->'sterilizer';
begin
  if u is null then raise exception 'unauthorized' using errcode='42501'; end if;
  perform 1 from public.profiles where id=u for update;
  select id into b from public.businesses where owner_id=u;
  if found then return b; end if;
  if not exists(select from pg_catalog.pg_timezone_names where name=p->>'timezone')
    or jsonb_array_length(p->'instruments') not between 1 and 50 then raise exception 'invalid_data' using errcode='23514'; end if;
  update public.profiles set full_name=trim(p#>>'{profile,full_name}'), preferred_language=p#>>'{profile,preferred_language}' where id=u;
  insert into public.businesses(owner_id,name,timezone) values(u,trim(p->>'business'),p->>'timezone') returning id into b;
  insert into public.business_members(business_id,user_id,role) values(b,u,'owner');
  insert into public.sterilizers(business_id,name,manufacturer,model,serial_number,default_method)
    values(b,device->>'name',device->>'manufacturer',device->>'model',device->>'serial_number',device->>'default_method') returning id into s;
  update public.businesses set default_sterilizer_id=s where id=b;
  insert into public.instrument_types(business_id,name,sort_order)
    select b,trim(value),min(ordinality)::int from jsonb_array_elements_text(p->'instruments') with ordinality group by trim(value);
  if nullif(trim(p->>'program'),'') is not null then
    insert into public.sterilization_programs(sterilizer_id,name,method,is_default) values(s,trim(p->>'program'),device->>'default_method',true);
  end if;
  return b;
end $$;

create function private.save_program(p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare s uuid := (p->>'sterilizer_id')::uuid; i uuid := (p->>'id')::uuid; b uuid;
begin
  select business_id into b from public.sterilizers where id=s for update;
  if not private.owns(b) then raise exception 'unauthorized' using errcode='42501'; end if;
  if (p->>'is_default')::boolean and (p->>'is_active')::boolean then
    update public.sterilization_programs set is_default=false where sterilizer_id=s and is_default and id is distinct from i;
  end if;
  if i is null then
    insert into public.sterilization_programs(sterilizer_id,name,method,target_temperature,target_pressure,pressure_unit,expected_duration_seconds,is_default,is_active)
    values(s,p->>'name',p->>'method',(p->>'target_temperature')::numeric,(p->>'target_pressure')::numeric,p->>'pressure_unit',
      (p->>'expected_duration_seconds')::int,(p->>'is_default')::boolean,(p->>'is_active')::boolean) returning id into i;
  else
    update public.sterilization_programs set name=p->>'name',method=p->>'method',target_temperature=(p->>'target_temperature')::numeric,
      target_pressure=(p->>'target_pressure')::numeric,pressure_unit=p->>'pressure_unit',expected_duration_seconds=(p->>'expected_duration_seconds')::int,
      is_default=(p->>'is_default')::boolean,is_active=(p->>'is_active')::boolean where id=i and sterilizer_id=s;
    if not found then raise exception 'not_found' using errcode='P0002'; end if;
  end if;
  return i;
end $$;

create function private.start_cycle(p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); request_id uuid := (p->>'request_id')::uuid; device public.sterilizers;
  program public.sterilization_programs; existing uuid; c uuid; instrument_count integer; chosen_method text := trim(p->>'method');
begin
  if u is null or request_id is null then raise exception 'unauthorized' using errcode='42501'; end if;
  select * into device from public.sterilizers where id=(p->>'sterilizer_id')::uuid;
  if not private.operate(device.business_id) then raise exception 'unauthorized' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text||request_id::text,0));
  select id into existing from public.sterilization_cycles where operator_id=u and start_request_id=request_id;
  if found then return existing; end if;
  select * into device from public.sterilizers where id=device.id for update;
  if not device.is_active then raise exception 'invalid_device' using errcode='23514'; end if;
  if exists(select from public.sterilization_cycles where sterilizer_id=device.id and status='in_progress') then
    raise exception 'active_exists' using errcode='23505';
  end if;
  if chosen_method is null or length(chosen_method) not between 1 and 120 or not exists(
    select from public.businesses b where b.id=device.business_id and
      (b.preferences->'methods' ? chosen_method or device.default_method=chosen_method or p->>'program_id' is not null)
  ) then raise exception 'invalid_method' using errcode='23514'; end if;
  if p->>'program_id' is not null then
    select * into program from public.sterilization_programs
      where id=(p->>'program_id')::uuid and sterilizer_id=device.id and is_active and sterilization_programs.method=trim(p->>'method');
    if not found then raise exception 'invalid_program' using errcode='23514'; end if;
  end if;
  if coalesce(jsonb_array_length(p->'instruments'),0) not between 1 and 100 then raise exception 'invalid_instruments' using errcode='23514'; end if;
  insert into public.sterilization_cycles(business_id,sterilizer_id,operator_id,cycle_number,operator_name_snapshot,
    sterilizer_name_snapshot,sterilizer_model_snapshot,serial_number_snapshot,program_id,program_snapshot,
    sterilization_method,started_at,notes,start_request_id)
  values(device.business_id,device.id,u,
    (select coalesce(max(cycle_number),0)+1 from public.sterilization_cycles where sterilizer_id=device.id),
    (select full_name from public.profiles where id=u),device.name,device.model,device.serial_number,
    program.id,case when program.id is not null then to_jsonb(program) end,trim(p->>'method'),clock_timestamp(),
    coalesce(p->>'notes',''),request_id)
  returning id into c;
  insert into public.cycle_instruments(cycle_id,instrument_type_id,instrument_name_snapshot,quantity)
    select c,t.id,t.name,x.quantity from jsonb_to_recordset(p->'instruments') as x(id uuid,quantity int)
    join public.instrument_types t on t.id=x.id and t.business_id=device.business_id and t.is_active;
  get diagnostics instrument_count = row_count;
  if instrument_count <> jsonb_array_length(p->'instruments') then raise exception 'invalid_instruments' using errcode='23514'; end if;
  return c;
end $$;

create function private.stop_cycle(i uuid, observed_end timestamptz, cancellation text) returns uuid language plpgsql security definer set search_path = '' as $$
declare c public.sterilization_cycles; server_time timestamptz; stop_time timestamptz;
begin
  select * into c from public.sterilization_cycles where id=i and private.operate(business_id) for update;
  if not found then raise exception 'not_found' using errcode='P0002'; end if;
  if (cancellation is null and c.status in ('awaiting_results','completed')) or (cancellation is not null and c.status='cancelled') then return i; end if;
  if c.status not in ('in_progress','awaiting_results') then raise exception 'invalid_transition' using errcode='23514'; end if;
  server_time := clock_timestamp();
  stop_time := coalesce(c.ended_at,greatest(c.started_at,least(observed_end,server_time)));
  update public.sterilization_cycles set
    status=case when cancellation is null then 'awaiting_results'::public.cycle_status else 'cancelled'::public.cycle_status end,
    ended_at=stop_time, elapsed_seconds=floor(extract(epoch from stop_time-c.started_at)), cancellation_reason=cancellation
    where id=i;
  if cancellation is null and observed_end is not null then
    insert into public.cycle_audit_logs(cycle_id,user_id,operator_name,action,previous_values,new_values,reason)
      values(i,auth.uid(),(select full_name from public.profiles where id=auth.uid()),'offline_stop','{}',
        jsonb_build_object('observed_end',observed_end,'received_at',server_time,'ended_at',stop_time),'offline');
  end if;
  return i;
end $$;

create function private.record_results(i uuid,p jsonb, correction boolean) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  c public.sterilization_cycles; u uuid := auth.uid(); k uuid := (p->>'request_id')::uuid; sig text; actor text;
  fields text[] := array['control_result','actual_duration_seconds','actual_temperature','actual_pressure','pressure_unit',
    'faults','issue_description','result_notes','device_cycle_number'];
  before_values jsonb; after_values jsonb;
begin
  select * into c from public.sterilization_cycles where id=i and private.operate(business_id) for update;
  if not found then raise exception 'not_found' using errcode='P0002'; end if;
  if k is null then raise exception 'invalid_data' using errcode='23514'; end if;
  if correction then
    if exists(select from public.cycle_audit_logs where cycle_id=i and user_id=u and request_id=k) then return i; end if;
    if c.status<>'completed' or length(coalesce(trim(p->>'reason'),'')) not between 1 and 3000 then
      raise exception 'invalid_correction' using errcode='23514';
    end if;
    select jsonb_object_agg(key,value) into before_values from jsonb_each(to_jsonb(c)) where key=any(fields);
  else
    if c.status='completed' and c.finish_request_id=k and c.signed_by=u then return i; end if;
    if c.status<>'awaiting_results' then raise exception 'invalid_transition' using errcode='23514'; end if;
    sig := c.business_id::text||'/'||i::text||'/'||u::text||'/'||k::text||'.png';
    if not exists(select from storage.objects where bucket_id='signatures' and name=sig) then
      raise exception 'signature_required' using errcode='23514';
    end if;
  end if;
  update public.sterilization_cycles set status='completed',
    device_cycle_number=nullif(trim(p->>'device_cycle_number'),''),
    actual_duration_seconds=(p->>'actual_duration_seconds')::integer, actual_temperature=(p->>'actual_temperature')::numeric,
    actual_pressure=(p->>'actual_pressure')::numeric, pressure_unit=trim(p->>'pressure_unit'),
    control_result=(p->>'control_result')::public.control_result, faults=p->>'faults',
    issue_description=coalesce(trim(p->>'issue_description'),''), result_notes=coalesce(trim(p->>'result_notes'),''),
    signature_path=case when correction then c.signature_path else sig end,
    signed_by=case when correction then c.signed_by else u end,
    signed_at=case when correction then c.signed_at else clock_timestamp() end,
    finish_request_id=case when correction then c.finish_request_id else k end
  where id=i returning * into c;
  if correction then
    select full_name into actor from public.profiles where id=u;
    select jsonb_object_agg(key,value) into after_values from jsonb_each(to_jsonb(c)) where key=any(fields);
    if after_values=before_values then raise exception 'no_changes' using errcode='23514'; end if;
    insert into public.cycle_audit_logs(cycle_id,user_id,operator_name,action,previous_values,new_values,reason,request_id)
      values(i,u,actor,'correction',before_values,after_values,trim(p->>'reason'),k);
  end if;
  return i;
end $$;

create function public.setup_workspace(p jsonb) returns uuid language sql set search_path='' as $$select private.setup(p)$$;
create function public.save_program(p jsonb) returns uuid language sql set search_path='' as $$select private.save_program(p)$$;
create function public.start_cycle(p jsonb) returns uuid language sql set search_path='' as $$select private.start_cycle(p)$$;
create function public.stop_cycle(i uuid, observed_end timestamptz default null, cancellation text default null) returns uuid
language sql set search_path='' as $$select private.stop_cycle(i,observed_end,cancellation)$$;
create function public.record_results(i uuid,p jsonb,correction boolean default false) returns uuid
language sql set search_path='' as $$select private.record_results(i,p,correction)$$;

create function public.cycle_history(
  b uuid, from_time timestamptz default null, to_time timestamptz default null, s uuid default null,
  operator_name text default null, result public.control_result default null, instrument uuid default null,
  wanted_status public.cycle_status default null, search text default null, page_size int default 20, page_offset int default 0,
  instrument_aliases text[] default null
) returns jsonb language sql stable set search_path='' as $$
with filtered as (
  select c.* from public.sterilization_cycles c where c.business_id=b
    and (from_time is null or c.started_at>=from_time) and (to_time is null or c.started_at<to_time)
    and (s is null or c.sterilizer_id=s) and (operator_name is null or c.operator_name_snapshot=operator_name)
    and (result is null or c.control_result=result) and (wanted_status is null or c.status=wanted_status)
    and (instrument is null or exists(select from public.cycle_instruments ci where ci.cycle_id=c.id and ci.instrument_type_id=instrument))
    and (nullif(trim(search),'') is null or strpos(lower(concat_ws(' ',c.cycle_number,c.device_cycle_number,c.sterilizer_name_snapshot,
      c.operator_name_snapshot,c.notes,c.result_notes)), lower(trim(search)))>0 or exists(
      select from public.cycle_instruments ci where ci.cycle_id=c.id and (
        strpos(lower(ci.instrument_name_snapshot),lower(trim(search)))>0 or ci.instrument_name_snapshot=any(instrument_aliases)
      )
    ))
), page as (
  select * from filtered order by started_at desc,id desc limit least(greatest(page_size,1),250) offset greatest(page_offset,0)
)
select jsonb_build_object('total',(select count(*) from filtered),'cycles',coalesce((
  select jsonb_agg(to_jsonb(page)||jsonb_build_object('cycle_instruments',(
    select coalesce(jsonb_agg(ci order by ci.instrument_name_snapshot),'[]') from public.cycle_instruments ci where ci.cycle_id=page.id
  )) order by page.started_at desc,page.id desc) from page
),'[]'));
$$;
create function public.dashboard_counts(b uuid,from_time timestamptz,to_time timestamptz) returns jsonb
language sql stable set search_path='' as $$
select jsonb_build_object('total',count(*),'completed',count(*) filter(where status='completed'),
  'pass',count(*) filter(where status='completed' and control_result='pass'),
  'fail',count(*) filter(where status='completed' and control_result='fail'),
  'pending',count(*) filter(where status='awaiting_results' or status='completed' and control_result='not_checked'))
from public.sterilization_cycles where business_id=b and started_at>=from_time and started_at<to_time;
$$;
create function public.cycle_operators(b uuid) returns setof text language sql stable set search_path='' as $$
  select distinct operator_name_snapshot from public.sterilization_cycles where business_id=b order by 1;
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.member(uuid,public.member_role[]), private.owns(uuid), private.operate(uuid), private.setup(jsonb),
  private.save_program(jsonb), private.start_cycle(jsonb), private.stop_cycle(uuid,timestamptz,text),
  private.record_results(uuid,jsonb,boolean) to authenticated;
revoke execute on function public.setup_workspace(jsonb), public.save_program(jsonb), public.start_cycle(jsonb), public.stop_cycle(uuid,timestamptz,text),
  public.record_results(uuid,jsonb,boolean), public.cycle_history(uuid,timestamptz,timestamptz,uuid,text,public.control_result,uuid,public.cycle_status,text,int,int,text[]),
  public.dashboard_counts(uuid,timestamptz,timestamptz), public.cycle_operators(uuid) from public, anon, authenticated;
grant execute on function public.setup_workspace(jsonb), public.save_program(jsonb), public.start_cycle(jsonb), public.stop_cycle(uuid,timestamptz,text),
  public.record_results(uuid,jsonb,boolean), public.cycle_history(uuid,timestamptz,timestamptz,uuid,text,public.control_result,uuid,public.cycle_status,text,int,int,text[]),
  public.dashboard_counts(uuid,timestamptz,timestamptz), public.cycle_operators(uuid) to authenticated;
