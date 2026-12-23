use crate::db::queries;
use crate::db::DbState;
use tauri::State;

#[tauri::command]
pub fn log_pomodoro_session(
    state: State<'_, DbState>,
    duration_minutes: i64,
) -> Result<i64, String> {
    let conn = state.lock()?;
    queries::log_pomodoro_session(&conn, duration_minutes)
}

#[tauri::command]
pub fn get_today_pomodoro_count(state: State<'_, DbState>) -> Result<i64, String> {
    let conn = state.lock()?;
    queries::count_today_pomodoros(&conn)
}

#[tauri::command]
pub fn get_pomodoro_dates_in_month(
    state: State<'_, DbState>,
    year_month: String,
) -> Result<Vec<String>, String> {
    let conn = state.lock()?;
    queries::list_pomodoro_dates_in_month(&conn, &year_month)
}
