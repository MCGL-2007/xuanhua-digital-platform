-- Transitional hardening migration; safe self-service display-name updates are restored in 20261206163304.
drop policy if exists "profiles self update safe fields" on public.profiles;
revoke update (display_name, area, bio) on public.profiles from authenticated;
