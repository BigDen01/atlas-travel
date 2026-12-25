begin;
alter table atlas_private.trips add column if not exists room uuid not null default gen_random_uuid();

create or replace function public.atlas_read(access_id uuid,editing boolean) returns jsonb language sql security definer set search_path='' as $$
select jsonb_build_object('id',id,'rev',rev,'plan',plan,'room',room)
from atlas_private.trips where (case when editing then editor else viewer end)=access_id
$$;

create or replace function atlas_private.notify_trip() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' then
    if (old.editor is not null and old.editor is distinct from new.editor)
       or (old.viewer is not null and old.viewer is distinct from new.viewer) then
      new.room := gen_random_uuid();
    end if;
  end if;
  -- Realtime delivers on commit. Never broadcast a row or an access token.
  -- The old room also wakes clients whose access just changed.
  begin
    perform realtime.send('{}'::jsonb,'refresh','atlas:'||old.room::text,false);
  exception when others then
    raise warning 'Atlas notification unavailable';
  end;
  if tg_op='DELETE' then return old; end if;
  return new;
end$$;
revoke all on function atlas_private.notify_trip() from public,anon,authenticated;
create or replace trigger atlas_notify before update or delete on atlas_private.trips
for each row execute function atlas_private.notify_trip();
commit;
