use crate::db::queries::{self, NoteDocument, SaveNotePayload};
use crate::db::DbState;
use tauri::State;

#[tauri::command]
pub fn get_note(state: State<'_, DbState>) -> Result<NoteDocument, String> {
    let conn = state.lock()?;
    queries::get_daily_note(&conn)
}

#[tauri::command]
pub fn save_note(state: State<'_, DbState>, note: SaveNotePayload) -> Result<NoteDocument, String> {
    let conn = state.lock()?;
    queries::upsert_note(&conn, note)
}
