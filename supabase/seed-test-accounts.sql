-- Creates the three test accounts used by the integration and E2E tests (run once in the SQL editor).
-- Replace the passwords with the ones in your .env.test.local first. Safe to delete these users afterwards.
with new_users as (
  select gen_random_uuid() as id, email, pw, name from (values
    ('toa.teacher@test.local',  'change-me-teacher',  'Test Teacher'),
    ('toa.student1@test.local', 'change-me-student1', 'Test Student 1'),
    ('toa.student2@test.local', 'change-me-student2', 'Test Student 2')
  ) as v(email, pw, name)
), ins as (
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token)
  select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email,
    extensions.crypt(pw, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('display_name', name),
    now(), now(), '', '', '', ''
  from new_users
  returning id, email
)
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), id, id::text, jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true), 'email', now(), now(), now()
from ins;

update public.profiles set role = 'teacher' where email = 'toa.teacher@test.local';
