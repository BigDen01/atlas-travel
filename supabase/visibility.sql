-- Personal visibility, independent of trip revisions and sharing permissions.
begin;
create table atlas_private.hidden_trips (
 member uuid references atlas_private.members(id) on delete cascade,
 trip uuid references atlas_private.trips(id) on delete cascade,
 primary key(member,trip)
);
alter table atlas_private.hidden_trips enable row level security;
revoke all on atlas_private.hidden_trips from public,anon,authenticated;

create function public.atlas_visibility(profile uuid,trip_id uuid,hidden boolean)
returns void language plpgsql security definer set search_path='' as $$
declare who uuid:=atlas_private.require_member();
begin
 if who is distinct from profile then raise exception 'Account changed'; end if;
 if hidden and exists(select from atlas_private.trips t where t.id=trip_id and
   (t.owner_id=who or atlas_private.allowed(t,null,false))) then
   insert into atlas_private.hidden_trips values(who,trip_id) on conflict do nothing;
 else
   delete from atlas_private.hidden_trips h where h.member=who and h.trip=trip_id;
 end if;
end$$;

create function public.atlas_library(known jsonb,profile uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select public.atlas_delta(known,profile) || jsonb_build_object('hidden',array(
   select h.trip from atlas_private.hidden_trips h join atlas_private.trips t on t.id=h.trip
   where h.member=auth.uid() and (t.owner_id=h.member or atlas_private.allowed(t,null,false))
 ));
$$;
revoke all on function public.atlas_visibility(uuid,uuid,boolean),public.atlas_library(jsonb,uuid) from public,anon;
grant execute on function public.atlas_visibility(uuid,uuid,boolean),public.atlas_library(jsonb,uuid) to authenticated;
commit;
