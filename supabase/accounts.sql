-- Apply after collaboration.sql. All schema and policy changes commit together.
begin;
set local lock_timeout = '5s';

-- Preserve the original library and keep tenant checks inside the database.
alter table atlas_private.trips add column owner_id uuid;
update atlas_private.trips set owner_id=(select id from atlas_private.owner);
alter table atlas_private.trips alter column owner_id set not null;
create index atlas_trips_owner on atlas_private.trips(owner_id);
create table atlas_private.members(id uuid primary key references auth.users(id) on delete cascade, joined timestamptz default now());
insert into atlas_private.members(id) select id from atlas_private.owner;
create table atlas_private.grants(
 trip uuid references atlas_private.trips on delete cascade,
 member uuid references atlas_private.members on delete cascade,
 editing boolean not null, primary key(trip,member)
);
create index atlas_received on atlas_private.grants(member);
create table atlas_private.invitations(
 id uuid primary key default gen_random_uuid(), email text unique not null,
 digest bytea not null, expires timestamptz not null
);
revoke all on all tables in schema atlas_private from public,anon,authenticated;

create function atlas_private.require_member() returns uuid language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from atlas_private.members where id=auth.uid()) then raise exception 'Sign in to your Atlas account'; end if;
 return auth.uid();
end$$;
create function atlas_private.own(tid uuid) returns void language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from atlas_private.trips where id=tid and owner_id=atlas_private.require_member()) then raise exception 'Trip owner required'; end if;
end$$;
create function atlas_private.allowed(t atlas_private.trips, code uuid, writing boolean) returns boolean language sql stable security definer set search_path='' as $$
select case when code is not null then coalesce(t.editor=code or (not writing and t.viewer=code),false)
 else exists(select 1 from atlas_private.grants g where g.trip=t.id and g.member=auth.uid() and (not writing or g.editing)) end
$$;

-- The fast path reads IDs and revisions without materialising plan or private_data.
create function public.atlas_delta(known jsonb, profile uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid:=atlas_private.require_member();
begin
 if who is distinct from profile then raise exception 'Account changed'; end if;
 return jsonb_build_object(
 'admin',exists(select 1 from atlas_private.owner where id=who),
 'rows',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'rev',t.rev,'room',t.room,'viewer',t.viewer,'editor',t.editor,'device',t.device,
 'collaborators',exists(select 1 from atlas_private.grants g where g.trip=t.id)) ||
 case when known->>t.id::text=t.rev::text then '{}'::jsonb else jsonb_build_object('plan',t.plan,'private_data',t.private_data) end)
 from atlas_private.trips t where t.owner_id=who),'[]'::jsonb),
 'shared',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'title',t.plan->>'title','editing',g.editing)) from atlas_private.grants g join atlas_private.trips t on t.id=g.trip where g.member=who),'[]'::jsonb));
end$$;
create function public.atlas_follow(access_id uuid, editing boolean, shared_id uuid, known integer) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('id',t.id,'rev',t.rev,'room',t.room) ||
 case when t.rev=known then '{}'::jsonb else jsonb_build_object('plan',t.plan) end
 from atlas_private.trips t where
 (case when access_id is null then t.id=shared_id and atlas_private.allowed(t,null,editing)
 else (case when editing then t.editor else t.viewer end)=access_id end)
$$;

-- Existing clients remain isolated during rollout.
create or replace function public.atlas_list() returns jsonb language plpgsql security definer set search_path='' as $$
begin perform atlas_private.assert_owner();return (select coalesce(jsonb_agg(to_jsonb(t)),'[]') from atlas_private.trips t where owner_id=auth.uid());end$$;
create or replace function public.atlas_save(trip_id uuid,expected int,new_plan jsonb,new_private jsonb) returns int language plpgsql security definer set search_path='' as $$
declare version int; who uuid:=atlas_private.require_member();
begin
 if expected=0 then insert into atlas_private.trips(id,plan,private_data,owner_id) values(trip_id,new_plan,new_private,who) on conflict do nothing returning rev into version;
 else update atlas_private.trips set plan=new_plan,private_data=new_private,rev=rev+1 where id=trip_id and owner_id=who and rev=expected returning rev into version;
 end if;
 if version is null then raise exception 'Revision conflict';end if;
 return version;
