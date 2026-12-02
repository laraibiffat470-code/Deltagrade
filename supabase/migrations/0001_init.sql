-- Automata grader schema. Students never read reference answers and never write
-- submissions directly: the `grade` edge function (service role) inserts graded rows.

create schema if not exists private;
grant usage on schema private to authenticated;

-- Profiles ---------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null default '' check (length(display_name) <= 100),
  role text not null default 'student' check (role in ('student', 'teacher')),
  created_at timestamptz not null default now()
);

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, coalesce(new.email, ''), left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 100));
  return new;
end
$$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function private.handle_new_user();

-- Courses, enrollments, exercises ----------------------------------------
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 200),
  join_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  teacher_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index courses_teacher_idx on public.courses (teacher_id);

create table public.enrollments (
  course_id uuid not null references public.courses (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (course_id, student_id)
);
create index enrollments_student_idx on public.enrollments (student_id);

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  title text not null check (length(title) between 1 and 200),
  prompt text not null default '' check (length(prompt) <= 5000),
  answer_type text not null check (answer_type in ('dfa', 'nfa', 'regex', 'cfg')),
  alphabet text[] not null check (cardinality(alphabet) between 1 and 10),
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index exercises_course_idx on public.exercises (course_id);

create table public.exercise_answers (
  exercise_id uuid primary key references public.exercises (id) on delete cascade,
  reference jsonb not null
);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  payload jsonb not null,
  result jsonb not null,
  score real not null check (score between 0 and 1),
  correct boolean not null,
  created_at timestamptz not null default now()
);
create index submissions_exercise_student_idx on public.submissions (exercise_id, student_id, created_at desc);
create index submissions_student_idx on public.submissions (student_id);

-- Helpers (security definer so policies do not recurse through RLS) -------
create function private.is_teacher() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'teacher') $$;

create function private.teaches(course uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.courses where id = course and teacher_id = auth.uid()) $$;

create function private.enrolled_in(course uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.enrollments where course_id = course and student_id = auth.uid()) $$;

create function private.exercise_course(exercise uuid) returns uuid
language sql stable security definer set search_path = ''
as $$ select course_id from public.exercises where id = exercise $$;

create function private.teaches_student(student uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.enrollments e join public.courses c on c.id = e.course_id
    where e.student_id = student and c.teacher_id = auth.uid()
  )
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- Join a course by code (students cannot see a course before joining) -----
create function public.join_course(code text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  found uuid;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  select id into found from public.courses where join_code = upper(trim(code));
  if found is null then
    raise exception 'no course has that join code';
  end if;
  insert into public.enrollments (course_id, student_id) values (found, auth.uid()) on conflict do nothing;
  return found;
end
$$;
revoke all on function public.join_course(text) from public, anon;
grant execute on function public.join_course(text) to authenticated;

-- Row level security ------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.enrollments enable row level security;
alter table public.exercises enable row level security;
alter table public.exercise_answers enable row level security;
alter table public.submissions enable row level security;

revoke all on public.profiles, public.courses, public.enrollments, public.exercises,
  public.exercise_answers, public.submissions from anon;

create policy "read own profile or own students" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.teaches_student(id));
create policy "update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Only the display name is editable: role changes need an admin.
revoke insert, update, delete on public.profiles from authenticated;
grant update (display_name) on public.profiles to authenticated;

create policy "read taught or joined courses" on public.courses for select to authenticated
  using (teacher_id = (select auth.uid()) or private.enrolled_in(id));
create policy "teachers create courses" on public.courses for insert to authenticated
  with check (teacher_id = (select auth.uid()) and private.is_teacher());
create policy "teachers update own courses" on public.courses for update to authenticated
  using (teacher_id = (select auth.uid())) with check (teacher_id = (select auth.uid()));
create policy "teachers delete own courses" on public.courses for delete to authenticated
  using (teacher_id = (select auth.uid()));

create policy "read own or taught enrollments" on public.enrollments for select to authenticated
  using (student_id = (select auth.uid()) or private.teaches(course_id));
create policy "leave or remove enrollment" on public.enrollments for delete to authenticated
  using (student_id = (select auth.uid()) or private.teaches(course_id));

create policy "read exercises of taught or joined courses" on public.exercises for select to authenticated
  using (private.teaches(course_id) or private.enrolled_in(course_id));
create policy "teachers insert exercises" on public.exercises for insert to authenticated
  with check (private.teaches(course_id));
create policy "teachers update exercises" on public.exercises for update to authenticated
  using (private.teaches(course_id)) with check (private.teaches(course_id));
create policy "teachers delete exercises" on public.exercises for delete to authenticated
  using (private.teaches(course_id));

create policy "teachers manage reference answers" on public.exercise_answers for all to authenticated
  using (private.teaches(private.exercise_course(exercise_id)))
  with check (private.teaches(private.exercise_course(exercise_id)));

-- No insert/update/delete policy: only the grade function (service role) writes submissions.
create policy "read own or taught submissions" on public.submissions for select to authenticated
  using (student_id = (select auth.uid()) or private.teaches(private.exercise_course(exercise_id)));
