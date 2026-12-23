use crate::db::queries::{self, CreateTodoPayload, TodoItem, UpdateTodoPayload};
use crate::db::DbState;
use tauri::State;

#[tauri::command]
pub fn get_todos(state: State<'_, DbState>) -> Result<Vec<TodoItem>, String> {
    let conn = state.lock()?;
    queries::list_todos(&conn)
}

#[tauri::command]
pub fn create_todo(
    state: State<'_, DbState>,
    payload: CreateTodoPayload,
) -> Result<TodoItem, String> {
    let conn = state.lock()?;
    queries::create_todo(&conn, payload)
}

#[tauri::command]
pub fn restore_todo(state: State<'_, DbState>, todo: TodoItem) -> Result<TodoItem, String> {
    let conn = state.lock()?;
    queries::restore_todo(&conn, todo)
}

#[tauri::command]
pub fn toggle_todo(state: State<'_, DbState>, id: String) -> Result<TodoItem, String> {
    let conn = state.lock()?;
    queries::toggle_todo(&conn, &id)
}

#[tauri::command]
pub fn update_todo_title(
    state: State<'_, DbState>,
    id: String,
    title: String,
) -> Result<TodoItem, String> {
    let conn = state.lock()?;
    queries::update_todo_title(&conn, &id, &title)
}

#[tauri::command]
pub fn update_todo(
    state: State<'_, DbState>,
    payload: UpdateTodoPayload,
) -> Result<TodoItem, String> {
    let conn = state.lock()?;
    queries::update_todo(&conn, payload)
}

#[tauri::command]
pub fn delete_todo(state: State<'_, DbState>, id: String) -> Result<bool, String> {
    let conn = state.lock()?;
    queries::delete_todo(&conn, &id)
}
