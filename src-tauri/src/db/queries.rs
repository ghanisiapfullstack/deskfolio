use chrono::{Local, NaiveDate, SecondsFormat, Utc};
use rusqlite::{params, Connection, Error as SqlError};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

pub const DAILY_NOTE_ID: &str = "daily-note";
const MAX_TITLE_CHARS: usize = 300;
const MAX_NOTE_CONTENT_CHARS: usize = 200_000;
const MAX_MAIL_CACHE_PER_PROVIDER: usize = 20;
const MAX_EXTERNAL_SCHEDULES_PER_PROVIDER: usize = 150;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TodoItem {
    pub id: String,
    pub title: String,
    pub category: String,
    pub is_done: bool,
    pub due_date: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateTodoPayload {
    pub title: String,
    pub category: String,
    pub due_date: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateTodoPayload {
    pub id: String,
    pub title: String,
    pub category: String,
    pub due_date: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct NoteDocument {
    pub id: String,
    pub title: String,
    pub content: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveNotePayload {
    pub id: String,
    pub title: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleEvent {
    pub id: String,
    pub title: String,
    pub event_date: String,
    pub start_time: String,
    pub end_time: Option<String>,
    pub source: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateSchedulePayload {
    pub title: String,
    #[serde(default)]
    pub event_date: String,
    pub start_time: String,
    pub end_time: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSchedulePayload {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub event_date: String,
    pub start_time: String,
    pub end_time: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MailPreview {
    pub id: String,
    pub provider: String,
    pub sender: String,
    pub subject: String,
    pub snippet: String,
    pub received_at: String,
    pub is_unread: bool,
    pub web_link: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ExternalScheduleInput {
    pub external_id: String,
    pub title: String,
    #[serde(default)]
    pub event_date: String,
    pub start_time: String,
    pub end_time: Option<String>,
}

pub fn normalize_event_date(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.len() == 10 && NaiveDate::parse_from_str(trimmed, "%Y-%m-%d").is_ok() {
        trimmed.to_string()
    } else {
        crate::db::today_local_ymd()
    }
}

fn now_iso8601() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}

fn normalize_category(category: &str) -> &'static str {
    match category.trim() {
        "Work" => "Work",
        "Personal" => "Personal",
        _ => "Personal",
    }
}

fn normalize_optional_text(value: Option<String>) -> Option<String> {
    value.and_then(|raw| {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            None
        } else {
            Some(trimmed.to_string())
        }
    })
}

fn map_todo_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<TodoItem> {
    let is_done_int: i64 = row.get(3)?;
    Ok(TodoItem {
        id: row.get(0)?,
        title: row.get(1)?,
        category: row.get(2)?,
        is_done: is_done_int != 0,
        due_date: row.get(4)?,
        created_at: row.get(5)?,
        updated_at: row.get(6)?,
    })
}

fn get_todo_by_id(conn: &Connection, id: &str) -> Result<TodoItem, String> {
    conn.query_row(
        "SELECT id, title, category, is_done, due_date, created_at, updated_at
         FROM todos
         WHERE id = ?1",
        params![id],
        map_todo_row,
    )
    .map_err(|e| match e {
        SqlError::QueryReturnedNoRows => format!("Todo with id '{id}' was not found."),
        other => format!("Failed to read todo '{id}': {other}"),
    })
}

pub fn list_todos(conn: &Connection) -> Result<Vec<TodoItem>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, title, category, is_done, due_date, created_at, updated_at
             FROM todos
             ORDER BY created_at DESC, rowid DESC",
        )
        .map_err(|e| format!("Failed to prepare todo list query: {e}"))?;

    let rows = stmt
        .query_map([], map_todo_row)
        .map_err(|e| format!("Failed to execute todo list query: {e}"))?;

    let mut todos = Vec::new();
    for row in rows {
        todos.push(row.map_err(|e| format!("Failed to decode todo row: {e}"))?);
    }
    Ok(todos)
}

pub fn create_todo(conn: &Connection, payload: CreateTodoPayload) -> Result<TodoItem, String> {
    let title: String = payload.title.trim().chars().take(MAX_TITLE_CHARS).collect();
    if title.is_empty() {
        return Err("Todo title cannot be empty.".to_string());
    }

    let category = normalize_category(&payload.category).to_string();
    let due_date = normalize_optional_text(payload.due_date);
    let id = format!("todo-{}", Uuid::new_v4());
    let now = now_iso8601();

    conn.execute(
        "INSERT INTO todos (id, title, category, is_done, due_date, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![id, title, category, 0_i64, due_date, now, now],
    )
    .map_err(|e| format!("Failed to create todo: {e}"))?;

    Ok(TodoItem {
        id,
        title,
        category,
        is_done: false,
        due_date,
        created_at: now.clone(),
        updated_at: now,
    })
}

pub fn restore_todo(conn: &Connection, todo: TodoItem) -> Result<TodoItem, String> {
    let id = todo.id.trim().to_string();
    if id.is_empty() {
        return Err("Todo id cannot be empty when restoring.".to_string());
    }

    let title = todo.title.trim().to_string();
    if title.is_empty() {
        return Err("Todo title cannot be empty when restoring.".to_string());
    }

    let category = normalize_category(&todo.category).to_string();
    let due_date = normalize_optional_text(todo.due_date);
    let fallback_now = now_iso8601();
    let created_at = if todo.created_at.trim().is_empty() {
        fallback_now.clone()
    } else {
        todo.created_at.trim().to_string()
    };
    let updated_at = if todo.updated_at.trim().is_empty() {
        fallback_now
    } else {
        todo.updated_at.trim().to_string()
    };
    let is_done_int: i64 = if todo.is_done { 1 } else { 0 };

    conn.execute(
        "INSERT OR REPLACE INTO todos (id, title, category, is_done, due_date, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![id, title, category, is_done_int, due_date, created_at, updated_at],
    )
    .map_err(|e| format!("Failed to restore todo '{id}': {e}"))?;

    Ok(TodoItem {
        id,
        title,
        category,
        is_done: todo.is_done,
        due_date,
        created_at,
        updated_at,
    })
}

pub fn toggle_todo(conn: &Connection, id: &str) -> Result<TodoItem, String> {
    let trimmed_id = id.trim();
    if trimmed_id.is_empty() {
        return Err("Todo id cannot be empty.".to_string());
    }

    let now = now_iso8601();
    let affected = conn
        .execute(
            "UPDATE todos
             SET is_done = CASE WHEN is_done = 0 THEN 1 ELSE 0 END,
                 updated_at = ?1
             WHERE id = ?2",
            params![now, trimmed_id],
        )
        .map_err(|e| format!("Failed to toggle todo '{trimmed_id}': {e}"))?;

    if affected == 0 {
        return Err(format!("Todo with id '{trimmed_id}' was not found."));
    }

    get_todo_by_id(conn, trimmed_id)
}

pub fn update_todo_title(conn: &Connection, id: &str, title: &str) -> Result<TodoItem, String> {
    let trimmed_id = id.trim();
    if trimmed_id.is_empty() {
        return Err("Todo id cannot be empty.".to_string());
    }

    let trimmed_title = title.trim();
    if trimmed_title.is_empty() {
        return Err("Todo title cannot be empty.".to_string());
    }

    let now = now_iso8601();
    let affected = conn
        .execute(
            "UPDATE todos
             SET title = ?1,
                 updated_at = ?2
             WHERE id = ?3",
            params![trimmed_title, now, trimmed_id],
        )
        .map_err(|e| format!("Failed to update todo '{trimmed_id}': {e}"))?;

    if affected == 0 {
        return Err(format!("Todo with id '{trimmed_id}' was not found."));
    }

    get_todo_by_id(conn, trimmed_id)
}

pub fn update_todo(conn: &Connection, payload: UpdateTodoPayload) -> Result<TodoItem, String> {
    let trimmed_id = payload.id.trim();
    if trimmed_id.is_empty() {
        return Err("Todo id cannot be empty.".to_string());
    }

    let trimmed_title = payload.title.trim();
    if trimmed_title.is_empty() {
        return Err("Todo title cannot be empty.".to_string());
    }

    let category = normalize_category(&payload.category);
    let due_date = normalize_optional_text(payload.due_date);
    let now = now_iso8601();

    let affected = conn
        .execute(
            "UPDATE todos
             SET title = ?1,
                 category = ?2,
                 due_date = ?3,
                 updated_at = ?4
             WHERE id = ?5",
            params![trimmed_title, category, due_date, now, trimmed_id],
        )
        .map_err(|e| format!("Failed to update todo '{trimmed_id}': {e}"))?;

    if affected == 0 {
        return Err(format!("Todo with id '{trimmed_id}' was not found."));
    }

    get_todo_by_id(conn, trimmed_id)
}

pub fn delete_todo(conn: &Connection, id: &str) -> Result<bool, String> {
    let trimmed_id = id.trim();
    if trimmed_id.is_empty() {
        return Err("Todo id cannot be empty.".to_string());
    }

    let affected = conn
        .execute("DELETE FROM todos WHERE id = ?1", params![trimmed_id])
        .map_err(|e| format!("Failed to delete todo '{trimmed_id}': {e}"))?;

    Ok(affected > 0)
}

pub fn get_daily_note(conn: &Connection) -> Result<NoteDocument, String> {
    let result = conn.query_row(
        "SELECT id, title, content, updated_at
         FROM notes
         WHERE id = ?1",
        params![DAILY_NOTE_ID],
        |row| {
            Ok(NoteDocument {
                id: row.get(0)?,
                title: row.get(1)?,
                content: row.get(2)?,
                updated_at: row.get(3)?,
            })
        },
    );

    match result {
        Ok(note) => Ok(note),
        Err(SqlError::QueryReturnedNoRows) => {
            let now = now_iso8601();
            let note = NoteDocument {
                id: DAILY_NOTE_ID.to_string(),
                title: "Daily Note".to_string(),
                content: String::new(),
                updated_at: now,
            };
            conn.execute(
                "INSERT INTO notes (id, title, content, updated_at)
                 VALUES (?1, ?2, ?3, ?4)",
                params![note.id, note.title, note.content, note.updated_at],
            )
            .map_err(|e| format!("Failed to initialize daily note: {e}"))?;
            Ok(note)
        }
        Err(other) => Err(format!("Failed to load daily note: {other}")),
    }
}

pub fn upsert_note(conn: &Connection, payload: SaveNotePayload) -> Result<NoteDocument, String> {
    let id = if payload.id.trim().is_empty() {
        DAILY_NOTE_ID.to_string()
    } else {
        payload.id.trim().to_string()
    };

    let title = if payload.title.trim().is_empty() {
        "Daily Note".to_string()
    } else {
        payload.title.trim().to_string()
    };

    let updated_at = now_iso8601();
    let bounded_content: String = payload
        .content
        .chars()
        .take(MAX_NOTE_CONTENT_CHARS)
        .collect();

    conn.execute(
        "INSERT INTO notes (id, title, content, updated_at)
         VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(id) DO UPDATE SET
             title = excluded.title,
             content = excluded.content,
             updated_at = excluded.updated_at",
        params![id, title, bounded_content, updated_at],
    )
    .map_err(|e| format!("Failed to save note '{id}': {e}"))?;

    Ok(NoteDocument {
        id,
        title,
        content: bounded_content,
        updated_at,
    })
}

fn map_schedule_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<ScheduleEvent> {
    Ok(ScheduleEvent {
        id: row.get(0)?,
        title: row.get(1)?,
        event_date: row.get(2)?,
        start_time: row.get(3)?,
        end_time: row.get(4)?,
        source: row.get(5)?,
        updated_at: row.get(6)?,
    })
}

fn get_schedule_by_id(conn: &Connection, id: &str) -> Result<ScheduleEvent, String> {
    conn.query_row(
        "SELECT id, title, event_date, start_time, end_time, source, updated_at
         FROM schedules
         WHERE id = ?1",
        params![id],
        map_schedule_row,
    )
    .map_err(|e| match e {
        SqlError::QueryReturnedNoRows => format!("Schedule with id '{id}' was not found."),
        other => format!("Failed to read schedule '{id}': {other}"),
    })
}

pub fn list_schedules(conn: &Connection) -> Result<Vec<ScheduleEvent>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, title, event_date, start_time, end_time, source, updated_at
             FROM schedules
             ORDER BY event_date ASC, start_time ASC, rowid ASC",
        )
        .map_err(|e| format!("Failed to prepare schedule list query: {e}"))?;

    let rows = stmt
        .query_map([], map_schedule_row)
        .map_err(|e| format!("Failed to execute schedule list query: {e}"))?;

    let mut schedules = Vec::new();
    for row in rows {
        schedules.push(row.map_err(|e| format!("Failed to decode schedule row: {e}"))?);
    }
    Ok(schedules)
}

pub fn create_schedule(
    conn: &Connection,
    payload: CreateSchedulePayload,
) -> Result<ScheduleEvent, String> {
    let title = payload.title.trim().to_string();
    if title.is_empty() {
        return Err("Schedule title cannot be empty.".to_string());
    }

    let start_time = payload.start_time.trim().to_string();
    if start_time.is_empty() {
        return Err("Schedule start time cannot be empty.".to_string());
    }

    let event_date = normalize_event_date(&payload.event_date);
    let end_time = normalize_optional_text(payload.end_time);
    let id = format!("sched-{}", Uuid::new_v4());
    let source = "local".to_string();
    let updated_at = now_iso8601();

    conn.execute(
        "INSERT INTO schedules (id, title, event_date, start_time, end_time, source, external_id, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL, ?7)",
        params![id, title, event_date, start_time, end_time, source, updated_at],
    )
    .map_err(|e| format!("Failed to create schedule: {e}"))?;

    Ok(ScheduleEvent {
        id,
        title,
        event_date,
        start_time,
        end_time,
        source,
        updated_at,
    })
}

pub fn update_schedule(
    conn: &Connection,
    payload: UpdateSchedulePayload,
) -> Result<ScheduleEvent, String> {
    let trimmed_id = payload.id.trim();
    if trimmed_id.is_empty() {
        return Err("Schedule id cannot be empty.".to_string());
    }

    let trimmed_title = payload.title.trim();
    if trimmed_title.is_empty() {
        return Err("Schedule title cannot be empty.".to_string());
    }

    let trimmed_start = payload.start_time.trim();
    if trimmed_start.is_empty() {
        return Err("Schedule start time cannot be empty.".to_string());
    }

    let event_date = normalize_event_date(&payload.event_date);
    let end_time = normalize_optional_text(payload.end_time);
    let updated_at = now_iso8601();

    let affected = conn
        .execute(
            "UPDATE schedules
             SET title = ?1,
                 event_date = ?2,
                 start_time = ?3,
                 end_time = ?4,
                 updated_at = ?5
             WHERE id = ?6",
            params![
                trimmed_title,
                event_date,
                trimmed_start,
                end_time,
                updated_at,
                trimmed_id
            ],
        )
        .map_err(|e| format!("Failed to update schedule '{trimmed_id}': {e}"))?;

    if affected == 0 {
        return Err(format!("Schedule with id '{trimmed_id}' was not found."));
    }

    get_schedule_by_id(conn, trimmed_id)
}

pub fn delete_schedule(conn: &Connection, id: &str) -> Result<bool, String> {
    let trimmed_id = id.trim();
    if trimmed_id.is_empty() {
        return Err("Schedule id cannot be empty.".to_string());
    }

    let affected = conn
        .execute("DELETE FROM schedules WHERE id = ?1", params![trimmed_id])
        .map_err(|e| format!("Failed to delete schedule '{trimmed_id}': {e}"))?;

    Ok(affected > 0)
}

pub fn log_pomodoro_session(conn: &Connection, duration_minutes: i64) -> Result<i64, String> {
    if !(1..=180).contains(&duration_minutes) {
        return Err("Pomodoro duration must be between 1 and 180 minutes.".to_string());
    }

    let completed_at = Local::now().to_rfc3339_opts(SecondsFormat::Millis, true);
    conn.execute(
        "INSERT INTO pomodoro_logs (duration_minutes, completed_at) VALUES (?1, ?2)",
        params![duration_minutes, completed_at],
    )
    .map_err(|e| format!("Failed to log pomodoro session: {e}"))?;

    count_today_pomodoros(conn)
}

pub fn count_today_pomodoros(conn: &Connection) -> Result<i64, String> {
    let today_prefix = format!("{}%", Local::now().format("%Y-%m-%d"));
    conn.query_row(
        "SELECT COUNT(*) FROM pomodoro_logs WHERE completed_at LIKE ?1",
        params![today_prefix],
        |row| row.get(0),
    )
    .map_err(|e| format!("Failed to count today's pomodoro sessions: {e}"))
}

pub fn list_pomodoro_dates_in_month(
    conn: &Connection,
    year_month: &str,
) -> Result<Vec<String>, String> {
    let trimmed = year_month.trim();
    let bytes = trimmed.as_bytes();
    let valid_format = bytes.len() == 7
        && bytes[0..4].iter().all(u8::is_ascii_digit)
        && bytes[4] == b'-'
        && bytes[5..7].iter().all(u8::is_ascii_digit);
    let valid_month = valid_format
        && trimmed[5..7]
            .parse::<u32>()
            .map(|m| (1..=12).contains(&m))
            .unwrap_or(false);
    if !valid_month {
        return Err(format!("Invalid year_month '{trimmed}'. Expected YYYY-MM."));
    }

    let prefix = format!("{trimmed}-%");
    let mut stmt = conn
        .prepare(
            "SELECT DISTINCT substr(completed_at, 1, 10)
             FROM pomodoro_logs
             WHERE completed_at LIKE ?1
             ORDER BY 1 ASC",
        )
        .map_err(|e| format!("Failed to prepare pomodoro month query: {e}"))?;

    let rows = stmt
        .query_map(params![prefix], |row| row.get::<_, String>(0))
        .map_err(|e| format!("Failed to execute pomodoro month query: {e}"))?;

    let mut dates = Vec::new();
    for row in rows {
        dates.push(row.map_err(|e| format!("Failed to decode pomodoro date row: {e}"))?);
    }
    Ok(dates)
}

fn validate_external_provider(provider: &str) -> Result<&'static str, String> {
    match provider.trim().to_ascii_lowercase().as_str() {
        "google" => Ok("google"),
        "outlook" => Ok("outlook"),
        other => Err(format!("Unsupported cloud provider '{other}'.")),
    }
}

fn sanitize_single_line_text(raw: &str, max_chars: usize) -> String {
    let mut out = String::new();
    let mut prev_space = true;
    for ch in raw.chars() {
        let mapped = match ch {
            '\r' | '\n' | '\t' => Some(' '),
            c if c.is_control() => None,
            c => Some(c),
        };
        if let Some(c) = mapped {
            if c.is_whitespace() {
                if !prev_space {
                    out.push(' ');
                    prev_space = true;
                }
            } else {
                out.push(c);
                prev_space = false;
            }
        }
    }
    out.trim().chars().take(max_chars).collect()
}

fn sanitize_https_web_link(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim();
    if trimmed.is_empty()
        || !trimmed.starts_with("https://")
        || trimmed.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return None;
    }
    let after_scheme = &trimmed[8..];
    let host = after_scheme
        .split(['/', '?', '#'])
        .next()
        .unwrap_or_default();
    if host.is_empty() || host.starts_with('.') {
        return None;
    }
    Some(trimmed.chars().take(512).collect())
}

