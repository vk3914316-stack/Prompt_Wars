-- LearnMate AI — Migration 0001: Normalized PostgreSQL Schema, Constraints, Indexes & RLS
-- Target: Supabase PostgreSQL 15+

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Shared trigger to maintain updated_at automatically on every UPDATE
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 1. learner_profiles (1:1 with Supabase auth.users)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.learner_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 120),
  email TEXT NOT NULL CHECK (char_length(trim(email)) BETWEEN 3 AND 254),
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi')),
  streak_days INTEGER NOT NULL DEFAULT 1 CHECK (streak_days BETWEEN 0 AND 10000),
  last_active_date DATE NOT NULL DEFAULT CURRENT_DATE,
  total_sessions INTEGER NOT NULL DEFAULT 0 CHECK (total_sessions BETWEEN 0 AND 100000),
  total_coding_attempts INTEGER NOT NULL DEFAULT 0 CHECK (total_coding_attempts BETWEEN 0 AND 100000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_learner_profiles_updated_at
  BEFORE UPDATE ON public.learner_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. subjects (Multi-subject curriculum catalog root)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$' AND char_length(slug) <= 64),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 120),
  description TEXT NOT NULL CHECK (char_length(trim(description)) BETWEEN 1 AND 600),
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_subjects_updated_at
  BEFORE UPDATE ON public.subjects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. modules (Topics belonging to a subject)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE RESTRICT,
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$' AND char_length(slug) <= 64),
  module_number TEXT NOT NULL CHECK (char_length(trim(module_number)) BETWEEN 1 AND 32),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 160),
  summary TEXT NOT NULL CHECK (char_length(trim(summary)) BETWEEN 1 AND 600),
  difficulty TEXT NOT NULL CHECK (difficulty IN ('Beginner', 'Intermediate', 'Advanced')),
  estimated_minutes INTEGER NOT NULL DEFAULT 15 CHECK (estimated_minutes BETWEEN 1 AND 240),
  has_visualizer BOOLEAN NOT NULL DEFAULT FALSE,
  has_tutor BOOLEAN NOT NULL DEFAULT FALSE,
  has_coding_lab BOOLEAN NOT NULL DEFAULT FALSE,
  learning_objectives JSONB NOT NULL DEFAULT '[]'::jsonb,
  keywords TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_modules_subject_sort
  ON public.modules (subject_id, sort_order);

CREATE TRIGGER trg_modules_updated_at
  BEFORE UPDATE ON public.modules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. concept_cards (Structured pedagogical concept card per module)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.concept_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id UUID NOT NULL UNIQUE REFERENCES public.modules(id) ON DELETE CASCADE,
  core_invariant TEXT NOT NULL CHECK (char_length(trim(core_invariant)) BETWEEN 1 AND 500),
  prerequisite TEXT NOT NULL CHECK (char_length(trim(prerequisite)) BETWEEN 1 AND 300),
  time_complexity TEXT NOT NULL CHECK (char_length(trim(time_complexity)) BETWEEN 1 AND 80),
  space_complexity TEXT NOT NULL CHECK (char_length(trim(space_complexity)) BETWEEN 1 AND 80),
  mental_model_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  common_pitfalls JSONB NOT NULL DEFAULT '[]'::jsonb,
  trace_example JSONB NOT NULL DEFAULT '{}'::jsonb,
  concept_checks JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_concept_cards_updated_at
  BEFORE UPDATE ON public.concept_cards
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. practice_runs (Authoritative 3-turn practice runs & concept checks)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.practice_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.learner_profiles(id) ON DELETE CASCADE,
  module_id UUID NOT NULL REFERENCES public.modules(id) ON DELETE RESTRICT,
  client_run_id TEXT NOT NULL CHECK (client_run_id ~ '^[a-zA-Z0-9_-]+$' AND char_length(client_run_id) <= 128),
  run_number INTEGER NOT NULL DEFAULT 1 CHECK (run_number BETWEEN 1 AND 10000),
  mode TEXT NOT NULL CHECK (mode IN ('full_trace', 'predict_next', 'find_mistake', 'explain_reasoning', 'missing_target', 'concept_check')),
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'hi')),
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
  turns_used INTEGER NOT NULL DEFAULT 0 CHECK (turns_used BETWEEN 0 AND 3),
  hints_used INTEGER NOT NULL DEFAULT 0 CHECK (hints_used BETWEEN 0 AND 2),
  clarification_used BOOLEAN NOT NULL DEFAULT FALSE,
  show_solution_used BOOLEAN NOT NULL DEFAULT FALSE,
  final_outcome TEXT CHECK (final_outcome IS NULL OR final_outcome IN ('correct', 'solution', 'incomplete')),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_practice_runs_user_client_run UNIQUE (user_id, client_run_id)
);

