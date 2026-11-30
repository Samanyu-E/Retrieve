-- Retrieve pilot: one private workspace per account; no anonymous data access.
create extension if not exists vector with schema extensions;
create table public.documents (
 id uuid primary key, owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 name text not null check(length(name) between 1 and 300), family text not null, version text not null,
 kind text not null check(kind in ('docx','pptx','pdf','xlsx','csv','image')),
 source text not null check(source in ('upload','microsoft','google')), source_url text, source_item_id text, source_etag text,
 source_status text not null default 'available' check(source_status in ('available','removed')),
 fingerprint text not null, storage_path text, file_size bigint not null default 0 check(file_size between 0 and 26214400),
 tags jsonb not null default '[]'::jsonb check(jsonb_typeof(tags)='array'),
 created_at timestamptz not null default now(), unique(owner_id,fingerprint)
);
create table public.document_sections (
 id uuid primary key, owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 document_id uuid not null references public.documents(id) on delete cascade,
 position integer not null check(position between 1 and 100), title text not null, location text not null,
 search_text text not null check(length(search_text)<=250000),
 payload jsonb not null check(pg_column_size(payload)<=1048576), embedding extensions.vector(384),
 search_vector tsvector generated always as (to_tsvector('english',search_text)) stored,
 unique(document_id,position)
);
create index sections_search on public.document_sections using gin(search_vector);
create index sections_document on public.document_sections(document_id);
create index documents_owner on public.documents(owner_id);
create index sections_owner on public.document_sections(owner_id);
create table public.records (
 id uuid primary key, owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 document_id uuid not null references public.documents(id) on delete cascade,
 section_id uuid not null references public.document_sections(id) on delete cascade,
 element_id text not null, title text not null, rows jsonb not null default '[]'::jsonb,
 context jsonb not null default '{}'::jsonb,
 status text not null default 'needs_review' check(status in ('needs_review','approved')),
 revision integer not null default 1, approved_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(owner_id,section_id,element_id)
);
create index records_owner on public.records(owner_id);
create index records_status on public.records(owner_id,status);
create index records_document on public.records(document_id);
create index records_section on public.records(section_id);
create table public.approval_events (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
 record_id uuid not null references public.records(id) on delete cascade,
 action text not null, revision integer not null, snapshot jsonb not null, created_at timestamptz not null default now()
);
create index approval_events_owner on public.approval_events(owner_id);
create index approval_events_record on public.approval_events(record_id);
create table public.source_connections (
 id uuid primary key, owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 label text not null, drive_id text not null, folder_id text not null, cursor text,
 provider text not null default 'microsoft' check(provider in ('microsoft','google')),
 last_sync_at timestamptz, status text not null default 'ready', created_at timestamptz not null default now()
);
create index source_connections_owner on public.source_connections(owner_id);
do $$ declare t text; begin
 foreach t in array array['documents','document_sections','records','source_connections'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('create policy owner_select on public.%I for select to authenticated using (owner_id=(select auth.uid()))',t);
  execute format('create policy owner_insert on public.%I for insert to authenticated with check (owner_id=(select auth.uid()))',t);
  execute format('create policy owner_update on public.%I for update to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()))',t);
  execute format('create policy owner_delete on public.%I for delete to authenticated using (owner_id=(select auth.uid()))',t);
  execute format('revoke all on public.%I from anon,authenticated',t);
  execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 end loop;
end $$;
alter table public.approval_events enable row level security;
create policy owner_select on public.approval_events for select to authenticated using(owner_id=(select auth.uid()));
revoke all on public.approval_events from anon,authenticated;
grant select on public.approval_events to authenticated;
create function public.guard_document_quota() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text,1));
 if (select count(*) from public.documents where owner_id=new.owner_id)>=25 then
  raise exception 'Pilot limit reached: 25 document versions.';
 end if;
 if (select coalesce(sum(file_size),0) from public.documents where owner_id=new.owner_id)+new.file_size>262144000 then
  raise exception 'Pilot storage limit reached (250 MB).';
 end if;
 return new;
end $$;
create trigger enforce_document_quota before insert on public.documents for each row execute function public.guard_document_quota();
create function public.guard_section_owner() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.documents d where d.id=new.document_id and d.owner_id=new.owner_id) then
  raise exception 'Document is not in this workspace.';
 end if;
 return new;