fn map_mail_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<MailPreview> {
    let is_unread_int: i64 = row.get(6)?;
    Ok(MailPreview {
        id: row.get(0)?,
        provider: row.get(1)?,
        sender: row.get(2)?,
        subject: row.get(3)?,
        snippet: row.get(4)?,
        received_at: row.get(5)?,
        is_unread: is_unread_int != 0,
        web_link: row.get(7)?,
    })
}

pub fn list_mail_cache(conn: &Connection) -> Result<Vec<MailPreview>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, provider, sender, subject, snippet, received_at, is_unread, web_link
             FROM gmail_cache
             ORDER BY cached_at DESC, rowid ASC
             LIMIT 30",
        )
        .map_err(|e| format!("Failed to prepare mail cache query: {e}"))?;

    let rows = stmt
        .query_map([], map_mail_row)
        .map_err(|e| format!("Failed to execute mail cache query: {e}"))?;

    let mut mails = Vec::new();
    for row in rows {
        mails.push(row.map_err(|e| format!("Failed to decode mail cache row: {e}"))?);
    }
    Ok(mails)
}

pub fn replace_mail_cache(
    conn: &mut Connection,
    provider: &str,
    items: &[MailPreview],
) -> Result<usize, String> {
    let clean_provider = validate_external_provider(provider)?;
    let now = now_iso8601();

    let tx = conn
        .transaction()
        .map_err(|e| format!("Failed to begin mail cache transaction: {e}"))?;

    tx.execute(
        "DELETE FROM gmail_cache WHERE provider = ?1",
        params![clean_provider],
    )
    .map_err(|e| format!("Failed to clear mail cache for '{clean_provider}': {e}"))?;

    let mut inserted: usize = 0;
    for (idx, item) in items.iter().take(MAX_MAIL_CACHE_PER_PROVIDER).enumerate() {
        let raw_id = sanitize_single_line_text(&item.id, 128);
        let id = if raw_id.is_empty() {
            format!("{clean_provider}-mail-{idx}-{}", Uuid::new_v4())
        } else if raw_id.starts_with(&format!("{clean_provider}:")) {
            raw_id
        } else {
            format!("{clean_provider}:{raw_id}")
        };

        let sender = {
            let s = sanitize_single_line_text(&item.sender, 120);
            if s.is_empty() {
                "Unknown Sender".to_string()
            } else {
                s
            }
        };
        let subject = {
            let s = sanitize_single_line_text(&item.subject, 200);
            if s.is_empty() {
                "(No subject)".to_string()
            } else {
                s
            }
        };
        let snippet = sanitize_single_line_text(&item.snippet, 280);
        let received_at = sanitize_single_line_text(&item.received_at, 64);
        let is_unread_int: i64 = if item.is_unread { 1 } else { 0 };
        let web_link = sanitize_https_web_link(item.web_link.as_deref());

        tx.execute(
            "INSERT OR REPLACE INTO gmail_cache (id, provider, sender, subject, snippet, received_at, is_unread, web_link, cached_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                id,
                clean_provider,
                sender,
                subject,
                snippet,
                received_at,
                is_unread_int,
                web_link,
                now
            ],
        )
        .map_err(|e| format!("Failed to store mail preview for '{clean_provider}': {e}"))?;
        inserted += 1;
    }

    tx.commit()
        .map_err(|e| format!("Failed to commit mail cache transaction: {e}"))?;

    Ok(inserted)
}