CREATE INDEX IF NOT EXISTS idx_practice_runs_user_created
  ON public.practice_runs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_practice_runs_user_module
  ON public.practice_runs (user_id, module_id, created_at DESC);

CREATE TRIGGER trg_practice_runs_updated_at
  BEFORE UPDATE ON public.practice_runs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 6. practice_turns (Individual learner-tutor conversation turns)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.practice_turns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_run_id UUID NOT NULL REFERENCES public.practice_runs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.learner_profiles(id) ON DELETE CASCADE,
  turn_number INTEGER NOT NULL CHECK (turn_number BETWEEN 1 AND 3),
  action TEXT NOT NULL CHECK (action IN ('submit', 'show_solution')),
  learner_message TEXT NOT NULL DEFAULT '' CHECK (char_length(learner_message) <= 4000),
  tutor_message TEXT NOT NULL CHECK (char_length(tutor_message) <= 4000),
  tutor_status TEXT NOT NULL CHECK (tutor_status IN ('correct', 'incorrect', 'partial', 'clarification', 'hint', 'off_topic', 'solution')),
  hint_level SMALLINT NOT NULL DEFAULT 0 CHECK (hint_level BETWEEN 0 AND 2),
  missing_concepts JSONB NOT NULL DEFAULT '[]'::jsonb,
  detected_misconceptions JSONB NOT NULL DEFAULT '[]'::jsonb,
  corrected_misconceptions JSONB NOT NULL DEFAULT '[]'::jsonb,
  visual_focus JSONB,
  model_used TEXT NOT NULL DEFAULT 'gemini',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_practice_turns_run_turn UNIQUE (practice_run_id, turn_number)
);

CREATE INDEX IF NOT EXISTS idx_practice_turns_run_order
  ON public.practice_turns (practice_run_id, turn_number ASC);
CREATE INDEX IF NOT EXISTS idx_practice_turns_user
  ON public.practice_turns (user_id, created_at DESC);

CREATE TRIGGER trg_practice_turns_updated_at
  BEFORE UPDATE ON public.practice_turns
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 7. run_assessments (Authoritative server-computed run assessment)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.run_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_run_id UUID NOT NULL UNIQUE REFERENCES public.practice_runs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.learner_profiles(id) ON DELETE CASCADE,
  assessment_level TEXT NOT NULL CHECK (assessment_level IN ('Demonstrated Understanding', 'Developing', 'Getting Started')),
  explanation TEXT NOT NULL CHECK (char_length(explanation) <= 2000),
  checkpoints_met INTEGER NOT NULL CHECK (checkpoints_met BETWEEN 0 AND 20),
  checkpoints_total INTEGER NOT NULL CHECK (checkpoints_total BETWEEN 1 AND 20),
  understood_checkpoints JSONB NOT NULL DEFAULT '[]'::jsonb,
  needs_improvement_checkpoints JSONB NOT NULL DEFAULT '[]'::jsonb,
  detected_misconceptions JSONB NOT NULL DEFAULT '[]'::jsonb,
  corrected_misconceptions JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommendation JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_run_assessments_checkpoint_bounds CHECK (checkpoints_met <= checkpoints_total)
);

CREATE INDEX IF NOT EXISTS idx_run_assessments_user_created
  ON public.run_assessments (user_id, created_at DESC);

CREATE TRIGGER trg_run_assessments_updated_at
  BEFORE UPDATE ON public.run_assessments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 8. code_submissions (Coding Lab executions & AI code reviews)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.code_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.learner_profiles(id) ON DELETE CASCADE,
  module_id UUID NOT NULL REFERENCES public.modules(id) ON DELETE RESTRICT,
  language TEXT NOT NULL CHECK (language IN ('java', 'python')),
  mode TEXT NOT NULL CHECK (mode IN ('guided', 'independent', 'debug')),
  action TEXT NOT NULL CHECK (action IN ('run', 'submit', 'review')),
  code TEXT NOT NULL CHECK (char_length(code) BETWEEN 1 AND 8000),
  passed_count INTEGER NOT NULL CHECK (passed_count BETWEEN 0 AND 20),
  total_count INTEGER NOT NULL CHECK (total_count BETWEEN 1 AND 20),
  all_passed BOOLEAN NOT NULL,
  compile_error TEXT,
  compile_error_line INTEGER,
  infinite_loop_detected BOOLEAN NOT NULL DEFAULT FALSE,
  timed_out BOOLEAN NOT NULL DEFAULT FALSE,
  has_ai_review BOOLEAN NOT NULL DEFAULT FALSE,
  ai_review JSONB,
  complexity_analysis JSONB,
  review_summary TEXT NOT NULL DEFAULT '' CHECK (char_length(review_summary) <= 600),
  model_used TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_code_submissions_pass_bounds CHECK (passed_count <= total_count),
  CONSTRAINT chk_code_submissions_all_passed_truth CHECK (all_passed = (passed_count = total_count))
);

