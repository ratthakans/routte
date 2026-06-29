CREATE INDEX IF NOT EXISTS idx_poi_subscriptions_expires_at ON public.poi_subscriptions(expires_at DESC);
CREATE INDEX IF NOT EXISTS idx_poi_subscriptions_poi_id ON public.poi_subscriptions(poi_id);
CREATE INDEX IF NOT EXISTS idx_pois_city ON public.pois(city);
CREATE INDEX IF NOT EXISTS idx_pois_type_active ON public.pois(type, is_active);