pub fn replace_external_schedules(
    conn: &mut Connection,
    source: &str,
    items: &[ExternalScheduleInput],
) -> Result<usize, String> {
    let clean_source = validate_external_provider(source)?;
    let now = now_iso8601();

    let tx = conn
        .transaction()
        .map_err(|e| format!("Failed to begin external schedule transaction: {e}"))?;

    tx.execute(
        "DELETE FROM schedules WHERE source = ?1",
        params![clean_source],
    )
    .map_err(|e| format!("Failed to clear schedules for '{clean_source}': {e}"))?;

    let mut inserted: usize = 0;
    for item in items.iter().take(MAX_EXTERNAL_SCHEDULES_PER_PROVIDER) {
        let title = sanitize_single_line_text(&item.title, MAX_TITLE_CHARS);
        let start_time = sanitize_single_line_text(&item.start_time, 32);
        if title.is_empty() || start_time.is_empty() {
            continue;
        }
        let end_time = item
            .end_time
            .as_deref()
            .map(|raw| sanitize_single_line_text(raw, 32))
            .filter(|s| !s.is_empty());

        let clean_ext = sanitize_single_line_text(&item.external_id, 160);
        let external_id = if clean_ext.is_empty() {
            format!("{clean_source}:{}", Uuid::new_v4())
        } else if clean_ext.starts_with(&format!("{clean_source}:")) {
            clean_ext
        } else {
            format!("{clean_source}:{clean_ext}")
        };
        let event_date = normalize_event_date(&item.event_date);
        let row_id = format!("sched-{clean_source}-{}", Uuid::new_v4());

        tx.execute(
            "INSERT OR REPLACE INTO schedules (id, title, event_date, start_time, end_time, source, external_id, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                row_id,
                title,
                event_date,
                start_time,
                end_time,
                clean_source,
                external_id,
                now
            ],
        )
        .map_err(|e| format!("Failed to store synced schedule for '{clean_source}': {e}"))?;
        inserted += 1;
    }

    tx.commit()
        .map_err(|e| format!("Failed to commit external schedule transaction: {e}"))?;

    Ok(inserted)
}