CREATE INDEX IF NOT EXISTS idx_code_submissions_user_created
  ON public.code_submissions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_code_submissions_user_module
  ON public.code_submissions (user_id, module_id, created_at DESC);

CREATE TRIGGER trg_code_submissions_updated_at
  BEFORE UPDATE ON public.code_submissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 9. coding_test_results (Per-test-case outcomes for each submission)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.coding_test_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES public.code_submissions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.learner_profiles(id) ON DELETE CASCADE,
  test_case_id TEXT NOT NULL CHECK (char_length(trim(test_case_id)) BETWEEN 1 AND 64),
  test_name TEXT NOT NULL CHECK (char_length(trim(test_name)) BETWEEN 1 AND 160),
  is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
  passed BOOLEAN NOT NULL,
  expected_output INTEGER,
  actual_output INTEGER,
  runtime_error TEXT,
  iterations_executed INTEGER NOT NULL DEFAULT 0 CHECK (iterations_executed >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coding_test_results_submission
  ON public.coding_test_results (submission_id);
CREATE INDEX IF NOT EXISTS idx_coding_test_results_user
  ON public.coding_test_results (user_id, created_at DESC);

CREATE TRIGGER trg_coding_test_results_updated_at
  BEFORE UPDATE ON public.coding_test_results
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 10. learner_checkpoint_mastery (Per-module and per-checkpoint mastery + SRS)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.learner_checkpoint_mastery (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.learner_profiles(id) ON DELETE CASCADE,
  module_id UUID NOT NULL REFERENCES public.modules(id) ON DELETE RESTRICT,
  checkpoint_key TEXT NOT NULL CHECK (checkpoint_key ~ '^[a-z0-9_-]+$' AND char_length(checkpoint_key) <= 64),
  mastery_score INTEGER NOT NULL DEFAULT 0 CHECK (mastery_score BETWEEN 0 AND 100),
  mastery_level TEXT NOT NULL DEFAULT 'Not Started' CHECK (mastery_level IN ('Not Started', 'Getting Started', 'Developing', 'Demonstrated Understanding')),
  attempts_count INTEGER NOT NULL DEFAULT 0 CHECK (attempts_count >= 0),
  sessions_completed INTEGER NOT NULL DEFAULT 0 CHECK (sessions_completed >= 0),
  coding_passed BOOLEAN NOT NULL DEFAULT FALSE,
  active_misconceptions JSONB NOT NULL DEFAULT '[]'::jsonb,
  next_review_at DATE NOT NULL DEFAULT CURRENT_DATE,
  review_interval_days INTEGER NOT NULL DEFAULT 1 CHECK (review_interval_days BETWEEN 1 AND 60),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_learner_checkpoint_mastery UNIQUE (user_id, module_id, checkpoint_key)
);

CREATE INDEX IF NOT EXISTS idx_learner_mastery_user_review
  ON public.learner_checkpoint_mastery (user_id, next_review_at ASC);
CREATE INDEX IF NOT EXISTS idx_learner_mastery_user_module
  ON public.learner_checkpoint_mastery (user_id, module_id);

CREATE TRIGGER trg_learner_checkpoint_mastery_updated_at
  BEFORE UPDATE ON public.learner_checkpoint_mastery
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ===========================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ===========================================================================

ALTER TABLE public.learner_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.concept_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.practice_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.practice_turns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.run_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.code_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coding_test_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learner_checkpoint_mastery ENABLE ROW LEVEL SECURITY;

-- Curriculum catalog tables: public read-only; writes strictly restricted to service_role
CREATE POLICY subjects_read_all ON public.subjects
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY modules_read_all ON public.modules
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY concept_cards_read_all ON public.concept_cards
  FOR SELECT TO anon, authenticated USING (true);

-- Learner profile: strictly isolated to the authenticated owner
CREATE POLICY learner_profiles_select_own ON public.learner_profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);

CREATE POLICY learner_profiles_update_own_prefs ON public.learner_profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Authoritative learning evidence & mastery tables:
-- Authenticated learners may ONLY read their own rows.
-- Direct client INSERT/UPDATE/DELETE is intentionally denied so learners cannot forge
-- assessment scores, checkpoint mastery, or test results; the backend service layer writes
-- authoritative rows via server-verified requests.
CREATE POLICY practice_runs_select_own ON public.practice_runs
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY practice_turns_select_own ON public.practice_turns
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY run_assessments_select_own ON public.run_assessments
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY code_submissions_select_own ON public.code_submissions
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY coding_test_results_select_own ON public.coding_test_results
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY learner_checkpoint_mastery_select_own ON public.learner_checkpoint_mastery
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
