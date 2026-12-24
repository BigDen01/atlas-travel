-- Run once in a new, dedicated Supabase project. Add the sole owner's
-- Auth user first (Authentication > Users > Add user > Create new user).
-- Disable public signup. Setup refuses to choose between multiple users.
begin;
create schema if not exists atlas_private;
revoke all on schema atlas_private from public, anon, authenticated;
create table atlas_private.owner (id uuid primary key);
do $$begin
 if (select count(*) from auth.users) <> 1 then raise exception 'Create exactly one owner in Authentication before setup'; end if;
 insert into atlas_private.owner select id from auth.users;
end$$;
create table atlas_private.trips (
 id uuid primary key,rev integer not null default 1, plan jsonb not null, private_data jsonb not null,
 viewer uuid unique,editor uuid unique,device uuid unique
);
create table atlas_private.fixes (
 trip uuid references atlas_private.trips(id) on delete cascade, recorded timestamptz not null,lat double precision check(lat between -90 and 90),lon double precision check(lon between -180 and 180),primary key(trip, recorded)
);
revoke all on all tables in schema atlas_private from public, anon, authenticated;
create function atlas_private.assert_owner() returns void language plpgsql security definer set search_path='' as $$
begin
if not exists(select 1 from atlas_private.owner where id=auth.uid()) then raise exception 'Owner sign-in required'; end if;
end$$;
create function public.atlas_list() returns jsonb language plpgsql security definer set search_path='' as $$
begin perform atlas_private.assert_owner();return (select coalesce(jsonb_agg(to_jsonb(t)),'[]') from atlas_private.trips t);end$$;
create function public.atlas_save(trip_id uuid,expected int,new_plan jsonb,new_private jsonb) returns int language plpgsql security definer set search_path='' as $$
declare version int;
begin perform atlas_private.assert_owner();
if expected=0 then insert into atlas_private.trips(id,plan,private_data) values(trip_id,new_plan,new_private) on conflict do nothing returning rev into version;
else update atlas_private.trips set plan=new_plan,private_data=new_private,rev=rev+1 where id=trip_id and rev=expected returning rev into version;
end if;
if version is null then raise exception 'Revision conflict';end if;
return version;end$$;
create function public.atlas_access(trip_id uuid,kind text,enabled boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare code uuid:=case when enabled then gen_random_uuid() else null end;
begin perform atlas_private.assert_owner();
update atlas_private.trips set viewer=case when kind='viewer' then code else viewer end,
editor=case when kind='editor' then code else editor end,
device=case when kind='device' then code else device end where id=trip_id;
if not found then raise exception 'Sync the trip first';end if;return code;end$$;
create function public.atlas_read(access_id uuid,editing boolean) returns jsonb language sql security definer set search_path='' as $$
select jsonb_build_object('id',id,'rev',rev,'plan',plan) from atlas_private.trips
where (case when editing then editor else viewer end)=access_id
$$;
create function public.atlas_edit(access_id uuid,expected int,new_plan jsonb) returns int language plpgsql security definer set search_path='' as $$
declare version int;
begin
if jsonb_typeof(new_plan->'stops') is distinct from 'array' or jsonb_typeof(new_plan->'title') is distinct from 'string' or pg_column_size(new_plan)>10000000 then raise exception 'Invalid edit';end if;
update atlas_private.trips set plan=jsonb_set(new_plan,'{photos}',coalesce(plan->'photos','[]')),rev=rev+1
where editor=access_id and rev=expected and (new_plan->>'id')=id::text returning rev into version;
if version is null then raise exception 'Revision conflict or access revoked';end if;return version;end$$;
create function public.atlas_delete(trip_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin perform atlas_private.assert_owner();delete from atlas_private.trips where id=trip_id;end$$;
create function public.atlas_point(device_id uuid,stamp timestamptz,x double precision,y double precision) returns void language plpgsql security definer set search_path='' as $$
begin insert into atlas_private.fixes(trip,recorded,lon,lat) select id,stamp,x,y from atlas_private.trips where device=device_id on conflict do nothing;end$$;
create function public.atlas_track(trip_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin perform atlas_private.assert_owner();
return (select coalesce(jsonb_agg(jsonb_build_array(lon,lat,recorded) order by recorded),'[]') from atlas_private.fixes where trip=trip_id);end$$;
revoke execute on function public.atlas_point(uuid,timestamptz,double precision,double precision) from public,anon,authenticated;
grant execute on function public.atlas_point(uuid,timestamptz,double precision,double precision) to service_role;
grant execute on function public.atlas_read(uuid,boolean), public.atlas_edit(uuid,int,jsonb) to anon,authenticated;
grant execute on function public.atlas_list(),public.atlas_access(uuid,text,boolean),public.atlas_track(uuid),public.atlas_save(uuid,int,jsonb,jsonb),public.atlas_delete(uuid) to authenticated;
-- Photos are loaded separately so itinerary polling never downloads an album.
create table atlas_private.photos(
 id uuid primary key default gen_random_uuid(),
 trip uuid not null references atlas_private.trips(id) on delete cascade,
 added timestamptz not null default now(),
 jpeg bytea not null check(octet_length(jpeg) between 4 and 1500000)
);
create index on atlas_private.photos(trip,added);
revoke all on atlas_private.photos from public,anon,authenticated;

create function atlas_private.check_album(trip_id uuid,access_id uuid,writing boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if access_id is null then
   perform atlas_private.assert_owner();
 elsif not exists(select 1 from atlas_private.trips t where t.id=trip_id and
    (t.editor=access_id or (not writing and t.viewer=access_id))) then
   raise exception 'Album access denied';
 end if;
end$$;
create function public.atlas_album(trip_id uuid,access_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform atlas_private.check_album(trip_id,access_id,false);
 return (select coalesce(jsonb_agg(p.id order by p.added desc),'[]') from atlas_private.photos p where p.trip=trip_id);
end$$;
create function public.atlas_image(trip_id uuid,access_id uuid,photo_id uuid) returns text language plpgsql security definer set search_path='' as $$
begin
 perform atlas_private.check_album(trip_id,access_id,false);
 return (select encode(p.jpeg,'base64') from atlas_private.photos p where p.trip=trip_id and p.id=photo_id);
end$$;
create function public.atlas_upload(trip_id uuid,access_id uuid,image_data text) returns uuid language plpgsql security definer set search_path='' as $$
declare photo_id uuid; content bytea;
begin
 perform atlas_private.check_album(trip_id,access_id,true);
 if length(image_data)>2000000 then raise exception 'Photo too large'; end if;
 content:=decode(image_data,'base64');
 if substring(content from 1 for 3) <> decode('ffd8ff','hex') or right(encode(content,'hex'),4) <> 'ffd9' then raise exception 'Upload a JPEG photo'; end if;
 perform 1 from atlas_private.trips where id=trip_id for update;
 if (select count(*) from atlas_private.photos where trip=trip_id)>=100 then raise exception 'Album full. Remove a photo first.';end if;
 insert into atlas_private.photos(trip,jpeg) values(trip_id,content) returning id into photo_id;
 return photo_id;
end$$;
create function public.atlas_remove_photo(trip_id uuid,photo_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 perform atlas_private.assert_owner();
 delete from atlas_private.photos p where p.id=photo_id and p.trip=trip_id;
end$$;
revoke execute on function public.atlas_remove_photo(uuid,uuid) from public,anon;
grant execute on function public.atlas_remove_photo(uuid,uuid) to authenticated;
grant execute on function public.atlas_album(uuid,uuid),public.atlas_image(uuid,uuid,uuid),public.atlas_upload(uuid,uuid,text) to anon,authenticated;
commit;
