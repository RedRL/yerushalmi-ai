-- Local disposable Postgres only. Run from server/ with psql -X -v ON_ERROR_STOP=1.
-- Permission and schema changes below never survive the transaction.
begin;
grant journey_server to postgres;
grant delete on journey.links, journey.details to journey_server;
set local role journey_server;
do $$
declare
  project_id uuid := gen_random_uuid();
  photo_id uuid := gen_random_uuid();
  object_path text := 'journey/'||project_id||'/'||photo_id;
begin
  -- Avoid advancing the live-style reference sequence, even on rollback.
  insert into journey.projects(id,reference,request_id,email,name,phone,language,experience,product,occasion,duration,description,estimate)
    overriding system value values(project_id,-1,gen_random_uuid(),'demo@example.test','Demo','0000000000','he','clips','premium','birthday','medium','',1380);
  insert into journey.details(project) values(project_id);
  insert into journey.links(project,digest,expires) values(project_id,gen_random_uuid()::text,now());
  insert into journey.jobs(project,kind) values(project_id,'business');
  insert into journey.photos(id,project,object_key,filename,bytes,mime,digest,shared,note,position)
    values(photo_id,project_id,object_path,'test.png',1,'image/png','test',false,'',1);
  with gone as (delete from journey.photos where project=project_id returning object_key)
    insert into journey.jobs(kind,object_key) select 'delete',object_key from gone;
  delete from journey.jobs where project=project_id;
  delete from journey.links where project=project_id;
  delete from journey.details where project=project_id;
  delete from journey.projects where id=project_id;
  if not found or not exists(select from journey.jobs where object_key=object_path and kind='delete' and project is null)
    then raise exception 'Draft or cleanup queue check failed'; end if;
end $$;
rollback;
