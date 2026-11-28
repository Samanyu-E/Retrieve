-- Add Google as a source provider without changing existing account isolation.
alter table public.documents drop constraint documents_source_check;
alter table public.documents add constraint documents_source_check check(source in ('upload','microsoft','google'));
alter table public.source_connections add column provider text not null default 'microsoft' check(provider in ('microsoft','google'));
