-- Incremental and safe for an existing journey schema. No secrets.
alter table journey.links add column if not exists nonce uuid;
