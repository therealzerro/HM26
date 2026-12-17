-- PROFILE-1 (Ledger 12/17 2:35 AM ET): the member's account photo. Pre-cleared by the operator 12/17 2:40 AM ET: "apply it as soon
-- as it is written and the full suite is green".
--
-- A private bucket. One folder per account (its id); the member reads and writes only their own folder. Nobody else reads it:
-- no public address, no anon access, no other member. The app shows it by a short signed address, to the member only
-- (Profile and the header). The browser makes the file: a 256 px square WebP (which also drops the photo's own data).
-- 64 KB ceiling on the server; WebP, or JPEG where a browser cannot write WebP (older Safari). LEDGER CHECK.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('member-photos', 'member-photos', false, 65536, ARRAY['image/webp', 'image/jpeg'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 65536, allowed_mime_types = ARRAY['image/webp', 'image/jpeg'];

DROP POLICY IF EXISTS member_photos_read_own ON storage.objects;
DROP POLICY IF EXISTS member_photos_add_own ON storage.objects;
DROP POLICY IF EXISTS member_photos_change_own ON storage.objects;
DROP POLICY IF EXISTS member_photos_remove_own ON storage.objects;

CREATE POLICY member_photos_read_own ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'member-photos' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY member_photos_add_own ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'member-photos' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY member_photos_change_own ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'member-photos' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'member-photos' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY member_photos_remove_own ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'member-photos' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

-- Check after applying (expected: false, 65536, 4):
--   SELECT public, file_size_limit FROM storage.buckets WHERE id = 'member-photos';
--   SELECT count(*) FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname LIKE 'member_photos_%';
--
-- Rollback (the photos go with it):
--   DROP POLICY member_photos_read_own ON storage.objects; DROP POLICY member_photos_add_own ON storage.objects;
--   DROP POLICY member_photos_change_own ON storage.objects; DROP POLICY member_photos_remove_own ON storage.objects;
--   DELETE FROM storage.objects WHERE bucket_id = 'member-photos'; DELETE FROM storage.buckets WHERE id = 'member-photos';
