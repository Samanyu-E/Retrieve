-- Additive support for Word and general fields. Existing numeric records keep v1 rules.
alter table public.documents drop constraint documents_kind_check;
alter table public.documents add constraint documents_kind_check check(kind in ('docx','pptx','pdf','xlsx','csv','image'));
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
revoke execute on function public.guard_record() from public,anon,authenticated;
