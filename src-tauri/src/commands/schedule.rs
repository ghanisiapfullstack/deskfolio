use crate::db::queries::{self, CreateSchedulePayload, ScheduleEvent, UpdateSchedulePayload};
use crate::db::DbState;
use tauri::State;

#[tauri::command]
pub fn get_schedules(state: State<'_, DbState>) -> Result<Vec<ScheduleEvent>, String> {
    let conn = state.lock()?;
    queries::list_schedules(&conn)
}

#[tauri::command]
pub fn create_schedule(
    state: State<'_, DbState>,
    payload: CreateSchedulePayload,
) -> Result<ScheduleEvent, String> {
    let conn = state.lock()?;
    queries::create_schedule(&conn, payload)
}

#[tauri::command]
pub fn update_schedule(
    state: State<'_, DbState>,
    payload: UpdateSchedulePayload,
) -> Result<ScheduleEvent, String> {
    let conn = state.lock()?;
    queries::update_schedule(&conn, payload)
}

#[tauri::command]
pub fn delete_schedule(state: State<'_, DbState>, id: String) -> Result<bool, String> {
    let conn = state.lock()?;
    queries::delete_schedule(&conn, &id)
}
