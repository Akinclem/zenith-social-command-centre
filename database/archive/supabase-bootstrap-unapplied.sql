-- Dedicated Social staging project only. Review and apply once via Supabase SQL editor.
-- This is a bootstrap specification, not an applied migration.
begin;
create schema if not exists social_private;
revoke all on schema social_private from public, anon, authenticated;
create table public.social_owners (
 user_id uuid primary key references auth.users(id),
 created_at timestamptz not null default now()
);
alter table public.social_owners enable row level security;
create policy owner_self on public.social_owners for select to authenticated using(user_id=(select auth.uid()));
grant select on public.social_owners to authenticated;
revoke all on public.social_owners from anon;

create table public.social_content (
 id text primary key,
 owner_id uuid not null references public.social_owners(user_id),
 document jsonb not null,
 revision integer not null default 1,
 updated_at timestamptz not null default now(),
 constraint document_id_matches check(document->>'id'=id),
 constraint valid_status check(document->>'status' in ('draft','review','approved','blocked')),
 constraint valid_risk check(document->>'risk' in ('GREEN','AMBER','RED')),
 constraint no_red_approval check(not(document->>'risk'='RED' and document->>'status'='approved')),
 constraint instagram_visual check(not(document->>'platform'='Instagram' and document->>'status'='approved' and coalesce((document->>'asset_ready')::boolean,false)=false)),
 constraint valid_platform check(document->>'platform' in ('Facebook','Instagram','LinkedIn','TikTok','YouTube'))
);
alter table public.social_content enable row level security;
create policy content_select on public.social_content for select to authenticated using(owner_id=(select auth.uid()));
create policy content_insert on public.social_content for insert to authenticated with check(owner_id=(select auth.uid()) and exists(select 1 from public.social_owners where user_id=(select auth.uid())));
create policy content_update on public.social_content for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
grant select,insert,update on public.social_content to authenticated;
revoke all on public.social_content from anon;

create table public.social_audit (
 id bigint generated always as identity primary key,
 owner_id uuid not null,
 content_id text not null,
 action text not null,
 revision integer not null,
 snapshot jsonb not null,
 recorded_at timestamptz not null default now()
);
alter table public.social_audit enable row level security;
create policy audit_select on public.social_audit for select to authenticated using(owner_id=(select auth.uid()));
grant select on public.social_audit to authenticated;
revoke all on public.social_audit from anon;

create function social_private.protect_content() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if TG_OP='UPDATE' then
  if new.owner_id<>old.owner_id or new.id<>old.id then raise exception 'Ownership and identity are immutable'; end if;
  if (new.document - 'status') is distinct from (old.document - 'status') then
   new.document=jsonb_set(new.document,'{status}','"draft"');
  end if;
  new.revision=old.revision+1;
 else
  new.revision=1;
  new.document=jsonb_set(new.document,'{status}','"draft"');
 end if;
 new.updated_at=now();
 return new;
end $$;
create trigger content_guard before insert or update on public.social_content for each row execute function social_private.protect_content();

-- Narrow definer function only appends audit records for the authenticated owner.
-- It cannot be called as a public RPC, and never exposes arbitrary table access.
create function social_private.audit_content() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or auth.uid()<>new.owner_id then raise exception 'Authenticated owner required';end if;
 insert into public.social_audit(owner_id,content_id,action,revision,snapshot)
 values(new.owner_id,new.id,TG_OP,new.revision,new.document);
 return new;
end $$;
revoke all on function social_private.audit_content() from public,anon,authenticated;
create trigger content_audit after insert or update on public.social_content for each row execute function social_private.audit_content();

-- Outbound publishing is intentionally absent from browser-accessible tables.
-- Future OAuth tokens must live in Vault/server secrets, never social_content.
commit;
