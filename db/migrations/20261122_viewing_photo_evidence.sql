ALTER TABLE brik_by_brik_engine.viewing_assets
  DROP CONSTRAINT IF EXISTS viewing_assets_duration_seconds_check,
  DROP CONSTRAINT IF EXISTS viewing_assets_media_duration_check,
  ADD CONSTRAINT viewing_assets_media_duration_check CHECK (
    (mime_type = 'image/jpeg' AND duration_seconds = 0)
    OR (mime_type <> 'image/jpeg' AND duration_seconds > 0)
  );
