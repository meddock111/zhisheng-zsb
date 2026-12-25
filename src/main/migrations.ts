export interface Migration {
  version: number
  name: string
  sql: string
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'v1_core_practice_board_wrongbook',
    sql: `
      CREATE TABLE subjects (
        id INTEGER PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        short_name TEXT NOT NULL,
        sort_order INTEGER NOT NULL
      );

      CREATE TABLE chapters (
        id INTEGER PRIMARY KEY,
        subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        sort_order INTEGER NOT NULL,
        UNIQUE(subject_id, name)
      );

      CREATE TABLE knowledge_points (
        id INTEGER PRIMARY KEY,
        chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        sort_order INTEGER NOT NULL,
        UNIQUE(chapter_id, name)
      );

      CREATE TABLE questions (
        id TEXT PRIMARY KEY,
        subject_id INTEGER NOT NULL REFERENCES subjects(id),
        chapter_id INTEGER NOT NULL REFERENCES chapters(id),
        knowledge_point_id INTEGER NOT NULL REFERENCES knowledge_points(id),
        type TEXT NOT NULL CHECK(type IN ('single_choice','multiple_choice','true_false','fill_blank')),
        difficulty INTEGER NOT NULL CHECK(difficulty BETWEEN 1 AND 5),
        stem TEXT NOT NULL,
        material TEXT,
        answer_json TEXT NOT NULL,
        answer_aliases_json TEXT NOT NULL DEFAULT '[]',
        explanation_steps_json TEXT NOT NULL,
        common_mistakes_json TEXT NOT NULL,
        error_tags_json TEXT NOT NULL,
        correction_advice TEXT NOT NULL DEFAULT '',
        source_type TEXT NOT NULL CHECK(source_type IN ('original','public_official','open_license','authorized','user_import')),
        source_title TEXT NOT NULL,
        source_url TEXT,
        source_locator TEXT,
        source_accessed_at TEXT,
        copyright_status TEXT NOT NULL CHECK(copyright_status IN ('original','public_domain','cc_by','cc_by_sa','cc_by_nc','cc_by_nc_sa','authorized','unknown')),
        copyright_license TEXT NOT NULL,
        copyright_attribution TEXT,
        copyright_note TEXT NOT NULL DEFAULT '',
        review_status TEXT NOT NULL CHECK(review_status IN ('draft','pending','approved','rejected')),
        review_note TEXT NOT NULL DEFAULT '',
        reviewed_by TEXT,
        reviewed_at TEXT,
        version INTEGER NOT NULL DEFAULT 1 CHECK(version >= 1),
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')),
        content_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE UNIQUE INDEX idx_questions_content_hash ON questions(content_hash);
      CREATE INDEX idx_questions_filter ON questions(subject_id, chapter_id, status, review_status);

      CREATE TABLE question_options (
        question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
        option_key TEXT NOT NULL,
        content TEXT NOT NULL,
        sort_order INTEGER NOT NULL,
        PRIMARY KEY(question_id, option_key)
      );

      CREATE TABLE bookmarks (
        question_id TEXT PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL
      );

      CREATE TABLE question_flags (
        question_id TEXT PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
        note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE attempts (
        id TEXT PRIMARY KEY,
        mode TEXT NOT NULL CHECK(mode IN ('chapter','wrong','favorite')),
        fingerprint TEXT NOT NULL,
        title TEXT NOT NULL,
        subject_id INTEGER REFERENCES subjects(id),
        chapter_id INTEGER REFERENCES chapters(id),
        status TEXT NOT NULL CHECK(status IN ('active','completed','abandoned')),
        elapsed_ms INTEGER NOT NULL DEFAULT 0 CHECK(elapsed_ms >= 0),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        completed_at TEXT
      );

      CREATE INDEX idx_attempts_active_fingerprint ON attempts(fingerprint, status, updated_at);

      CREATE TABLE attempt_items (
        id TEXT PRIMARY KEY,
        attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
        question_id TEXT NOT NULL REFERENCES questions(id),
        position INTEGER NOT NULL,
        answer_json TEXT,
        is_correct INTEGER,
        submitted_at TEXT,
        duration_ms INTEGER NOT NULL DEFAULT 0 CHECK(duration_ms >= 0),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(attempt_id, position),
        UNIQUE(attempt_id, question_id)
      );

      CREATE INDEX idx_attempt_items_attempt ON attempt_items(attempt_id, position);

      CREATE TABLE board_documents (
        attempt_item_id TEXT PRIMARY KEY REFERENCES attempt_items(id) ON DELETE CASCADE,
        schema_version INTEGER NOT NULL DEFAULT 1,
        scene_json TEXT NOT NULL,
        revision INTEGER NOT NULL DEFAULT 0 CHECK(revision >= 0),
        locked_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE wrong_questions (
        question_id TEXT PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
        wrong_count INTEGER NOT NULL DEFAULT 1 CHECK(wrong_count >= 1),
        first_wrong_at TEXT NOT NULL,
        last_wrong_at TEXT NOT NULL,
        last_wrong_attempt_item_id TEXT REFERENCES attempt_items(id) ON DELETE SET NULL,
        last_wrong_answer_json TEXT,
        resolved_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX idx_wrong_active ON wrong_questions(resolved_at, last_wrong_at);

      CREATE TABLE app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `
  },
  {
    version: 2,
    name: 'v2_ai_generation_explanations_and_question_origin',
    sql: `
      ALTER TABLE questions
        ADD COLUMN origin TEXT NOT NULL DEFAULT 'human'
        CHECK(origin IN ('human','ai','import','variant'));

      CREATE TABLE ai_generations (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL CHECK(kind IN ('questions')),
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        subject TEXT,
        chapter TEXT,
        request_json TEXT NOT NULL,
        response_json TEXT,
        status TEXT NOT NULL CHECK(status IN ('pending_review','failed')),
        question_ids_json TEXT NOT NULL DEFAULT '[]',
        rejected_json TEXT NOT NULL DEFAULT '[]',
        error TEXT,
        created_at TEXT NOT NULL,
        completed_at TEXT
      );

      CREATE INDEX idx_ai_generations_created ON ai_generations(created_at);

      CREATE TABLE ai_explanations (
        id TEXT PRIMARY KEY,
        attempt_item_id TEXT NOT NULL UNIQUE REFERENCES attempt_items(id) ON DELETE CASCADE,
        question_id TEXT NOT NULL REFERENCES questions(id),
        content_json TEXT NOT NULL,
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX idx_ai_explanations_question ON ai_explanations(question_id);
    `
  },
  {
    version: 3,
    name: 'v3_review_exams_stats_and_ai_grades',
    sql: `
      CREATE TABLE review_schedules (
        question_id TEXT PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
        interval_days INTEGER NOT NULL DEFAULT 1 CHECK(interval_days >= 0),
        step_index INTEGER NOT NULL DEFAULT 0 CHECK(step_index >= 0),
        ease REAL NOT NULL DEFAULT 2.5,
        due_at TEXT NOT NULL,
        last_reviewed_at TEXT,
        last_result TEXT CHECK(last_result IN ('correct','wrong')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX idx_review_schedules_due ON review_schedules(due_at);

      CREATE TABLE exam_sessions (
        id TEXT PRIMARY KEY,
        attempt_id TEXT NOT NULL UNIQUE REFERENCES attempts(id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK(kind IN ('mock','smart','timed')),
        title TEXT NOT NULL,
        subject_code TEXT,
        difficulty INTEGER,
        duration_minutes INTEGER NOT NULL CHECK(duration_minutes BETWEEN 1 AND 600),
        started_at TEXT NOT NULL,
        deadline_at TEXT NOT NULL,
        finished_at TEXT,
        auto_submitted INTEGER NOT NULL DEFAULT 0 CHECK(auto_submitted IN (0,1)),
        config_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );

      CREATE INDEX idx_exam_sessions_finished ON exam_sessions(finished_at);

      CREATE TABLE ai_grades (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL CHECK(kind IN ('solution','essay')),
        subject_code TEXT,
        prompt TEXT NOT NULL,
        answer TEXT NOT NULL,
        rubric TEXT,
        content_json TEXT NOT NULL,
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX idx_ai_grades_created ON ai_grades(created_at);
    `
  },
  {
    version: 4,
    name: 'v4_authorized_real_exam_papers',
    sql: `
      CREATE TABLE real_papers (
        id TEXT PRIMARY KEY,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE real_paper_attempts (
        id TEXT PRIMARY KEY,
        paper_id TEXT NOT NULL REFERENCES real_papers(id) ON DELETE CASCADE,
        result_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX idx_real_paper_attempts_paper ON real_paper_attempts(paper_id, created_at);
    `
  },
  {
    version: 5,
    name: 'v5_user_tips_and_image_answer_cards',
    sql: `
      CREATE TABLE user_tips (
        id TEXT PRIMARY KEY,
        subject_code TEXT NOT NULL,
        chapter TEXT NOT NULL,
        category TEXT NOT NULL,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        mnemonic TEXT NOT NULL DEFAULT '',
        example TEXT NOT NULL DEFAULT '',
        caution TEXT NOT NULL DEFAULT '',
        keywords_json TEXT NOT NULL DEFAULT '[]',
        difficulty INTEGER NOT NULL DEFAULT 2,
        source TEXT NOT NULL DEFAULT 'user_image',
        verified INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      CREATE INDEX idx_user_tips_subject_chapter ON user_tips(subject_code, chapter);

      CREATE TABLE image_answer_cards (
        id TEXT PRIMARY KEY,
        subject_code TEXT NOT NULL,
        chapter TEXT NOT NULL,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        explanation TEXT NOT NULL DEFAULT '',
        source_title TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX idx_image_answer_cards_subject ON image_answer_cards(subject_code, created_at);
    `
  }
]