pub fn clear_provider_cache(conn: &mut Connection, provider: &str) -> Result<(), String> {
    let clean_provider = validate_external_provider(provider)?;

    let tx = conn
        .transaction()
        .map_err(|e| format!("Failed to begin clear provider cache transaction: {e}"))?;

    tx.execute(
        "DELETE FROM gmail_cache WHERE provider = ?1",
        params![clean_provider],
    )
    .map_err(|e| format!("Failed to clear mail cache for '{clean_provider}': {e}"))?;

    tx.execute(
        "DELETE FROM schedules WHERE source = ?1",
        params![clean_provider],
    )
    .map_err(|e| format!("Failed to clear schedules for '{clean_provider}': {e}"))?;

    tx.commit()
        .map_err(|e| format!("Failed to commit clear provider cache transaction: {e}"))?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::init_connection;

    fn setup_in_memory_db() -> Result<Connection, String> {
        let conn = Connection::open_in_memory()
            .map_err(|e| format!("Failed to open in-memory DB: {e}"))?;
        init_connection(conn)
    }

    #[test]
    fn migration_seeds_once_and_preserves_deletions_on_reinit() -> Result<(), String> {
        let conn = setup_in_memory_db()?;

        let user_version: i64 = conn
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .map_err(|e| e.to_string())?;
        assert_eq!(user_version, 4);

        let seeded_mail = list_mail_cache(&conn)?;
        assert!(seeded_mail.is_empty());

        let today = crate::db::today_local_ymd();
        let seeded_schedules = list_schedules(&conn)?;
        assert_eq!(seeded_schedules.len(), 2);
        assert!(seeded_schedules
            .iter()
            .all(|s| s.source == "local" && s.event_date == today));

        let seeded = list_todos(&conn)?;
        assert_eq!(seeded.len(), 5);
        assert_eq!(seeded[0].id, "todo-1");

        for todo in &seeded {
            assert!(delete_todo(&conn, &todo.id)?);
        }
        assert!(list_todos(&conn)?.is_empty());

        // Re-running init_connection must NOT re-seed because user_version is already 4
        let conn = init_connection(conn)?;
        assert!(list_todos(&conn)?.is_empty());
        assert!(list_mail_cache(&conn)?.is_empty());
        Ok(())
    }

    #[test]
    fn todo_crud_and_restore_roundtrip() -> Result<(), String> {
        let conn = setup_in_memory_db()?;

        // Rejects blank title
        let blank_err = create_todo(
            &conn,
            CreateTodoPayload {
                title: "   ".to_string(),
                category: "Work".to_string(),
                due_date: None,
            },
        );
        assert!(blank_err.is_err());

        // Unknown category defaults to Personal
        let created = create_todo(
            &conn,
            CreateTodoPayload {
                title: "  Write Rust backend tests  ".to_string(),
                category: "Unknown".to_string(),
                due_date: Some("  Today  ".to_string()),
            },
        )?;
        assert_eq!(created.title, "Write Rust backend tests");
        assert_eq!(created.category, "Personal");
        assert!(!created.is_done);
        assert_eq!(created.due_date.as_deref(), Some("Today"));

        // Toggle done
        let toggled = toggle_todo(&conn, &created.id)?;
        assert!(toggled.is_done);

        // Update title
        let renamed = update_todo_title(&conn, &created.id, "Verify SQLite queries")?;
        assert_eq!(renamed.title, "Verify SQLite queries");

        // Delete
        assert!(delete_todo(&conn, &created.id)?);
        assert!(!delete_todo(&conn, &created.id)?);

        // Restore preserves original id, status, and timestamps
        let restored = restore_todo(&conn, renamed.clone())?;
        assert_eq!(restored.id, renamed.id);
        assert_eq!(restored.created_at, renamed.created_at);
        assert_eq!(restored.updated_at, renamed.updated_at);
        assert!(restored.is_done);

        let all = list_todos(&conn)?;
        assert!(all.iter().any(|item| item.id == restored.id));
        Ok(())
    }

    #[test]
    fn note_get_and_upsert_work_including_missing_row_recovery() -> Result<(), String> {
        let conn = setup_in_memory_db()?;

        let initial = get_daily_note(&conn)?;
        assert_eq!(initial.id, DAILY_NOTE_ID);
        assert!(initial.content.contains("# Morning Focus"));

        let saved = upsert_note(
            &conn,
            SaveNotePayload {
                id: DAILY_NOTE_ID.to_string(),
                title: "Studio Notes".to_string(),
                content: "Line 1\nLine 2\n".to_string(),
            },
        )?;
        assert_eq!(saved.title, "Studio Notes");
        assert_eq!(saved.content, "Line 1\nLine 2\n");

        // Deleting the row causes get_daily_note to recreate an empty daily note
        conn.execute("DELETE FROM notes WHERE id = ?1", params![DAILY_NOTE_ID])
            .map_err(|e| e.to_string())?;
        let recreated = get_daily_note(&conn)?;
        assert_eq!(recreated.id, DAILY_NOTE_ID);
        assert_eq!(recreated.title, "Daily Note");
        assert_eq!(recreated.content, "");
        Ok(())
    }

    #[test]
    fn schedule_crud_orders_by_start_time_asc() -> Result<(), String> {
        let conn = setup_in_memory_db()?;

        let invalid = create_schedule(
            &conn,
            CreateSchedulePayload {
                title: "Standup".to_string(),
                event_date: String::new(),
                start_time: "   ".to_string(),
                end_time: None,
            },
        );
        assert!(invalid.is_err());

        let early = create_schedule(
            &conn,
            CreateSchedulePayload {
                title: "Morning Coffee & Triage".to_string(),
                event_date: String::new(),
                start_time: "07:30".to_string(),
                end_time: Some("08:00".to_string()),
            },
        )?;
        assert_eq!(early.source, "local");
        assert_eq!(early.event_date, crate::db::today_local_ymd());

        let schedules = list_schedules(&conn)?;
        assert_eq!(schedules.len(), 3);
        assert_eq!(schedules[0].id, early.id);
        assert_eq!(schedules[0].start_time, "07:30");

        assert!(delete_schedule(&conn, &early.id)?);
        assert!(!delete_schedule(&conn, &early.id)?);
        assert_eq!(list_schedules(&conn)?.len(), 2);
        Ok(())
    }

    #[test]
    fn update_todo_updates_fields_and_validates_inputs() -> Result<(), String> {
        let conn = setup_in_memory_db()?;
        let created = create_todo(
            &conn,
            CreateTodoPayload {
                title: "Initial draft".to_string(),
                category: "Personal".to_string(),
                due_date: Some("Tomorrow".to_string()),
            },
        )?;

        let updated = update_todo(
            &conn,
            UpdateTodoPayload {
                id: created.id.clone(),
                title: "  Finalize release checklist  ".to_string(),
                category: "Work".to_string(),
                due_date: Some("  Today 18:00  ".to_string()),
            },
        )?;
        assert_eq!(updated.id, created.id);
        assert_eq!(updated.title, "Finalize release checklist");
        assert_eq!(updated.category, "Work");
        assert_eq!(updated.due_date.as_deref(), Some("Today 18:00"));
        assert_eq!(updated.is_done, created.is_done);

        // Unknown category normalizes to Personal and blank due_date clears to None
        let cleared = update_todo(
            &conn,
            UpdateTodoPayload {
                id: created.id.clone(),
                title: "Quick errand".to_string(),
                category: "Other".to_string(),
                due_date: Some("   ".to_string()),
            },
        )?;
        assert_eq!(cleared.category, "Personal");
        assert_eq!(cleared.due_date, None);

        // Rejects empty id, blank title, and missing id
        assert!(update_todo(
            &conn,
            UpdateTodoPayload {
                id: "   ".to_string(),
                title: "Valid".to_string(),
                category: "Work".to_string(),
                due_date: None,
            }
        )
        .is_err());
        assert!(update_todo(
            &conn,
            UpdateTodoPayload {
                id: created.id,
                title: "   ".to_string(),
                category: "Work".to_string(),
                due_date: None,
            }
        )
        .is_err());
        assert!(update_todo(
            &conn,
            UpdateTodoPayload {
                id: "todo-nonexistent".to_string(),
                title: "Valid".to_string(),
                category: "Work".to_string(),
                due_date: None,
            }
        )
        .is_err());
        Ok(())
    }

    #[test]
    fn update_schedule_updates_fields_and_validates_inputs() -> Result<(), String> {
        let conn = setup_in_memory_db()?;
        let created = create_schedule(
            &conn,
            CreateSchedulePayload {
                title: "Design sync".to_string(),
                event_date: "2026-12-22".to_string(),
                start_time: "10:00".to_string(),
                end_time: Some("10:30".to_string()),
            },
        )?;
        assert_eq!(created.event_date, "2026-12-22");

        let updated = update_schedule(
            &conn,
            UpdateSchedulePayload {
                id: created.id.clone(),
                title: "  Architecture review  ".to_string(),
                event_date: "2026-12-25".to_string(),
                start_time: "  13:00  ".to_string(),
                end_time: Some("  14:15  ".to_string()),
            },
        )?;
        assert_eq!(updated.id, created.id);
        assert_eq!(updated.title, "Architecture review");
        assert_eq!(updated.event_date, "2026-12-25");
        assert_eq!(updated.start_time, "13:00");
        assert_eq!(updated.end_time.as_deref(), Some("14:15"));
        assert_eq!(updated.source, "local");

        // Blank end_time clears to None and invalid event_date falls back to today
        let cleared = update_schedule(
            &conn,
            UpdateSchedulePayload {
                id: created.id.clone(),
                title: "Quick check-in".to_string(),
                event_date: "invalid-date".to_string(),
                start_time: "16:00".to_string(),
                end_time: Some("   ".to_string()),
            },
        )?;
        assert_eq!(cleared.end_time, None);
        assert_eq!(cleared.event_date, crate::db::today_local_ymd());

        // Rejects empty id, blank title, blank start_time, and missing id
        assert!(update_schedule(
            &conn,
            UpdateSchedulePayload {
                id: "".to_string(),
                title: "Valid".to_string(),
                event_date: String::new(),
                start_time: "09:00".to_string(),
                end_time: None,
            }
        )
        .is_err());
        assert!(update_schedule(
            &conn,
            UpdateSchedulePayload {
                id: created.id.clone(),
                title: "   ".to_string(),
                event_date: String::new(),
                start_time: "09:00".to_string(),
                end_time: None,
            }
        )
        .is_err());
        assert!(update_schedule(
            &conn,
            UpdateSchedulePayload {
                id: created.id,
                title: "Valid".to_string(),
                event_date: String::new(),
                start_time: "   ".to_string(),
                end_time: None,
            }
        )
        .is_err());
        assert!(update_schedule(
            &conn,
            UpdateSchedulePayload {
                id: "sched-nonexistent".to_string(),
                title: "Valid".to_string(),
                event_date: String::new(),
                start_time: "09:00".to_string(),
                end_time: None,
            }
        )
        .is_err());
        Ok(())
    }

    #[test]
    fn pomodoro_session_logging_validates_and_counts_today_only() -> Result<(), String> {
        let conn = setup_in_memory_db()?;

        assert_eq!(count_today_pomodoros(&conn)?, 0);
        assert!(log_pomodoro_session(&conn, 0).is_err());
        assert!(log_pomodoro_session(&conn, -10).is_err());
        assert!(log_pomodoro_session(&conn, 181).is_err());

        assert_eq!(log_pomodoro_session(&conn, 25)?, 1);
        assert_eq!(log_pomodoro_session(&conn, 50)?, 2);
        assert_eq!(count_today_pomodoros(&conn)?, 2);

        // Insert a historical record from a prior day and verify it is excluded from today's count
        conn.execute(
            "INSERT INTO pomodoro_logs (duration_minutes, completed_at) VALUES (?1, ?2)",
            params![25_i64, "2020-01-01T12:00:00.000+00:00"],
        )
        .map_err(|e| e.to_string())?;
        assert_eq!(count_today_pomodoros(&conn)?, 2);

        Ok(())
    }

    #[test]
    fn migration_v1_to_v2_adds_gmail_cache_columns_idempotently() -> Result<(), String> {
        let conn = Connection::open_in_memory().map_err(|e| e.to_string())?;
        conn.execute_batch(
            "CREATE TABLE gmail_cache (
                id TEXT PRIMARY KEY,
                sender TEXT NOT NULL,
                subject TEXT NOT NULL,
                snippet TEXT NOT NULL,
                received_at TEXT NOT NULL,
                is_unread INTEGER NOT NULL DEFAULT 1,
                cached_at TEXT NOT NULL
            );
            INSERT INTO gmail_cache (id, sender, subject, snippet, received_at, is_unread, cached_at)
            VALUES ('legacy-1', 'Alice', 'Hello', 'Old row', '10:00', 1, '2026-01-01T10:00:00Z');
            PRAGMA user_version = 1;",
        )
        .map_err(|e| e.to_string())?;

        let conn = init_connection(conn)?;
        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .map_err(|e| e.to_string())?;
        assert_eq!(version, 4);

        // Must NOT re-seed todos on v1 upgrade
        assert!(list_todos(&conn)?.is_empty());

        // Existing mail row gets default provider = 'google' and web_link = None
        let mails = list_mail_cache(&conn)?;
        assert_eq!(mails.len(), 1);
        assert_eq!(mails[0].id, "legacy-1");
        assert_eq!(mails[0].provider, "google");
        assert_eq!(mails[0].web_link, None);

        // Re-running init_connection stays idempotent
        let conn = init_connection(conn)?;
        assert_eq!(list_mail_cache(&conn)?.len(), 1);
        Ok(())
    }

    #[test]
    fn migration_v2_to_v3_removes_legacy_mock_cloud_rows_only() -> Result<(), String> {
        let conn = Connection::open_in_memory().map_err(|e| e.to_string())?;
        conn.execute_batch(
            "CREATE TABLE todos (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                category TEXT NOT NULL DEFAULT 'Personal',
                is_done INTEGER NOT NULL DEFAULT 0,
                due_date TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE notes (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL DEFAULT 'Daily Note',
                content TEXT NOT NULL DEFAULT '',
                updated_at TEXT NOT NULL
            );
            CREATE TABLE schedules (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                start_time TEXT NOT NULL,
                end_time TEXT,
                source TEXT NOT NULL DEFAULT 'local',
                external_id TEXT UNIQUE,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE gmail_cache (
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
            CREATE TABLE pomodoro_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                duration_minutes INTEGER NOT NULL,
                completed_at TEXT NOT NULL
            );
            INSERT INTO todos (id, title, category, is_done, due_date, created_at, updated_at)
            VALUES ('todo-user', 'Keep my task', 'Work', 0, NULL, '2026-01-01T09:00:00Z', '2026-01-01T09:00:00Z');
            INSERT INTO notes (id, title, content, updated_at)
            VALUES ('daily-note', 'Daily Note', 'Keep my note', '2026-01-01T09:00:00Z');
            INSERT INTO gmail_cache (id, provider, sender, subject, snippet, received_at, is_unread, web_link, cached_at) VALUES
                ('mail-1', 'google', 'Mock 1', 'Mock Subject 1', 'Snippet 1', '09:42', 1, NULL, '2026-01-01T09:00:00Z'),
                ('mail-2', 'google', 'Mock 2', 'Mock Subject 2', 'Snippet 2', '08:15', 1, NULL, '2026-01-01T09:00:00Z'),
                ('mail-3', 'outlook', 'Mock 3', 'Mock Subject 3', 'Snippet 3', 'Yesterday', 0, NULL, '2026-01-01T09:00:00Z'),
                ('google:real-1', 'google', 'Real Sender', 'Real Subject', 'Real Snippet', '10:00', 1, 'https://mail.google.com/mail/u/0/#inbox/real-1', '2026-01-01T10:00:00Z');
            INSERT INTO schedules (id, title, start_time, end_time, source, external_id, updated_at) VALUES
                ('sched-1', 'Local Deep Work', '09:00', '10:30', 'local', NULL, '2026-01-01T09:00:00Z'),
                ('sched-2', 'Mock Google 1', '11:00', '11:45', 'google', NULL, '2026-01-01T09:00:00Z'),
                ('sched-3', 'Mock Google 2', '14:00', '15:00', 'google', NULL, '2026-01-01T09:00:00Z'),
                ('sched-google-real', 'Real Google Meeting', '15:30', '16:00', 'google', 'google:evt-99', '2026-01-01T10:00:00Z');
            PRAGMA user_version = 2;",
        )
        .map_err(|e| e.to_string())?;

        let conn = init_connection(conn)?;
        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .map_err(|e| e.to_string())?;
        assert_eq!(version, 4);

        let mails = list_mail_cache(&conn)?;
        assert_eq!(mails.len(), 1);
        assert_eq!(mails[0].id, "google:real-1");

        let schedules = list_schedules(&conn)?;
        assert_eq!(schedules.len(), 2);
        assert!(schedules
            .iter()
            .any(|s| s.id == "sched-1" && s.source == "local"));
        assert!(schedules
            .iter()
            .any(|s| s.id == "sched-google-real" && s.source == "google"));
        assert!(!schedules
            .iter()
            .any(|s| s.id == "sched-2" || s.id == "sched-3"));

        let todos = list_todos(&conn)?;
        assert_eq!(todos.len(), 1);
        assert_eq!(todos[0].id, "todo-user");

        let note = get_daily_note(&conn)?;
        assert_eq!(note.content, "Keep my note");

        // Re-running init_connection stays idempotent
        let conn = init_connection(conn)?;
        assert_eq!(list_mail_cache(&conn)?.len(), 1);
        assert_eq!(list_schedules(&conn)?.len(), 2);
        Ok(())
    }

    #[test]
    fn replace_external_schedules_preserves_local_and_other_provider() -> Result<(), String> {
        let mut conn = setup_in_memory_db()?;

        // Rejects attempts to wipe local schedules
        assert!(replace_external_schedules(&mut conn, "local", &[]).is_err());

        let local_before: Vec<ScheduleEvent> = list_schedules(&conn)?
            .into_iter()
            .filter(|s| s.source == "local")
            .collect();
        assert_eq!(local_before.len(), 2);

        let inserted_google = replace_external_schedules(
            &mut conn,
            "google",
            &[ExternalScheduleInput {
                external_id: "evt-1".to_string(),
                title: "Google Sync Meeting\r\nExtra".to_string(),
                event_date: "2026-12-23".to_string(),
                start_time: "10:15".to_string(),
                end_time: Some("11:00".to_string()),
            }],
        )?;
        assert_eq!(inserted_google, 1);

        let inserted_outlook = replace_external_schedules(
            &mut conn,
            "outlook",
            &[ExternalScheduleInput {
                external_id: "evt-1".to_string(),
                title: "Outlook Standup".to_string(),
                event_date: "2026-12-24".to_string(),
                start_time: "08:30".to_string(),
                end_time: None,
            }],
        )?;
        assert_eq!(inserted_outlook, 1);

        let all = list_schedules(&conn)?;
        assert_eq!(all.iter().filter(|s| s.source == "local").count(), 2);
        assert_eq!(all.iter().filter(|s| s.source == "google").count(), 1);
        assert_eq!(all.iter().filter(|s| s.source == "outlook").count(), 1);
        let google_evt = all
            .iter()
            .find(|s| s.source == "google")
            .ok_or_else(|| "missing google event".to_string())?;
        assert_eq!(google_evt.title, "Google Sync Meeting Extra");
        assert_eq!(google_evt.event_date, "2026-12-23");

        Ok(())
    }

    #[test]
    fn replace_mail_cache_and_clear_provider_cache_are_isolated() -> Result<(), String> {
        let mut conn = setup_in_memory_db()?;

        let outlook_count = replace_mail_cache(
            &mut conn,
            "outlook",
            &[MailPreview {
                id: "outlook-msg-1".to_string(),
                provider: "outlook".to_string(),
                sender: "Academic Office".to_string(),
                subject: "Seminar room confirmed".to_string(),
                snippet: "Room 304 reserved.".to_string(),
                received_at: "Yesterday".to_string(),
                is_unread: false,
                web_link: Some("https://outlook.live.com/mail/0/inbox/id/1".to_string()),
            }],
        )?;
        assert_eq!(outlook_count, 1);

        replace_external_schedules(
            &mut conn,
            "google",
            &[ExternalScheduleInput {
                external_id: "evt-google-1".to_string(),
                title: "Google Sync".to_string(),
                event_date: "2026-12-22".to_string(),
                start_time: "11:00".to_string(),
                end_time: Some("11:45".to_string()),
            }],
        )?;

        let count = replace_mail_cache(
            &mut conn,
            "google",
            &[
                MailPreview {
                    id: "msg-1".to_string(),
                    provider: "google".to_string(),
                    sender: "Alice\x00 Smith".to_string(),
                    subject: "Quarterly\nReview".to_string(),
                    snippet: "Line1\tLine2".to_string(),
                    received_at: "10:30".to_string(),
                    is_unread: true,
                    web_link: Some("https://mail.google.com/mail/u/0/#inbox/msg-1".to_string()),
                },
                MailPreview {
                    id: "msg-2".to_string(),
                    provider: "google".to_string(),
                    sender: "Bob".to_string(),
                    subject: "Unsafe link".to_string(),
                    snippet: "Should strip non-https link".to_string(),
                    received_at: "09:10".to_string(),
                    is_unread: false,
                    web_link: Some("javascript:alert(1)".to_string()),
                },
            ],
        )?;
        assert_eq!(count, 2);

        let all_mail = list_mail_cache(&conn)?;
        let google_mails: Vec<&MailPreview> =
            all_mail.iter().filter(|m| m.provider == "google").collect();
        let outlook_mails: Vec<&MailPreview> = all_mail
            .iter()
            .filter(|m| m.provider == "outlook")
            .collect();
        assert_eq!(google_mails.len(), 2);
        assert_eq!(outlook_mails.len(), 1);
        assert_eq!(google_mails[0].sender, "Alice Smith");
        assert_eq!(google_mails[0].subject, "Quarterly Review");
        assert_eq!(
            google_mails[0].web_link.as_deref(),
            Some("https://mail.google.com/mail/u/0/#inbox/msg-1")
        );
        assert_eq!(google_mails[1].web_link, None);

        // Clearing google removes google mail + google schedules while preserving local schedules and outlook mail
        clear_provider_cache(&mut conn, "google")?;
        let remaining_mail = list_mail_cache(&conn)?;
        assert_eq!(
            remaining_mail
                .iter()
                .filter(|m| m.provider == "google")
                .count(),
            0
        );
        assert_eq!(
            remaining_mail
                .iter()
                .filter(|m| m.provider == "outlook")
                .count(),
            1
        );

        let remaining_schedules = list_schedules(&conn)?;
        assert_eq!(
            remaining_schedules
                .iter()
                .filter(|s| s.source == "google")
                .count(),
            0
        );
        assert_eq!(
            remaining_schedules
                .iter()
                .filter(|s| s.source == "local")
                .count(),
            2
        );

        Ok(())
    }

    #[test]
    fn migration_v3_to_v4_adds_and_backfills_event_date() -> Result<(), String> {
        let conn = Connection::open_in_memory().map_err(|e| e.to_string())?;
        conn.execute_batch(
            "CREATE TABLE todos (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                category TEXT NOT NULL DEFAULT 'Personal',
                is_done INTEGER NOT NULL DEFAULT 0,
                due_date TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE notes (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL DEFAULT 'Daily Note',
                content TEXT NOT NULL DEFAULT '',
                updated_at TEXT NOT NULL
            );
            CREATE TABLE schedules (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                start_time TEXT NOT NULL,
                end_time TEXT,
                source TEXT NOT NULL DEFAULT 'local',
                external_id TEXT UNIQUE,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE gmail_cache (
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
            CREATE TABLE pomodoro_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                duration_minutes INTEGER NOT NULL,
                completed_at TEXT NOT NULL
            );
            INSERT INTO schedules (id, title, start_time, end_time, source, external_id, updated_at)
            VALUES ('sched-legacy', 'Legacy Local Block', '09:30', '10:30', 'local', NULL, '2026-01-01T09:00:00Z');
            PRAGMA user_version = 3;",
        )
        .map_err(|e| e.to_string())?;

        let conn = init_connection(conn)?;
        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .map_err(|e| e.to_string())?;
        assert_eq!(version, 4);

        let schedules = list_schedules(&conn)?;
        assert_eq!(schedules.len(), 1);
        assert_eq!(schedules[0].id, "sched-legacy");
        assert_eq!(schedules[0].event_date, crate::db::today_local_ymd());

        // Re-running init_connection stays idempotent
        let conn = init_connection(conn)?;
        let schedules_after = list_schedules(&conn)?;
        assert_eq!(schedules_after.len(), 1);
        assert_eq!(schedules_after[0].event_date, crate::db::today_local_ymd());
        Ok(())
    }

    #[test]
    fn list_pomodoro_dates_in_month_filters_and_dedupes() -> Result<(), String> {
        let conn = setup_in_memory_db()?;

        conn.execute(
            "INSERT INTO pomodoro_logs (duration_minutes, completed_at) VALUES (?1, ?2)",
            params![25_i64, "2026-04-05T09:00:00.000+07:00"],
        )
        .map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO pomodoro_logs (duration_minutes, completed_at) VALUES (?1, ?2)",
            params![25_i64, "2026-04-05T14:30:00.000+07:00"],
        )
        .map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO pomodoro_logs (duration_minutes, completed_at) VALUES (?1, ?2)",
            params![50_i64, "2026-04-18T11:15:00.000+07:00"],
        )
        .map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO pomodoro_logs (duration_minutes, completed_at) VALUES (?1, ?2)",
            params![25_i64, "2026-05-01T08:00:00.000+07:00"],
        )
        .map_err(|e| e.to_string())?;

        let april = list_pomodoro_dates_in_month(&conn, "2026-04")?;
        assert_eq!(april, vec!["2026-04-05", "2026-04-18"]);

        let may = list_pomodoro_dates_in_month(&conn, " 2026-05 ")?;
        assert_eq!(may, vec!["2026-05-01"]);

        let empty = list_pomodoro_dates_in_month(&conn, "2026-06")?;
        assert!(empty.is_empty());

        // Reject invalid year_month inputs
        assert!(list_pomodoro_dates_in_month(&conn, "2026-00").is_err());
        assert!(list_pomodoro_dates_in_month(&conn, "2026-13").is_err());
        assert!(list_pomodoro_dates_in_month(&conn, "2026-4").is_err());
        assert!(list_pomodoro_dates_in_month(&conn, "2026/04").is_err());
        assert!(list_pomodoro_dates_in_month(&conn, "not-a-month").is_err());
        Ok(())
    }
}