end$$;
create function public.atlas_commit(profile uuid,trip_id uuid,expected int,new_plan jsonb,new_private jsonb) returns int language plpgsql security definer set search_path='' as $$
begin
 if profile is distinct from auth.uid() then raise exception 'Account changed'; end if;
 return public.atlas_save(trip_id,expected,new_plan,new_private);
end$$;

create function public.atlas_contribute(shared_id uuid,expected int,new_plan jsonb) returns int language plpgsql security definer set search_path='' as $$
declare version int;
begin
 if jsonb_typeof(new_plan->'stops') is distinct from 'array' or jsonb_typeof(new_plan->'title') is distinct from 'string' or pg_column_size(new_plan)>10000000 then raise exception 'Invalid edit';end if;
 update atlas_private.trips t set plan=jsonb_set(new_plan,'{photos}',coalesce(t.plan->'photos','[]')),rev=rev+1
 where t.id=shared_id and atlas_private.allowed(t,null,true) and t.rev=expected and (new_plan->>'id')=t.id::text returning rev into version;
 if version is null then raise exception 'Revision conflict or access revoked';end if;
 return version;
end$$;
create or replace function public.atlas_access(trip_id uuid,kind text,enabled boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare code uuid:=case when enabled then gen_random_uuid() else null end;
begin perform atlas_private.own(trip_id);
 update atlas_private.trips set viewer=case when kind='viewer' then code else viewer end,
 editor=case when kind='editor' then code else editor end,
 device=case when kind='device' then code else device end where id=trip_id and owner_id=auth.uid();
 return code;end$$;
create or replace function public.atlas_delete(trip_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin perform atlas_private.own(trip_id);delete from atlas_private.trips where id=trip_id and owner_id=auth.uid();end$$;

-- Sequence numbers include late GPS packets, even with old timestamps.
alter table atlas_private.fixes add column seq bigint generated always as identity;
create index atlas_latest on atlas_private.fixes(trip,seq);
create function public.atlas_positions(trip_id uuid, after_seq bigint) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin perform atlas_private.own(trip_id);
 return (select coalesce(jsonb_agg(jsonb_build_array(lon,lat,recorded,seq) order by seq),'[]') from atlas_private.fixes where trip=trip_id and seq>after_seq);
end$$;
create or replace function public.atlas_track(trip_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin perform atlas_private.own(trip_id);
 return (select coalesce(jsonb_agg(jsonb_build_array(lon,lat,recorded) order by recorded),'[]') from atlas_private.fixes where trip=trip_id);
end$$;
create or replace function atlas_private.check_album(trip_id uuid,access_id uuid,writing boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from atlas_private.trips t where t.id=trip_id and
 ((access_id is null and t.owner_id=auth.uid() and exists(select 1 from atlas_private.members where id=t.owner_id))
 or atlas_private.allowed(t,access_id,writing))) then raise exception 'Album access denied'; end if;
end$$;
create or replace function public.atlas_remove_photo(trip_id uuid,photo_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin perform atlas_private.own(trip_id);
 delete from atlas_private.photos p where p.id=photo_id and p.trip=trip_id;
end$$;
-- Only the original administrator can issue membership invitations.
create function public.atlas_invites() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin perform atlas_private.assert_owner();
 return jsonb_build_object('pending',coalesce((select jsonb_agg(jsonb_build_object('id',id,'email',email,'expires',expires) order by expires desc) from atlas_private.invitations where expires>now()),'[]'),
 'members',(select count(*) from atlas_private.members),
 'database',pg_database_size(current_database()),
 'photos',(select count(*) from atlas_private.photos),
 'trips',(select count(*) from atlas_private.trips));
end$$;
create function public.atlas_invite(address text) returns uuid language plpgsql security definer set search_path='' as $$
declare code uuid:=gen_random_uuid(); recipient text:=lower(trim(address));
begin perform atlas_private.assert_owner();
 if recipient is null or recipient !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or length(recipient)>254 then raise exception 'Enter an email address';end if;
 if exists(select 1 from auth.users where lower(email)=recipient) then raise exception 'This person already has an account'; end if;
 delete from atlas_private.invitations where expires<=now();
 insert into atlas_private.invitations(email,digest,expires) values(recipient,sha256(convert_to(code::text,'UTF8')),now()+interval '7 days')
 on conflict(email) do update set digest=excluded.digest, expires=excluded.expires,id=gen_random_uuid();
 return code;
end$$;
create function public.atlas_cancel(invitation uuid) returns void language plpgsql security definer set search_path='' as $$
begin perform atlas_private.assert_owner();delete from atlas_private.invitations where id=invitation; end$$;
create function public.atlas_ticket(code uuid,address text) returns uuid language sql security definer stable set search_path='' as $$
 select id from atlas_private.invitations where email=lower(trim(address)) and expires>now() and digest=sha256(convert_to(code::text,'UTF8'))
$$;
-- A ticket comes from the admin API's app_metadata, never editable user_metadata.
-- Final consumption is in the same transaction as Auth creation.
create function atlas_private.enroll() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.raw_app_meta_data->>'atlas_ticket' is null then return new; end if;
 delete from atlas_private.invitations where id=(new.raw_app_meta_data->>'atlas_ticket')::uuid and email=lower(new.email) and expires>now();
 if not found then raise exception 'Invitation unavailable'; end if;
 insert into atlas_private.members(id) values(new.id);
 return new;
end$$;
create trigger atlas_enroll after insert on auth.users for each row execute function atlas_private.enroll();

create function public.atlas_people(trip_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin perform atlas_private.own(trip_id);
 return (select coalesce(jsonb_agg(jsonb_build_object('email',u.email,'editing',g.editing)),'[]') from atlas_private.grants g join auth.users u on u.id=g.member where g.trip=trip_id);
end$$;
create function public.atlas_share(trip_id uuid,address text,permission text) returns void language plpgsql security definer set search_path='' as $$
declare recipient uuid;
begin perform atlas_private.own(trip_id);
 select m.id into recipient from atlas_private.members m join auth.users u on u.id=m.id where lower(u.email)=lower(trim(address)) and m.id<>auth.uid();
 if recipient is null then raise exception 'Enter another active Atlas member’s email'; end if;
 if permission='remove' then
   delete from atlas_private.grants where trip=trip_id and member=recipient;
 elsif permission in ('view','edit') then
   insert into atlas_private.grants(trip,member,editing) values(trip_id,recipient,permission='edit')
   on conflict(trip,member) do update set editing=excluded.editing;
 else raise exception 'Choose a permission'; end if;
 update atlas_private.trips set room=gen_random_uuid() where id=trip_id and owner_id=auth.uid();
end$$;
revoke all on function public.atlas_ticket(uuid,text) from public,anon,authenticated;
grant execute on function public.atlas_ticket(uuid,text) to service_role;
revoke all on function atlas_private.enroll(),atlas_private.own(uuid),atlas_private.require_member(),atlas_private.allowed(atlas_private.trips,uuid,boolean) from public,anon,authenticated;
revoke all on function public.atlas_delta(jsonb,uuid),public.atlas_commit(uuid,uuid,int,jsonb,jsonb),public.atlas_contribute(uuid,int,jsonb),public.atlas_positions(uuid,bigint),public.atlas_invites(),public.atlas_invite(text),public.atlas_cancel(uuid),public.atlas_people(uuid),public.atlas_share(uuid,text,text) from public,anon;
grant execute on function public.atlas_delta(jsonb,uuid),public.atlas_commit(uuid,uuid,int,jsonb,jsonb),public.atlas_contribute(uuid,int,jsonb),public.atlas_positions(uuid,bigint),public.atlas_invites(),public.atlas_invite(text),public.atlas_cancel(uuid),public.atlas_people(uuid),public.atlas_share(uuid,text,text) to authenticated;
grant execute on function public.atlas_follow(uuid,boolean,uuid,int) to anon,authenticated;
commit;
