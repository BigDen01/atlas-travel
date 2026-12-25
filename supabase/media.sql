-- New albums use private objects. Existing JPEG rows stay readable.
begin;
alter table atlas_private.photos alter column jpeg drop not null;
alter table atlas_private.photos add column file_size integer;
alter table atlas_private.photos add constraint atlas_photo_source check (
 (jpeg is not null and file_size is null) or
 (jpeg is null and file_size is not null and file_size between 4 and 1500000)
);
create table atlas_private.cleanup(path text primary key);
revoke all on atlas_private.cleanup from public,anon,authenticated;
create function atlas_private.queue_photo() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.file_size is not null then
   insert into atlas_private.cleanup values(old.trip::text||'/'||old.id::text||'.jpg') on conflict do nothing;
 end if;
 return old;
end$$;
create trigger queue_atlas_photo after delete on atlas_private.photos for each row execute function atlas_private.queue_photo();
create function public.atlas_cleanup(removed text[]) returns text[] language plpgsql security definer set search_path='' as $$
begin
 delete from atlas_private.cleanup where path=any(removed);
 return array(select path from atlas_private.cleanup limit 100);
end$$;
revoke all on function public.atlas_cleanup(text[]),atlas_private.queue_photo() from public,anon,authenticated;
grant execute on function public.atlas_cleanup(text[]) to service_role;

create function public.atlas_gallery(trip_id uuid,access_id uuid,writing boolean) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform atlas_private.check_album(trip_id,access_id,writing);
 if writing and ((select count(*) from atlas_private.photos where trip=trip_id)>=100 or
 (select coalesce(sum(file_size),0) from atlas_private.photos)>898500000) then raise exception 'Album storage limit reached';end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'external',file_size is not null) order by added desc),'[]') from atlas_private.photos where trip=trip_id);
end$$;

create function public.atlas_attach(trip_id uuid,access_id uuid,photo_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare bytes integer; path text:=trip_id::text||'/'||photo_id::text||'.jpg';
begin
 perform 1 from atlas_private.trips where id=trip_id for update;
 perform public.atlas_gallery(trip_id,access_id,true);
 select (o.metadata->>'size')::integer into bytes from storage.objects o join storage.buckets b on b.id=o.bucket_id
 where o.bucket_id='atlas-albums' and not b.public and o.name=path and o.metadata->>'mimetype'='image/jpeg';
 if bytes is null or exists(select 1 from atlas_private.cleanup c where c.path=trip_id::text||'/'||photo_id::text||'.jpg') then raise exception 'Private image not found';end if;
 insert into atlas_private.photos(id,trip,file_size) values(photo_id,trip_id,bytes);
end$$;
grant execute on function public.atlas_gallery(uuid,uuid,boolean),public.atlas_attach(uuid,uuid,uuid) to authenticated,anon;
create or replace function public.atlas_invites() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin perform atlas_private.assert_owner();
 return jsonb_build_object('pending',coalesce((select jsonb_agg(jsonb_build_object('id',id,'email',email,'expires',expires) order by expires desc) from atlas_private.invitations where expires>now()),'[]'),
 'members',(select count(*) from atlas_private.members),
 'database',pg_database_size(current_database()),
 'photos',(select count(*) from atlas_private.photos),
 'storage',(select coalesce(sum(file_size),0) from atlas_private.photos),
 'trips',(select count(*) from atlas_private.trips));
end$$;
-- Extra protection for membership tables in addition to private schema grants.
alter table atlas_private.members enable row level security;
alter table atlas_private.grants enable row level security;
alter table atlas_private.invitations enable row level security;
alter table atlas_private.cleanup enable row level security;
commit;
