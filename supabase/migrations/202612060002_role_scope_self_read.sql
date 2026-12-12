create policy "scopes self read" on public.role_scopes for select to authenticated using (user_id = auth.uid());
