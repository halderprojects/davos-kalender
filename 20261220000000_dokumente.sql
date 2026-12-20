-- Dokumente für die Benutzer (z. B. das „Halder Huus“-PDF mit Infos zur Wohnung,
-- Gästekarten und Checkout-Checkliste).
-- Die Dateien liegen in einem privaten Speicherbereich von Supabase Storage:
--   • nur angemeldete, aktive Benutzer können sie herunterladen,
--   • nur Administratoren können sie hochladen, ersetzen oder löschen.
-- So sind die Dokumente nicht über das öffentliche GitHub-Repository oder einen
-- frei zugänglichen Link erreichbar.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dokumente', 'dokumente', false, 26214400, array['application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "dokumente_lesen" on storage.objects;
create policy "dokumente_lesen" on storage.objects
  for select to authenticated
  using (bucket_id = 'dokumente' and public.is_active_user());

drop policy if exists "dokumente_hochladen" on storage.objects;
create policy "dokumente_hochladen" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'dokumente' and public.is_admin());

drop policy if exists "dokumente_aendern" on storage.objects;
create policy "dokumente_aendern" on storage.objects
  for update to authenticated
  using (bucket_id = 'dokumente' and public.is_admin())
  with check (bucket_id = 'dokumente' and public.is_admin());

drop policy if exists "dokumente_loeschen" on storage.objects;
create policy "dokumente_loeschen" on storage.objects
  for delete to authenticated
  using (bucket_id = 'dokumente' and public.is_admin());
