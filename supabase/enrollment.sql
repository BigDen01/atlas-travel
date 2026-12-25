-- Auth can attach trusted app_metadata in an UPDATE during account creation.
begin;
create or replace function atlas_private.enroll() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.raw_app_meta_data->>'atlas_ticket' is null then return new; end if;
 if exists(select 1 from atlas_private.members where id=new.id) then return new; end if;
 delete from atlas_private.invitations where id=(new.raw_app_meta_data->>'atlas_ticket')::uuid and email=lower(new.email) and expires>now();
 if not found then raise exception 'Invitation unavailable'; end if;
 insert into atlas_private.members(id) values(new.id);
 return new;
end$$;
create or replace trigger atlas_enroll after insert or update of raw_app_meta_data on auth.users for each row execute function atlas_private.enroll();
commit;
