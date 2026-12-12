drop trigger if exists government_tasks_workflow_guard on public.government_tasks;
drop table if exists public.government_tasks;
drop function if exists private.enforce_government_task_workflow();
