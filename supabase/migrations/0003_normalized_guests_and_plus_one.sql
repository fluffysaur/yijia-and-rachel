-- Migration 0003: Normalize invite_guests with first-class +1 support and unified attendance/check-in

create table if not exists invite_guests (
  id uuid primary key default gen_random_uuid(),
  invite_group_id uuid not null references invite_groups(id) on delete cascade,
  sort_order integer not null default 0,
  name text not null,
  is_plus_one boolean not null default false,
  custom_name text,
  church_invited boolean not null default true,
  dinner_invited boolean not null default false,
  church_attending boolean not null default false,
  dinner_attending boolean not null default false,
  dinner_meal text not null default 'Standard (Chinese Banquet)'
    check (dinner_meal in ('Standard (Chinese Banquet)', 'Halal', 'Vegetarian')),
  dietary_preference text not null default '',
  remarks text not null default '',
  church_checked_in boolean not null default false,
  dinner_checked_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists invite_guests_group_order_idx
  on invite_guests (invite_group_id, sort_order);

alter table invite_guests enable row level security;

drop policy if exists "Admins can manage invite guests" on invite_guests;
create policy "Admins can manage invite guests" on invite_guests
  for all to authenticated using (is_admin()) with check (is_admin());

grant select, insert, update, delete on table invite_guests to authenticated, service_role;

-- Backfill existing invite_groups into invite_guests if legacy columns exist
do $$
declare
  grp record;
  all_names text[];
  g_name text;
  idx integer;
  rsvp_id uuid;
  v_church_attending boolean;
  v_dinner_attending boolean;
  v_church_dietary text;
  v_dinner_dietary text;
  v_dinner_meal text;
  c_checked text[];
  d_checked text[];
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'invite_groups' and column_name = 'guest_names'
  ) then
    for grp in select * from invite_groups loop
      rsvp_id := null;
      select id into rsvp_id from rsvp_responses where invite_group_id = grp.id;

      c_checked := '{}';
      select coalesce(checked_in_names, '{}') into c_checked
      from check_ins where invite_group_id = grp.id and event_type = 'ceremony';

      d_checked := '{}';
      select coalesce(checked_in_names, '{}') into d_checked
      from check_ins where invite_group_id = grp.id and event_type = 'dinner';

      select array_agg(distinct n) into all_names
      from unnest(coalesce(grp.guest_names, '{}') || coalesce(grp.dinner_guest_names, '{}')) as n
      where length(trim(n)) > 0;

      idx := 0;
      if all_names is not null then
        foreach g_name in array all_names loop
          v_church_attending := false;
          v_dinner_attending := false;
          v_church_dietary := null;
          v_dinner_dietary := null;
          v_dinner_meal := 'Standard (Chinese Banquet)';

          if rsvp_id is not null then
            select true, nullif(dietary_preference, '')
            into v_church_attending, v_church_dietary
            from ceremony_attendees
            where rsvp_response_id = rsvp_id and attendee_label = g_name
            limit 1;

            v_church_attending := coalesce(v_church_attending, false);

            select
              true,
              nullif(dietary_preference, ''),
              case
                when meal_option::text in ('Halal', 'Vegetarian') then meal_option::text
                else 'Standard (Chinese Banquet)'
              end
            into v_dinner_attending, v_dinner_dietary, v_dinner_meal
            from dinner_attendees
            where rsvp_response_id = rsvp_id and attendee_label = g_name
            limit 1;

            v_dinner_attending := coalesce(v_dinner_attending, false);
            v_dinner_meal := coalesce(v_dinner_meal, 'Standard (Chinese Banquet)');
          end if;

          insert into invite_guests (
            invite_group_id,
            sort_order,
            name,
            is_plus_one,
            church_invited,
            dinner_invited,
            church_attending,
            dinner_attending,
            dinner_meal,
            dietary_preference,
            church_checked_in,
            dinner_checked_in
          ) values (
            grp.id,
            idx,
            g_name,
            false,
            g_name = any(coalesce(grp.guest_names, '{}')),
            g_name = any(coalesce(grp.dinner_guest_names, '{}')),
            v_church_attending,
            v_dinner_attending,
            v_dinner_meal,
            coalesce(v_dinner_dietary, v_church_dietary, ''),
            g_name = any(coalesce(c_checked, '{}')),
            g_name = any(coalesce(d_checked, '{}'))
          );

          idx := idx + 1;
        end loop;
      end if;
    end loop;
  end if;
end $$;

-- Drop legacy functions before dropping legacy columns/tables
drop function if exists search_invite_groups(text);
drop function if exists get_public_rsvp(uuid);
drop function if exists submit_guest_rsvp(jsonb);

-- Drop legacy tables and columns
drop table if exists ceremony_attendees cascade;
drop table if exists dinner_attendees cascade;
drop table if exists check_ins cascade;

alter table invite_groups
  drop column if exists guest_names,
  drop column if exists dinner_guest_names,
  drop column if exists ceremony_allowed_count,
  drop column if exists dinner_allowed_count;

alter table rsvp_responses
  drop column if exists ceremony_attending_count,
  drop column if exists dinner_attending_count;

-- Helper to serialize an invite group with its ordered guests
create or replace function get_invite_group_guests_json(p_invite_group_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', g.id,
        'sortOrder', g.sort_order,
        'name', g.name,
        'isPlusOne', g.is_plus_one,
        'customName', g.custom_name,
        'churchInvited', g.church_invited,
        'dinnerInvited', g.dinner_invited,
        'churchAttending', g.church_attending,
        'dinnerAttending', g.dinner_attending,
        'dinnerMeal', g.dinner_meal,
        'dietaryPreference', g.dietary_preference,
        'remarks', g.remarks,
        'churchCheckedIn', g.church_checked_in,
        'dinnerCheckedIn', g.dinner_checked_in
      )
      order by g.sort_order, g.created_at
    ),
    '[]'::jsonb
  )
  from invite_guests g
  where g.invite_group_id = p_invite_group_id;
