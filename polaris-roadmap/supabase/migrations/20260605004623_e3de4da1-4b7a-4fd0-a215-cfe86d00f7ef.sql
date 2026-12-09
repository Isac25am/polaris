DROP TABLE IF EXISTS public.study_plan CASCADE;

CREATE TABLE public.study_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  ordem integer NOT NULL DEFAULT 0,
  tipo text NOT NULL DEFAULT 'estudo',
  origem_block_id uuid NULL REFERENCES public.study_blocks(id) ON DELETE SET NULL,
  passada integer NOT NULL DEFAULT 0,
  vestibular text NOT NULL,
  materia text NOT NULL,
  topico text NOT NULL,
  descricao text,
  duracao_min integer NOT NULL DEFAULT 45,
  disponivel_em date NOT NULL DEFAULT CURRENT_DATE,
  concluido boolean NOT NULL DEFAULT false,
  concluido_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_blocks TO authenticated;
GRANT ALL ON public.study_blocks TO service_role;

ALTER TABLE public.study_blocks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "study_blocks self all" ON public.study_blocks
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX study_blocks_user_queue_idx
  ON public.study_blocks (user_id, concluido, disponivel_em, ordem);