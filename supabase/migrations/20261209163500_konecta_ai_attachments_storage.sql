-- KONECTA AI: private attachment storage.
-- Safe to apply when the bucket and policies already exist.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'konecta-ai-attachments',
  'konecta-ai-attachments',
  false,
  4718592,
  array['image/jpeg','image/png','image/webp','image/gif','application/pdf','text/plain','text/markdown','text/csv','application/json']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

DO $$ BEGIN
  CREATE POLICY "KONECTA AI users upload own attachments"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'konecta-ai-attachments' AND (storage.foldername(name))[1] = auth.uid()::text);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "KONECTA AI users read own attachments"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'konecta-ai-attachments' AND (storage.foldername(name))[1] = auth.uid()::text);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "KONECTA AI users delete own attachments"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'konecta-ai-attachments' AND (storage.foldername(name))[1] = auth.uid()::text);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