end $$;
create trigger enforce_section_owner before insert or update on public.document_sections for each row execute function public.guard_section_owner();
create or replace function public.guard_record() returns trigger language plpgsql security invoker set search_path='' as $$
declare r jsonb; seen text[]:='{}'; k text; general boolean; v text;
begin
 if not exists(select 1 from public.document_sections s where s.id=new.section_id and s.document_id=new.document_id and s.owner_id=new.owner_id) then
  raise exception 'Evidence is not in this workspace.';
 end if;
 if jsonb_typeof(new.rows)<>'array' or jsonb_array_length(new.rows)>1000 then raise exception 'Invalid record rows.'; end if;
 if TG_OP='UPDATE' then
  if new.document_id<>old.document_id or new.section_id<>old.section_id or new.owner_id<>old.owner_id then raise exception 'Record provenance is immutable.'; end if;
  new.revision:=old.revision+1;
  if new.rows is distinct from old.rows or new.context is distinct from old.context then new.status:='needs_review'; end if;
 else new.revision:=1;
 end if;
 general:=coalesce(new.context->>'recordType','')='general';
 if new.status='approved' then
  if jsonb_array_length(new.rows)=0 then raise exception 'An approved record requires data.'; end if;
  for r in select value from jsonb_array_elements(new.rows) loop
   if coalesce(trim(r->>'category'),'')='' or r->'needsReview' is distinct from 'false'::jsonb then raise exception 'Resolve missing fields and review flags before approval.'; end if;
   if general then
    if coalesce(r->>'valueType','') not in ('text','number','date') then raise exception 'Choose a valid field type.'; end if;
    if r->>'valueType'='number' and jsonb_typeof(r->'value') is distinct from 'number' then raise exception 'A numeric field requires a number.'; end if;
    if r->>'valueType' in ('text','date') and (jsonb_typeof(r->'value') is distinct from 'string' or coalesce(trim(r->>'value'),'')='') then raise exception 'A text or date field requires a value.'; end if;
    if r->>'valueType'='date' then
     v:=r->>'value';
     if v !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or left(v,4)='0000' then raise exception 'Use a valid YYYY-MM-DD date.'; end if;
     begin
      if to_char(v::date,'YYYY-MM-DD')<>v then raise exception 'Use a valid YYYY-MM-DD date.'; end if;
     exception when datetime_field_overflow or invalid_datetime_format then raise exception 'Use a valid YYYY-MM-DD date.';
     end;
    end if;
    k:=lower(trim(r->>'category'))||'|'||lower(coalesce(trim(r->>'series'),''))||'|'||lower(trim(coalesce(nullif(r->>'scope',''),new.context->>'scope','')));
   else
    if coalesce(trim(r->>'unit'),'')='' or coalesce(trim(r->>'population'),'')='' or jsonb_typeof(r->'value') is distinct from 'number' then raise exception 'Resolve missing fields and review flags before approval.'; end if;
    k:=lower(trim(r->>'category'))||'|'||lower(coalesce(trim(r->>'series'),''))||'|'||lower(trim(r->>'population'));
   end if;
   if (not general or r->>'valueType'='number') and lower(r->>'unit') in ('percent','percentage','%') and ((r->>'value')::numeric<0 or (r->>'value')::numeric>100) then raise exception 'Percentage is out of range.'; end if;
   if k=any(seen) then raise exception 'Resolve duplicate fields before approval.'; end if;
   seen:=array_append(seen,k);
  end loop;
  new.approved_at:=now();
 else new.approved_at:=null;
 end if;
 new.updated_at:=now();
 return new;
end $$;
create trigger validate_record before insert or update on public.records for each row execute function public.guard_record();
-- Privileged trigger appends immutable audit events; clients have SELECT only.
create function public.capture_record_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.approval_events(owner_id,record_id,action,revision,snapshot)
 values(new.owner_id,new.id,case when new.status='approved' then 'approved' when TG_OP='INSERT' then 'extracted' else 'revised' end,new.revision,jsonb_build_object('rows',new.rows,'context',new.context,'status',new.status,'approved_at',new.approved_at));
 return new;
end $$;
revoke execute on function public.capture_record_event() from public,anon,authenticated;
create trigger record_history after insert or update on public.records for each row execute function public.capture_record_event();
revoke execute on function public.guard_document_quota() from public,anon,authenticated;
revoke execute on function public.guard_section_owner() from public,anon,authenticated;
revoke execute on function public.guard_record() from public,anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit) values('retrieve-private','retrieve-private',false,26214400) on conflict(id) do nothing;
create policy retrieve_file_select on storage.objects for select to authenticated using(bucket_id='retrieve-private' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy retrieve_file_insert on storage.objects for insert to authenticated with check(bucket_id='retrieve-private' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy retrieve_file_delete on storage.objects for delete to authenticated using(bucket_id='retrieve-private' and (storage.foldername(name))[1]=(select auth.uid())::text);

