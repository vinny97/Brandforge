-- F4 benchmark submissions use a server-generated request token so repeated
-- form submissions reuse one internal attempt without exposing the durable
-- provider idempotency key.
alter table public.internal_test_attempts
  add column if not exists riverflow_request_token uuid;

create unique index if not exists internal_test_attempts_riverflow_token_idx
  on public.internal_test_attempts(riverflow_request_token)
  where riverflow_request_token is not null;
