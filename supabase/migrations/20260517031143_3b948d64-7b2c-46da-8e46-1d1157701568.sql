DROP POLICY IF EXISTS "Review photos publicly readable" ON storage.objects;

CREATE POLICY "Users list own review photos"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'review-photos' AND auth.uid()::text = (storage.foldername(name))[1]);