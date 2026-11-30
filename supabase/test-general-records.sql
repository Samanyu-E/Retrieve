-- Synthetic approval/RLS checks. No existing documents or records are changed.
begin;
do $$ begin
 perform set_config('request.jwt.claim.sub',(select id::text from auth.users where email_confirmed_at is not null and deleted_at is null limit 1),true);
 if auth.uid() is null then raise exception 'A confirmed pilot account is required for this rollback test.'; end if;
end $$;
set local role authenticated;
do $$
declare d uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); bad jsonb; n integer; state text;
begin
 insert into public.documents(id,name,family,version,kind,source,fingerprint) values(d,'Synthetic general test.docx','Synthetic general test','v1','docx','upload',d::text);
 insert into public.document_sections(id,document_id,position,title,location,search_text,payload) values(s,d,1,'Synthetic contract','Body paragraphs 1-4','Renewal clause, date and amount.','{}');
 insert into public.records(id,document_id,section_id,element_id,title,rows,context,status) values(r,d,s,'test','Synthetic review','[{"category":"Clause","value":"Renews for one year.","valueType":"text","needsReview":false},{"category":"Amount","value":1250,"valueType":"number","needsReview":false},{"category":"Due","value":"2026-12-15","valueType":"date","needsReview":false}]','{"recordType":"general"}','approved');
 select status into state from public.records where id=r; if state<>'approved' then raise exception 'Typed approval failed.'; end if;
 select count(*) into n from public.approval_events where record_id=r and action='approved';if n<>1 then raise exception 'Approval audit missing.'; end if;
 update public.records set context=context||'{"description":"Edited after approval"}'::jsonb where id=r;
 select status into state from public.records where id=r;if state<>'needs_review' then raise exception 'An edit failed to invalidate approval.'; end if;
 for bad in select value from jsonb_array_elements('[
  [{"category":"Due","value":"2026-02-30","valueType":"date","needsReview":false}],
  [{"category":"Amount","value":"1250","valueType":"number","needsReview":false}],
  [{"category":"Clause","value":"","valueType":"text","needsReview":false}],
  [{"category":"Clause","value":"Unverified","valueType":"text","needsReview":true}],
  [{"category":"Party","value":"Acme","valueType":"text","needsReview":false},{"category":" party ","value":"Other","valueType":"text","needsReview":false}]
 ]'::jsonb) loop
  begin
   insert into public.records(id,document_id,section_id,element_id,title,rows,context,status) values(gen_random_uuid(),d,s,gen_random_uuid()::text,'Invalid fixture',bad,'{"recordType":"general"}','approved');
   raise exception 'TEST FAILURE: invalid approval accepted';
  exception when others then if sqlerrm like 'TEST FAILURE:%' then raise; end if; end;
 end loop;
 begin
  insert into public.records(id,document_id,section_id,element_id,title,rows,context,status) values(gen_random_uuid(),d,s,'legacy-invalid','Legacy validation','[{"category":"Number","value":42,"needsReview":false}]','{}','approved');
  raise exception 'TEST FAILURE: legacy population and unit checks were bypassed';
 exception when others then if sqlerrm like 'TEST FAILURE:%' then raise; end if; end;
 begin
  update public.records set owner_id=gen_random_uuid() where id=r;
  raise exception 'TEST FAILURE: provenance was reassigned';
 exception when others then if sqlerrm like 'TEST FAILURE:%' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 select count(*) into n from public.records where id=r;if n<>0 then raise exception 'TEST FAILURE: cross-account record visible'; end if;
 select count(*) into n from public.approval_events where record_id=r;if n<>0 then raise exception 'TEST FAILURE: cross-account audit visible'; end if;
end $$;
rollback;
