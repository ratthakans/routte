CREATE TABLE public.concierge_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content text NOT NULL DEFAULT '',
  parts jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.concierge_messages ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_concierge_messages_user_created ON public.concierge_messages (user_id, created_at);

CREATE POLICY "Users view own concierge messages"
  ON public.concierge_messages FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own concierge messages"
  ON public.concierge_messages FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete own concierge messages"
  ON public.concierge_messages FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);