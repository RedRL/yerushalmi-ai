-- New inquiries get a random 5-digit reference. Existing numbers stay unchanged.
begin;
alter table journey.projects alter column reference drop identity if exists;
commit;
