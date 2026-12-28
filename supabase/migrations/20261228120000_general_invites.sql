-- Issue #172: general invite links. One link is shared with a whole group; every reply becomes a normal
-- invite. Run on the live DB before merging.
--
-- church_request / dinner_request hold what a guest asked for but has not been given. A person with a request
-- is neither invited to nor attending that event yet, so no count, table, check-in or Notion push sees them.
-- invite_groups.mobile is for the couple only: it is never sent to Notion or written to the audit log.

create table if not exists public.general_invites (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  code text not null unique,
  category text,
  includes_dinner boolean not null default false,
  extra_adults integer not null default 1 check (extra_adults >= 0),
  church_children text not null default 'welcome'
    check (church_children in ('welcome', 'ask', 'adults_only')),
  dinner_children text not null default 'ask'
    check (dinner_children in ('welcome', 'ask', 'adults_only')),
  church_seat_limit integer check (church_seat_limit >= 0),
  dinner_seat_limit integer check (dinner_seat_limit >= 0),
  message text not null default '',
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.general_invites enable row level security;
revoke all on table public.general_invites from anon, authenticated;
grant select, insert, update, delete on table public.general_invites to service_role;

alter table public.invite_groups
  add column if not exists general_invite_id uuid references public.general_invites(id) on delete set null,
  add column if not exists mobile text,
  add column if not exists submission_key uuid unique,
  add column if not exists duplicate_dismissed_ids uuid[] not null default '{}';

create index if not exists invite_groups_general_invite_id_idx
  on public.invite_groups (general_invite_id);

alter table public.invite_guests
  add column if not exists child_age smallint check (child_age between 0 and 11),
  add column if not exists church_request text check (church_request in ('requested', 'declined')),
  add column if not exists dinner_request text check (dinner_request in ('requested', 'declined'));

-- Save one reply (a new invite, or an edit of an existing one) in a single transaction.
--
-- The rules (who is confirmed, who is only requested) are worked out by the server in
-- api/admin/_lib/generalReply.js from the link and the seats it just read. This function locks the link, so
-- replies to one link are saved one at a time, and saves only if what the server read is still true. If the
-- link, a limited event's seats or the invite's people changed meanwhile it returns 'changed' and writes
-- nothing; the server reads again and retries. Two replies therefore can't both take the last seat.
--
-- Returns {"status": "saved" | "duplicate" | "changed" | "closed" | "deadline" | "not_found",
--          "invite_group_id": uuid when saved or duplicate}.
create or replace function public.save_general_reply(payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_link public.general_invites%rowtype;
  v_group public.invite_groups%rowtype;
  v_group_id uuid := (payload->>'invite_group_id')::uuid;
  v_is_new boolean := payload->>'invite_group_id' is null;
  v_deadline text;
  v_people jsonb;
  v_church_seats integer;
  v_dinner_seats integer;
  v_response_id uuid;
  v_person jsonb;
begin
  -- Every reply to this link waits here for the one before it to finish.
  select * into v_link
  from public.general_invites
  where id = (payload->>'general_invite_id')::uuid
  for update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_is_new then
    if payload->>'submission_key' is null then
      raise exception 'A new reply needs a submission key';
    end if;
    -- The same reply sent twice: hand back the invite the first one made.
    select * into v_group
    from public.invite_groups
    where submission_key = (payload->>'submission_key')::uuid;
    if found then
      if v_group.general_invite_id is distinct from v_link.id then
        return jsonb_build_object('status', 'not_found');
      end if;
      return jsonb_build_object('status', 'duplicate', 'invite_group_id', v_group.id);
    end if;
    if v_link.closed_at is not null then
      return jsonb_build_object('status', 'closed');
    end if;
  else
    select * into v_group
    from public.invite_groups
    where id = v_group_id and general_invite_id = v_link.id
    for update;
    if not found then
      return jsonb_build_object('status', 'not_found');
    end if;
  end if;

  select s.value into v_deadline from public.site_settings s where s.key = 'rsvp_deadline';
  if v_deadline is not null and now() >= v_deadline::timestamptz then
    return jsonb_build_object('status', 'deadline');
  end if;

  if v_link.updated_at is distinct from (payload->>'expected_link_updated_at')::timestamptz then
    return jsonb_build_object('status', 'changed');
  end if;

  if not v_is_new then
    -- An admin decision or edit since the server read this invite must not be overwritten.
    perform 1 from public.invite_guests g where g.invite_group_id = v_group_id for update;
    select coalesce(
      jsonb_object_agg(
        g.id::text,
        jsonb_build_array(
          g.church_invited, g.church_attending, g.church_request,
          g.dinner_invited, g.dinner_attending, g.dinner_request
        )
      ),
      '{}'::jsonb
    )
    into v_people
    from public.invite_guests g
    where g.invite_group_id = v_group_id;
    if v_people is distinct from payload->'expected_people' then
      return jsonb_build_object('status', 'changed');
    end if;
  end if;

  select
    count(*) filter (where g.church_attending),
    count(*) filter (where g.dinner_attending)
  into v_church_seats, v_dinner_seats
  from public.invite_guests g
  join public.invite_groups i on i.id = g.invite_group_id
  where i.general_invite_id = v_link.id;
  if (v_link.church_seat_limit is not null
      and v_church_seats is distinct from (payload->>'expected_church_seats')::integer)
    or (v_link.dinner_seat_limit is not null
      and v_dinner_seats is distinct from (payload->>'expected_dinner_seats')::integer)
  then
    return jsonb_build_object('status', 'changed');
  end if;

  if v_is_new then
    insert into public.invite_groups (
      group_name, normalized_name, invite_password, category, sort_order,
      general_invite_id, mobile, submission_key
    )
    values (
      payload->>'group_name',
      payload->>'normalized_name',
      payload->>'invite_password',
      v_link.category,
      coalesce(
        (select max(i.sort_order) + 1 from public.invite_groups i where i.category is not distinct from v_link.category),
        0
      ),
      v_link.id,
      payload->>'mobile',
      (payload->>'submission_key')::uuid
    )
    returning id into v_group_id;
  else
    update public.invite_groups
    set normalized_name = payload->>'normalized_name',
        -- Left alone unless the edit sent a number (or null to clear it); the note below likewise.
        mobile = case when payload ? 'mobile' then payload->>'mobile' else mobile end,
        updated_at = now()
    where id = v_group_id;
  end if;

  insert into public.rsvp_responses (invite_group_id, responder_name, general_notes, locked_for_guest_edit, updated_at)
  values (v_group_id, payload->>'responder_name', coalesce(payload->>'general_notes', ''), true, now())
  on conflict (invite_group_id) do update set
    responder_name = excluded.responder_name,
    general_notes = case
      when payload ? 'general_notes' then excluded.general_notes
      else rsvp_responses.general_notes
    end,
    locked_for_guest_edit = true,
    updated_at = now()
  returning id into v_response_id;

  -- Only added guests and children can be taken off a reply, never the main guest.
  delete from public.invite_guests g
  where g.invite_group_id = v_group_id
    and g.is_plus_one
    and g.id in (
      select r.guest_id::uuid
      from jsonb_array_elements_text(coalesce(payload->'removed_guest_ids', '[]'::jsonb)) as r(guest_id)
    );

  for v_person in select p.person from jsonb_array_elements(payload->'people') as p(person)
  loop
    if v_person->>'id' is null then
      insert into public.invite_guests (
        invite_group_id, sort_order, name, is_plus_one, slot_type, custom_name, child_age,
        church_invited, church_attending, church_request,
        dinner_invited, dinner_attending, dinner_request,
        dinner_meal, dietary_preference, notion_sync_pending
      )
      values (
        v_group_id,
        (v_person->>'sort_order')::integer,
        v_person->>'name',
        (v_person->>'is_plus_one')::boolean,
        v_person->>'slot_type',
        v_person->>'custom_name',
        (v_person->>'child_age')::smallint,
        (v_person->>'church_invited')::boolean,
        (v_person->>'church_attending')::boolean,
        v_person->>'church_request',
        (v_person->>'dinner_invited')::boolean,
        (v_person->>'dinner_attending')::boolean,
        v_person->>'dinner_request',
        v_person->>'dinner_meal',
        v_person->>'dietary_preference',
        coalesce((v_person->>'notion_sync_pending')::boolean, false)
      );
    else
      update public.invite_guests g
      set custom_name = v_person->>'custom_name',
          child_age = (v_person->>'child_age')::smallint,
          church_invited = (v_person->>'church_invited')::boolean,
          church_attending = (v_person->>'church_attending')::boolean,
          church_request = v_person->>'church_request',
          dinner_invited = (v_person->>'dinner_invited')::boolean,
          dinner_attending = (v_person->>'dinner_attending')::boolean,
          dinner_request = v_person->>'dinner_request',
          dinner_meal = v_person->>'dinner_meal',
          dietary_preference = v_person->>'dietary_preference',
          updated_at = now()
      where g.id = (v_person->>'id')::uuid and g.invite_group_id = v_group_id;
    end if;
  end loop;

  insert into public.rsvp_audit_log (invite_group_id, rsvp_response_id, actor_type, action, snapshot)
  values (
    v_group_id,
    v_response_id,
    'guest',
    case when v_is_new then 'submitted' else 'updated' end,
    payload - 'mobile' - 'invite_password' - 'submission_key' - 'expected_people'
  );

  return jsonb_build_object('status', 'saved', 'invite_group_id', v_group_id);
end;
$$;

revoke execute on function public.save_general_reply(jsonb) from public, anon, authenticated;
grant execute on function public.save_general_reply(jsonb) to service_role;