$$;

create or replace function search_invite_groups(search_text text)
returns table (
  id uuid,
  group_name text,
  guests jsonb,
  notes text,
  has_submitted boolean
)
language sql
security definer
set search_path = public
as $$
  select
    ig.id,
    ig.group_name,
    get_invite_group_guests_json(ig.id) as guests,
    null::text as notes,
    exists(select 1 from rsvp_responses rr where rr.invite_group_id = ig.id) as has_submitted
  from invite_groups ig
  where length(trim(search_text)) >= 2
    and (
      ig.normalized_name like '%' || lower(trim(search_text)) || '%'
      or exists (
        select 1 from invite_guests g
        where g.invite_group_id = ig.id
          and (
            lower(g.name) like '%' || lower(trim(search_text)) || '%'
            or lower(coalesce(g.custom_name, '')) like '%' || lower(trim(search_text)) || '%'
          )
      )
    )
  order by ig.group_name
  limit 8;
$$;

create or replace function get_public_rsvp(p_invite_group_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  invite_record jsonb;
  response_record jsonb;
begin
  select to_jsonb(ig.*) - 'invite_password' || jsonb_build_object(
    'guests', get_invite_group_guests_json(ig.id),
    'has_submitted', exists(select 1 from rsvp_responses rr where rr.invite_group_id = ig.id)
  )
  into invite_record
  from invite_groups ig
  where ig.id = p_invite_group_id;

  select to_jsonb(rr.*)
  into response_record
  from rsvp_responses rr
  where rr.invite_group_id = p_invite_group_id;

  return jsonb_build_object(
    'invite_group', invite_record,
    'rsvp_response', response_record
  );
end;
$$;

create or replace function submit_guest_rsvp(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  invite_record invite_groups%rowtype;
  response_record rsvp_responses%rowtype;
  existing_response_id uuid;
  deadline_value text;
  guest_row jsonb;
  db_guest invite_guests%rowtype;
  v_church boolean;
  v_dinner boolean;
  v_custom_name text;
  v_meal text;
  audit_action text;
begin
  select value into deadline_value from site_settings where key = 'rsvp_deadline';
  if deadline_value is not null and now() >= deadline_value::timestamptz then
    raise exception 'The RSVP deadline has passed. Please contact us for changes.';
  end if;

  select * into invite_record from invite_groups where id = (payload->>'invite_group_id')::uuid;
  if invite_record.id is null then
    raise exception 'Invite group not found';
  end if;

  if length(trim(coalesce(payload->>'responder_name', ''))) = 0 then
    raise exception 'Responder name is required';
  end if;

  select id into existing_response_id from rsvp_responses where invite_group_id = invite_record.id;
  audit_action := case when existing_response_id is null then 'submitted' else 'updated' end;

  insert into rsvp_responses (
    invite_group_id,
    responder_name,
    general_notes,
    locked_for_guest_edit,
    updated_at
  )
  values (
    invite_record.id,
    trim(payload->>'responder_name'),
    coalesce(payload->>'general_notes', ''),
    true,
    now()
  )
  on conflict (invite_group_id) do update set
    responder_name = excluded.responder_name,
    general_notes = excluded.general_notes,
    locked_for_guest_edit = true,
    updated_at = now()
  returning * into response_record;

  -- Reset attendance for all guests in group before applying submitted guest selections
  update invite_guests
  set church_attending = false,
      dinner_attending = false,
      updated_at = now()
  where invite_group_id = invite_record.id;

  for guest_row in select * from jsonb_array_elements(coalesce(payload->'guests', '[]'::jsonb))
  loop
    select * into db_guest
    from invite_guests
    where id = (guest_row->>'guestId')::uuid
      and invite_group_id = invite_record.id;

    if db_guest.id is null then
      raise exception 'Guest not found in invite group';
    end if;

    v_church := coalesce((guest_row->>'churchAttending')::boolean, false);
    v_dinner := coalesce((guest_row->>'dinnerAttending')::boolean, false);
    v_custom_name := nullif(trim(coalesce(guest_row->>'customName', '')), '');
    v_meal := case
      when guest_row->>'dinnerMeal' in ('Halal', 'Vegetarian') then guest_row->>'dinnerMeal'
      else 'Standard (Chinese Banquet)'
    end;

    if v_church and not db_guest.church_invited then
      raise exception 'Guest is not invited to church ceremony';
    end if;

    if v_dinner and not db_guest.dinner_invited then
      raise exception 'Guest is not invited to dinner banquet';
    end if;

    if db_guest.is_plus_one and (v_church or v_dinner) and v_custom_name is null then
      raise exception 'Please enter a name for your +1 guest';
    end if;

    update invite_guests
    set church_attending = v_church,
        dinner_attending = v_dinner,
        custom_name = case when db_guest.is_plus_one then v_custom_name else db_guest.custom_name end,
        dinner_meal = v_meal,
        dietary_preference = coalesce(guest_row->>'dietaryPreference', ''),
        updated_at = now()
    where id = db_guest.id;
  end loop;

  insert into rsvp_audit_log (invite_group_id, rsvp_response_id, actor_type, action, snapshot)
  values (invite_record.id, response_record.id, 'guest', audit_action, payload);

  return get_public_rsvp(invite_record.id);
end;
$$;

grant execute on function search_invite_groups(text) to anon, authenticated;
grant execute on function get_public_rsvp(uuid) to anon, authenticated;
grant execute on function submit_guest_rsvp(jsonb) to anon, authenticated;
