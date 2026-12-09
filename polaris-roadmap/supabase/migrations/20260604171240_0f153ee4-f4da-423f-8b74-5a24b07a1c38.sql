
-- profiles
CREATE TABLE public.profiles (
  id UUID NOT NULL PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
  nome TEXT,
  vestibulares JSONB NOT NULL DEFAULT '[]'::jsonb,
  horas_dia NUMERIC NOT NULL DEFAULT 2,
  dias_semana INTEGER NOT NULL DEFAULT 5,
  autoavaliacao JSONB NOT NULL DEFAULT '{}'::jsonb,
  onboarding_concluido BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles self select" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "profiles self insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles self update" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- timestamp helper
CREATE OR REPLACE FUNCTION public.tg_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER profiles_set_updated_at BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- auto create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, nome)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'nome', split_part(NEW.email, '@', 1)));
  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- study_plan
CREATE TABLE public.study_plan (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  semana_inicio DATE NOT NULL,
  dia DATE NOT NULL,
  vestibular TEXT NOT NULL,
  materia TEXT NOT NULL,
  topico TEXT NOT NULL,
  descricao TEXT,
  duracao_min INTEGER NOT NULL DEFAULT 45,
  ordem INTEGER NOT NULL DEFAULT 0,
  concluido BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX study_plan_user_dia_idx ON public.study_plan (user_id, dia);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_plan TO authenticated;
GRANT ALL ON public.study_plan TO service_role;
ALTER TABLE public.study_plan ENABLE ROW LEVEL SECURITY;
CREATE POLICY "study_plan self all" ON public.study_plan FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- study_sessions
CREATE TABLE public.study_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  plan_item_id UUID NOT NULL REFERENCES public.study_plan(id) ON DELETE CASCADE,
  aula_markdown TEXT,
  apostila_markdown TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (plan_item_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_sessions TO authenticated;
GRANT ALL ON public.study_sessions TO service_role;
ALTER TABLE public.study_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "study_sessions self all" ON public.study_sessions FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- generated_questions
CREATE TABLE public.generated_questions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  plan_item_id UUID REFERENCES public.study_plan(id) ON DELETE SET NULL,
  vestibular TEXT NOT NULL,
  materia TEXT NOT NULL,
  topico TEXT NOT NULL,
  enunciado TEXT NOT NULL,
  alternativas JSONB NOT NULL,
  correta TEXT NOT NULL,
  explicacao TEXT,
  dificuldade TEXT NOT NULL DEFAULT 'media',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX gq_user_topico_idx ON public.generated_questions (user_id, materia, topico);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.generated_questions TO authenticated;
GRANT ALL ON public.generated_questions TO service_role;
ALTER TABLE public.generated_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "gq self all" ON public.generated_questions FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- question_attempts
CREATE TABLE public.question_attempts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.generated_questions(id) ON DELETE CASCADE,
  materia TEXT NOT NULL,
  topico TEXT NOT NULL,
  vestibular TEXT NOT NULL,
  escolhida TEXT NOT NULL,
  acertou BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX qa_user_idx ON public.question_attempts (user_id, materia, topico, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.question_attempts TO authenticated;
GRANT ALL ON public.question_attempts TO service_role;
ALTER TABLE public.question_attempts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "qa self all" ON public.question_attempts FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- weakness_reports
CREATE TABLE public.weakness_reports (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  materia TEXT NOT NULL,
  topico TEXT NOT NULL,
  relatorio_markdown TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX wr_user_idx ON public.weakness_reports (user_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.weakness_reports TO authenticated;
GRANT ALL ON public.weakness_reports TO service_role;
ALTER TABLE public.weakness_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "wr self all" ON public.weakness_reports FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
