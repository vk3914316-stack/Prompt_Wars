-- LearnMate AI — Migration 0003: Atomic Transactional Persistence RPCs
-- Restricted exclusively to server-side service_role so multi-table writes succeed or
-- roll back together inside a single PostgreSQL transaction.

CREATE OR REPLACE FUNCTION public.save_practice_turn_tx(
  p_user_id UUID,
  p_module_slug TEXT,
  p_client_run_id TEXT,
  p_run_number INTEGER,
  p_mode TEXT,
  p_language TEXT,
  p_turn_number INTEGER,
  p_action TEXT,
  p_learner_message TEXT,
  p_tutor_message TEXT,
  p_tutor_status TEXT,
  p_hint_level SMALLINT,
  p_hints_used INTEGER,
  p_clarification_used BOOLEAN,
  p_show_solution_used BOOLEAN,
  p_run_completed BOOLEAN,
  p_final_outcome TEXT,
  p_missing_concepts JSONB,
  p_detected_misconceptions JSONB,
  p_corrected_misconceptions JSONB,
  p_visual_focus JSONB,
  p_model_used TEXT,
  p_assessment JSONB,
  p_mastery_score INTEGER,
  p_mastery_level TEXT,
  p_active_misconceptions JSONB,
  p_next_review_at DATE,
  p_review_interval_days INTEGER,
  p_streak_days INTEGER,
  p_today_iso DATE
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_module_id UUID;
  v_run_id UUID;
  v_prev_status TEXT;
  v_checkpoint JSONB;
  v_cp_key TEXT;
  v_cp_met BOOLEAN;
BEGIN
  SELECT id INTO v_module_id FROM public.modules WHERE slug = p_module_slug;
  IF v_module_id IS NULL THEN
    RAISE EXCEPTION 'Unknown module slug: %', p_module_slug;
  END IF;

  SELECT status INTO v_prev_status
  FROM public.practice_runs
  WHERE user_id = p_user_id AND client_run_id = p_client_run_id;

  INSERT INTO public.practice_runs (
    user_id, module_id, client_run_id, run_number, mode, language, status,
    turns_used, hints_used, clarification_used, show_solution_used, final_outcome, completed_at
  )
  VALUES (
    p_user_id, v_module_id, p_client_run_id, p_run_number, p_mode, p_language,
    CASE WHEN p_run_completed THEN 'completed' ELSE 'in_progress' END,
    p_turn_number, p_hints_used, p_clarification_used, p_show_solution_used,
    CASE WHEN p_run_completed THEN COALESCE(p_final_outcome, 'incomplete') ELSE NULL END,
    CASE WHEN p_run_completed THEN NOW() ELSE NULL END
  )
  ON CONFLICT (user_id, client_run_id) DO UPDATE
  SET turns_used = GREATEST(public.practice_runs.turns_used, EXCLUDED.turns_used),
      hints_used = GREATEST(public.practice_runs.hints_used, EXCLUDED.hints_used),
      clarification_used = public.practice_runs.clarification_used OR EXCLUDED.clarification_used,
      show_solution_used = public.practice_runs.show_solution_used OR EXCLUDED.show_solution_used,
      status = CASE WHEN EXCLUDED.status = 'completed' THEN 'completed' ELSE public.practice_runs.status END,
      final_outcome = COALESCE(EXCLUDED.final_outcome, public.practice_runs.final_outcome),
      completed_at = COALESCE(public.practice_runs.completed_at, EXCLUDED.completed_at)
  RETURNING id INTO v_run_id;

  INSERT INTO public.practice_turns (
    practice_run_id, user_id, turn_number, action, learner_message, tutor_message,
    tutor_status, hint_level, missing_concepts, detected_misconceptions,
    corrected_misconceptions, visual_focus, model_used
  )
  VALUES (
    v_run_id, p_user_id, p_turn_number, p_action, COALESCE(p_learner_message, ''), p_tutor_message,
    p_tutor_status, p_hint_level, COALESCE(p_missing_concepts, '[]'::jsonb),
    COALESCE(p_detected_misconceptions, '[]'::jsonb),
    COALESCE(p_corrected_misconceptions, '[]'::jsonb),
    p_visual_focus, COALESCE(p_model_used, 'gemini')
  )
  ON CONFLICT (practice_run_id, turn_number) DO UPDATE
  SET tutor_message = EXCLUDED.tutor_message,
      tutor_status = EXCLUDED.tutor_status,
      hint_level = EXCLUDED.hint_level,
      missing_concepts = EXCLUDED.missing_concepts,
      detected_misconceptions = EXCLUDED.detected_misconceptions,
      corrected_misconceptions = EXCLUDED.corrected_misconceptions,
      visual_focus = EXCLUDED.visual_focus,
      model_used = EXCLUDED.model_used;

  IF p_run_completed AND p_assessment IS NOT NULL THEN
    INSERT INTO public.run_assessments (
      practice_run_id, user_id, assessment_level, explanation,
      checkpoints_met, checkpoints_total, understood_checkpoints,
      needs_improvement_checkpoints, detected_misconceptions,
      corrected_misconceptions, recommendation
    )
    VALUES (
      v_run_id,
      p_user_id,
      p_assessment->>'level',
      COALESCE(p_assessment->>'explanation', ''),
      COALESCE((p_assessment->>'checkpointsMet')::INTEGER, 0),
      GREATEST(1, COALESCE((p_assessment->>'checkpointsTotal')::INTEGER, 1)),
      COALESCE(p_assessment->'understood', '[]'::jsonb),
      COALESCE(p_assessment->'needsImprovement', '[]'::jsonb),
      COALESCE(p_assessment->'detectedMisconceptions', '[]'::jsonb),
      COALESCE(p_assessment->'correctedMisconceptions', '[]'::jsonb),
      COALESCE(p_assessment->'recommendation', '{}'::jsonb)
    )
    ON CONFLICT (practice_run_id) DO NOTHING;

    -- Upsert module-level mastery summary row ('module_overall')
    INSERT INTO public.learner_checkpoint_mastery (
      user_id, module_id, checkpoint_key, mastery_score, mastery_level,
      attempts_count, sessions_completed, active_misconceptions,
      next_review_at, review_interval_days
    )
    VALUES (
      p_user_id, v_module_id, 'module_overall', p_mastery_score, p_mastery_level,
      1, 1, COALESCE(p_active_misconceptions, '[]'::jsonb),
      p_next_review_at, p_review_interval_days
    )
    ON CONFLICT (user_id, module_id, checkpoint_key) DO UPDATE
    SET mastery_score = EXCLUDED.mastery_score,
        mastery_level = EXCLUDED.mastery_level,
        attempts_count = public.learner_checkpoint_mastery.attempts_count + 1,
        sessions_completed = CASE
          WHEN COALESCE(v_prev_status, 'in_progress') <> 'completed'
          THEN public.learner_checkpoint_mastery.sessions_completed + 1
          ELSE public.learner_checkpoint_mastery.sessions_completed
        END,
        active_misconceptions = EXCLUDED.active_misconceptions,
        next_review_at = EXCLUDED.next_review_at,
        review_interval_days = EXCLUDED.review_interval_days;

    -- Upsert granular checkpoint rows for understood & needs_improvement checkpoints
    FOR v_checkpoint IN
      SELECT value, TRUE AS met FROM jsonb_array_elements(COALESCE(p_assessment->'understood', '[]'::jsonb))
      UNION ALL
      SELECT value, FALSE AS met FROM jsonb_array_elements(COALESCE(p_assessment->'needsImprovement', '[]'::jsonb))
    LOOP
      v_cp_key := regexp_replace(lower(COALESCE(v_checkpoint.value->>'id', '')), '[^a-z0-9_-]', '_', 'g');
      v_cp_met := v_checkpoint.met;
      IF char_length(v_cp_key) BETWEEN 1 AND 64 THEN
        INSERT INTO public.learner_checkpoint_mastery (
          user_id, module_id, checkpoint_key, mastery_score, mastery_level,
          attempts_count, sessions_completed, next_review_at, review_interval_days
        )
        VALUES (
          p_user_id, v_module_id, v_cp_key,
          CASE WHEN v_cp_met THEN 100 ELSE 35 END,
          CASE WHEN v_cp_met THEN 'Demonstrated Understanding' ELSE 'Getting Started' END,
          1, 1, p_next_review_at, p_review_interval_days
        )
        ON CONFLICT (user_id, module_id, checkpoint_key) DO UPDATE
        SET mastery_score = CASE
              WHEN v_cp_met THEN LEAST(100, GREATEST(public.learner_checkpoint_mastery.mastery_score, 85) + 5)
              ELSE GREATEST(20, ROUND(public.learner_checkpoint_mastery.mastery_score * 0.7)::INTEGER)
            END,
            mastery_level = CASE
              WHEN v_cp_met THEN 'Demonstrated Understanding'
              ELSE 'Developing'
            END,
            attempts_count = public.learner_checkpoint_mastery.attempts_count + 1,
            sessions_completed = public.learner_checkpoint_mastery.sessions_completed + 1,
            next_review_at = EXCLUDED.next_review_at,
            review_interval_days = EXCLUDED.review_interval_days;
      END IF;
    END LOOP;

    -- Increment learner_profiles counters once per newly completed run
    IF COALESCE(v_prev_status, 'in_progress') <> 'completed' THEN
      UPDATE public.learner_profiles
      SET total_sessions = LEAST(100000, total_sessions + 1),
          streak_days = p_streak_days,
          last_active_date = p_today_iso
      WHERE id = p_user_id;
    END IF;
  END IF;

  RETURN v_run_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_coding_submission_tx(
  p_user_id UUID,
  p_module_slug TEXT,
  p_language TEXT,
  p_mode TEXT,
  p_action TEXT,
  p_code TEXT,
  p_passed_count INTEGER,
  p_total_count INTEGER,
  p_all_passed BOOLEAN,
  p_compile_error TEXT,
  p_compile_error_line INTEGER,
  p_infinite_loop_detected BOOLEAN,
  p_timed_out BOOLEAN,
  p_has_ai_review BOOLEAN,
  p_ai_review JSONB,
  p_complexity_analysis JSONB,
  p_review_summary TEXT,
  p_model_used TEXT,
  p_test_results JSONB,
  p_mastery_score INTEGER,
  p_mastery_level TEXT,
  p_next_review_at DATE,
  p_review_interval_days INTEGER,
  p_streak_days INTEGER,
  p_today_iso DATE
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_module_id UUID;
  v_submission_id UUID;
  v_test JSONB;
BEGIN
  SELECT id INTO v_module_id FROM public.modules WHERE slug = p_module_slug;
  IF v_module_id IS NULL THEN
    RAISE EXCEPTION 'Unknown module slug: %', p_module_slug;
  END IF;

  INSERT INTO public.code_submissions (
    user_id, module_id, language, mode, action, code,
    passed_count, total_count, all_passed,
    compile_error, compile_error_line, infinite_loop_detected, timed_out,
    has_ai_review, ai_review, complexity_analysis, review_summary, model_used
  )
  VALUES (
    p_user_id, v_module_id, p_language, p_mode, p_action, p_code,
    p_passed_count, p_total_count, (p_passed_count = p_total_count AND p_all_passed),
    p_compile_error, p_compile_error_line, p_infinite_loop_detected, p_timed_out,
    p_has_ai_review, p_ai_review, p_complexity_analysis, COALESCE(p_review_summary, ''), p_model_used
  )
  RETURNING id INTO v_submission_id;

  FOR v_test IN SELECT value FROM jsonb_array_elements(COALESCE(p_test_results, '[]'::jsonb))
  LOOP
    INSERT INTO public.coding_test_results (
      submission_id, user_id, test_case_id, test_name, is_hidden,
      passed, expected_output, actual_output, runtime_error, iterations_executed
    )
    VALUES (
      v_submission_id,
      p_user_id,
      COALESCE(v_test->>'id', 'test'),
      COALESCE(v_test->>'name', 'Test Case'),
      COALESCE((v_test->>'isHidden')::BOOLEAN, FALSE),
      COALESCE((v_test->>'passed')::BOOLEAN, FALSE),
      CASE WHEN v_test ? 'expected' AND v_test->>'expected' IS NOT NULL THEN (v_test->>'expected')::INTEGER ELSE NULL END,
      CASE WHEN v_test ? 'actual' AND v_test->>'actual' IS NOT NULL THEN (v_test->>'actual')::INTEGER ELSE NULL END,
      v_test->>'runtimeError',
      GREATEST(0, COALESCE((v_test->>'iterationsExecuted')::INTEGER, 0))
    );
  END LOOP;

  INSERT INTO public.learner_checkpoint_mastery (
    user_id, module_id, checkpoint_key, mastery_score, mastery_level,
    attempts_count, sessions_completed, coding_passed,
    next_review_at, review_interval_days
  )
  VALUES (
    p_user_id, v_module_id, 'module_overall', p_mastery_score, p_mastery_level,
    1, 0, (p_passed_count = p_total_count AND p_all_passed),
    p_next_review_at, p_review_interval_days
  )
  ON CONFLICT (user_id, module_id, checkpoint_key) DO UPDATE
  SET mastery_score = GREATEST(public.learner_checkpoint_mastery.mastery_score, EXCLUDED.mastery_score),
      mastery_level = CASE
        WHEN GREATEST(public.learner_checkpoint_mastery.mastery_score, EXCLUDED.mastery_score) >= 85 THEN 'Demonstrated Understanding'
        WHEN GREATEST(public.learner_checkpoint_mastery.mastery_score, EXCLUDED.mastery_score) >= 55 THEN 'Developing'
        ELSE 'Getting Started'
      END,
      attempts_count = public.learner_checkpoint_mastery.attempts_count + 1,
      coding_passed = public.learner_checkpoint_mastery.coding_passed OR EXCLUDED.coding_passed,
      next_review_at = EXCLUDED.next_review_at,
      review_interval_days = EXCLUDED.review_interval_days;

  UPDATE public.learner_profiles
  SET total_coding_attempts = LEAST(100000, total_coding_attempts + 1),
      streak_days = p_streak_days,
      last_active_date = p_today_iso
  WHERE id = p_user_id;

  RETURN v_submission_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_practice_turn_tx FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_practice_turn_tx TO service_role;

REVOKE ALL ON FUNCTION public.save_coding_submission_tx FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_coding_submission_tx TO service_role;
