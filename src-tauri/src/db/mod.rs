pub mod queries;

use chrono::{Duration, Local, SecondsFormat, Utc};
use rusqlite::{params, Connection};
use std::path::Path;
use std::sync::Mutex;

pub struct DbState(pub Mutex<Connection>);

impl DbState {
    pub fn lock(&self) -> Result<std::sync::MutexGuard<'_, Connection>, String> {
        self.0
            .lock()
            .map_err(|_| "Failed to acquire database lock.".to_string())
    }
}

const SCHEMA_SQL: &str = r#"
CREATE TABLE IF NOT EXISTS todos (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Personal',
    is_done INTEGER NOT NULL DEFAULT 0,
    due_date TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notes (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL DEFAULT 'Daily Note',
    content TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schedules (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    event_date TEXT NOT NULL DEFAULT '',
    start_time TEXT NOT NULL,
    end_time TEXT,
    source TEXT NOT NULL DEFAULT 'local',
    external_id TEXT UNIQUE,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gmail_cache (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL DEFAULT 'google',
    sender TEXT NOT NULL,
    subject TEXT NOT NULL,
    snippet TEXT NOT NULL,
    received_at TEXT NOT NULL,
    is_unread INTEGER NOT NULL DEFAULT 1,
    web_link TEXT,
    cached_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pomodoro_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    duration_minutes INTEGER NOT NULL,
    completed_at TEXT NOT NULL
);
"#;

const STARTER_NOTE_CONTENT: &str = "# Morning Focus\n- Keep workspace calm: zero notifications until 11:30.\n- Test dragging widgets across columns in Edit Layout mode.\n- Try `[` and `]` to step through all 6 editorial themes.\n\n## Scratchpad\nSelecting this text while the board is locked should feel natural.";

pub fn today_local_ymd() -> String {
    Local::now().format("%Y-%m-%d").to_string()
}

pub fn init_db(app_data_dir: &Path) -> Result<Connection, String> {
    std::fs::create_dir_all(app_data_dir)
        .map_err(|e| format!("Failed to create app data directory: {e}"))?;

    let db_path = app_data_dir.join("dashboard.db");
    let conn = Connection::open(&db_path).map_err(|e| {
        format!(
            "Failed to open SQLite database at '{}': {e}",
            db_path.display()
        )
    })?;

    init_connection(conn)
}

pub fn init_connection(mut conn: Connection) -> Result<Connection, String> {
    conn.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA foreign_keys = ON;
         PRAGMA busy_timeout = 5000;",
    )
    .map_err(|e| format!("Failed to configure SQLite pragmas: {e}"))?;

    conn.execute_batch(SCHEMA_SQL)
        .map_err(|e| format!("Failed to apply database schema: {e}"))?;

    let user_version: i64 = conn
        .query_row("PRAGMA user_version", [], |row| row.get(0))
        .map_err(|e| format!("Failed to inspect database user_version: {e}"))?;

    if user_version < 2 {
        ensure_gmail_cache_columns(&conn)?;
    }

    if user_version == 0 {
        seed_initial_data(&mut conn)?;
    } else {
        if user_version < 3 {
            cleanup_legacy_mock_cloud_rows(&mut conn)?;
        }
        if user_version < 4 {
            ensure_schedule_event_date_column(&conn)?;
            conn.execute_batch("PRAGMA user_version = 4;")
                .map_err(|e| format!("Failed to update database user_version to 4: {e}"))?;
        }
    }

    Ok(conn)
}

fn ensure_schedule_event_date_column(conn: &Connection) -> Result<(), String> {
    let mut stmt = conn
        .prepare("PRAGMA table_info(schedules)")
        .map_err(|e| format!("Failed to inspect schedules table columns: {e}"))?;

    let existing_columns = stmt
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(|e| format!("Failed to query schedules table columns: {e}"))?
        .collect::<Result<Vec<String>, _>>()
        .map_err(|e| format!("Failed to decode schedules column name: {e}"))?;

    if !existing_columns.iter().any(|col| col == "event_date") {
        conn.execute_batch("ALTER TABLE schedules ADD COLUMN event_date TEXT NOT NULL DEFAULT '';")
            .map_err(|e| format!("Failed to add event_date column to schedules: {e}"))?;
    }

    let today = today_local_ymd();
    conn.execute(
        "UPDATE schedules SET event_date = ?1 WHERE TRIM(event_date) = ''",
        params![today],
    )
    .map_err(|e| format!("Failed to backfill event_date on schedules: {e}"))?;

    Ok(())
}

fn cleanup_legacy_mock_cloud_rows(conn: &mut Connection) -> Result<(), String> {
    let tx = conn
        .transaction()
        .map_err(|e| format!("Failed to begin v3 cleanup transaction: {e}"))?;

    tx.execute(
        "DELETE FROM gmail_cache WHERE id IN ('mail-1', 'mail-2', 'mail-3') AND web_link IS NULL",
        [],
    )
    .map_err(|e| format!("Failed to remove legacy mock mail rows: {e}"))?;

    tx.execute(
        "DELETE FROM schedules WHERE id IN ('sched-2', 'sched-3') AND source = 'google' AND external_id IS NULL",
        [],
    )
    .map_err(|e| format!("Failed to remove legacy mock google schedules: {e}"))?;

    tx.execute_batch("PRAGMA user_version = 3;")
        .map_err(|e| format!("Failed to update database user_version to 3: {e}"))?;

    tx.commit()
        .map_err(|e| format!("Failed to commit v3 cleanup transaction: {e}"))?;

    Ok(())
}

fn ensure_gmail_cache_columns(conn: &Connection) -> Result<(), String> {
    let mut stmt = conn
        .prepare("PRAGMA table_info(gmail_cache)")
        .map_err(|e| format!("Failed to inspect gmail_cache table columns: {e}"))?;

    let existing_columns = stmt
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(|e| format!("Failed to query gmail_cache table columns: {e}"))?
        .collect::<Result<Vec<String>, _>>()
        .map_err(|e| format!("Failed to decode gmail_cache column name: {e}"))?;

    if !existing_columns.iter().any(|col| col == "provider") {
        conn.execute_batch(
            "ALTER TABLE gmail_cache ADD COLUMN provider TEXT NOT NULL DEFAULT 'google';",
        )
        .map_err(|e| format!("Failed to add provider column to gmail_cache: {e}"))?;
    }

    if !existing_columns.iter().any(|col| col == "web_link") {
        conn.execute_batch("ALTER TABLE gmail_cache ADD COLUMN web_link TEXT;")
            .map_err(|e| format!("Failed to add web_link column to gmail_cache: {e}"))?;
    }

    Ok(())
}

fn seed_initial_data(conn: &mut Connection) -> Result<(), String> {
    let base_now = Utc::now();
    let now_str = base_now.to_rfc3339_opts(SecondsFormat::Millis, true);

    struct StarterTodo {
        id: &'static str,
        title: &'static str,
        category: &'static str,
        is_done: i64,
        due_date: Option<&'static str>,
        offset_secs: i64,
    }

    let starter_todos = [
        StarterTodo {
            id: "todo-1",
            title: "Finalize Bento drag-and-drop board polish",
            category: "Work",
            is_done: 1,
            due_date: Some("Today"),
            offset_secs: 1,
        },
        StarterTodo {
            id: "todo-2",
            title: "Review IEEE methodology draft Section 3.2",
            category: "Work",
            is_done: 0,
            due_date: Some("Today 16:00"),
            offset_secs: 2,
        },
        StarterTodo {
            id: "todo-3",
            title: "Audit contrast ratios for Swiss E-Ink & Floating Glass",
            category: "Work",
            is_done: 0,
            due_date: Some("Tomorrow"),
            offset_secs: 3,
        },
        StarterTodo {
            id: "todo-4",
            title: "Refill pour-over beans & desk carafe",
            category: "Personal",
            is_done: 0,
            due_date: Some("Today"),
            offset_secs: 4,
        },
        StarterTodo {
            id: "todo-5",
            title: "Evening 30-minute walk before dusk",
            category: "Personal",
            is_done: 0,
            due_date: None,
            offset_secs: 5,
        },
    ];

    struct StarterSchedule {
        id: &'static str,
        title: &'static str,
        start_time: &'static str,
        end_time: Option<&'static str>,
        source: &'static str,
    }

    let starter_schedules = [
        StarterSchedule {
            id: "sched-1",
            title: "Deep Work: Architecture & Layout Review",
            start_time: "09:00",
            end_time: Some("10:30"),
            source: "local",
        },
        StarterSchedule {
            id: "sched-4",
            title: "Wrap-up & Tomorrow's Top 3",
            start_time: "17:15",
            end_time: Some("17:45"),
            source: "local",
        },
    ];

    let tx = conn
        .transaction()
        .map_err(|e| format!("Failed to begin seed transaction: {e}"))?;

    for item in starter_todos {
        let ts = (base_now - Duration::seconds(item.offset_secs))
            .to_rfc3339_opts(SecondsFormat::Millis, true);
        tx.execute(
            "INSERT OR IGNORE INTO todos (id, title, category, is_done, due_date, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                item.id,
                item.title,
                item.category,
                item.is_done,
                item.due_date,
                ts,
                ts
            ],
        )
        .map_err(|e| format!("Failed to seed starter todo '{}': {e}", item.id))?;
    }

    tx.execute(
        "INSERT OR IGNORE INTO notes (id, title, content, updated_at)
         VALUES (?1, ?2, ?3, ?4)",
        params![
            queries::DAILY_NOTE_ID,
            "Daily Note",
            STARTER_NOTE_CONTENT,
            now_str
        ],
    )
    .map_err(|e| format!("Failed to seed starter daily note: {e}"))?;

    let today_ymd = today_local_ymd();
    for item in starter_schedules {
        tx.execute(
            "INSERT OR IGNORE INTO schedules (id, title, event_date, start_time, end_time, source, external_id, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL, ?7)",
            params![
                item.id,
                item.title,
                today_ymd,
                item.start_time,
                item.end_time,
                item.source,
                now_str
            ],
        )
        .map_err(|e| format!("Failed to seed starter schedule '{}': {e}", item.id))?;
    }

    tx.execute_batch("PRAGMA user_version = 4;")
        .map_err(|e| format!("Failed to update database user_version: {e}"))?;

    tx.commit()
        .map_err(|e| format!("Failed to commit seed transaction: {e}"))?;

    Ok(())
}
