use crate::media::{
    current_timestamp_ms, normalize_source_app, publish_state, save_temp_artwork,
    MediaControlAction, MediaStateDto, MAX_ARTWORK_BYTES,
};
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use std::time::Duration;
use tauri::AppHandle;
use windows::Foundation::TypedEventHandler;
use windows::Media::Control::{
    CurrentSessionChangedEventArgs, GlobalSystemMediaTransportControlsSession,
    GlobalSystemMediaTransportControlsSessionManager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus, MediaPropertiesChangedEventArgs,
    PlaybackInfoChangedEventArgs, SessionsChangedEventArgs, TimelinePropertiesChangedEventArgs,
};
use windows::Storage::Streams::{DataReader, IRandomAccessStreamReference};
use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};

const TICKS_PER_SECOND: f64 = 10_000_000.0;
const FILETIME_UNIX_EPOCH_TICKS: i64 = 116_444_736_000_000_000;
const RESYNC_INTERVAL: Duration = Duration::from_secs(5);

struct ComGuard {
    should_uninit: bool,
}

impl ComGuard {
    fn init_mta() -> Self {
        // SAFETY: Initializes COM in multithreaded apartment mode once on this dedicated worker thread.
        let hr = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
        Self {
            should_uninit: hr.is_ok(),
        }
    }
}

impl Drop for ComGuard {
    fn drop(&mut self) {
        if self.should_uninit {
            // SAFETY: Matches a successful CoInitializeEx call on this same thread.
            unsafe { CoUninitialize() };
        }
    }
}

enum WorkerSignal {
    RefreshSessions,
    RefreshCurrent,
    Control(MediaControlAction),
    Shutdown,
}

struct BoundSession {
    session: GlobalSystemMediaTransportControlsSession,
    playback_token: Option<i64>,
    media_token: Option<i64>,
    timeline_token: Option<i64>,
}

impl BoundSession {
    fn bind(
        session: GlobalSystemMediaTransportControlsSession,
        signal_tx: &mpsc::Sender<WorkerSignal>,
    ) -> Self {
        let tx_playback = signal_tx.clone();
        let playback_token = session
            .PlaybackInfoChanged(&TypedEventHandler::<
                GlobalSystemMediaTransportControlsSession,
                PlaybackInfoChangedEventArgs,
            >::new(move |_, _| {
                let _ = tx_playback.send(WorkerSignal::RefreshCurrent);
                Ok(())
            }))
            .ok();

        let tx_media = signal_tx.clone();
        let media_token = session
            .MediaPropertiesChanged(&TypedEventHandler::<
                GlobalSystemMediaTransportControlsSession,
                MediaPropertiesChangedEventArgs,
            >::new(move |_, _| {
                let _ = tx_media.send(WorkerSignal::RefreshCurrent);
                Ok(())
            }))
            .ok();

        let tx_timeline = signal_tx.clone();
        let timeline_token = session
            .TimelinePropertiesChanged(&TypedEventHandler::<
                GlobalSystemMediaTransportControlsSession,
                TimelinePropertiesChangedEventArgs,
            >::new(move |_, _| {
                let _ = tx_timeline.send(WorkerSignal::RefreshCurrent);
                Ok(())
            }))
            .ok();

        Self {
            session,
            playback_token,
            media_token,
            timeline_token,
        }
    }

    fn unbind(self) {
        if let Some(token) = self.playback_token {
            let _ = self.session.RemovePlaybackInfoChanged(token);
        }
        if let Some(token) = self.media_token {
            let _ = self.session.RemoveMediaPropertiesChanged(token);
        }
        if let Some(token) = self.timeline_token {
            let _ = self.session.RemoveTimelinePropertiesChanged(token);
        }
    }
}

fn select_active_session(
    manager: &GlobalSystemMediaTransportControlsSessionManager,
) -> Option<GlobalSystemMediaTransportControlsSession> {
    if let Ok(current) = manager.GetCurrentSession() {
        return Some(current);
    }

    let sessions = manager.GetSessions().ok()?;
    let count = sessions.Size().ok()?;
    let mut fallback = None;

    for idx in 0..count {
        let Ok(candidate) = sessions.GetAt(idx) else {
            continue;
        };
        let is_playing = candidate
            .GetPlaybackInfo()
            .ok()
            .and_then(|info| info.PlaybackStatus().ok())
            .map(|status| {
                status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing
            })
            .unwrap_or(false);
        if is_playing {
            return Some(candidate);
        }
        if fallback.is_none() {
            fallback = Some(candidate);
        }
    }

    fallback
}

fn read_thumbnail_bytes(thumb_ref: &IRandomAccessStreamReference) -> Option<Vec<u8>> {
    let stream = thumb_ref.OpenReadAsync().ok()?.join().ok()?;
    let size = stream.Size().ok()?;
    if size == 0 || size > MAX_ARTWORK_BYTES as u64 {
        let _ = stream.Close();
        return None;
    }

    let size_u32 = u32::try_from(size).ok()?;
    let input_stream = stream.GetInputStreamAt(0).ok()?;
    let reader = DataReader::CreateDataReader(&input_stream).ok()?;
    let loaded = reader.LoadAsync(size_u32).ok()?.join().ok()?;
    let loaded_usize = usize::try_from(loaded).ok()?;
    if loaded_usize == 0 || loaded_usize > MAX_ARTWORK_BYTES {
        let _ = reader.Close();
        let _ = stream.Close();
        return None;
    }

    let mut buffer = vec![0_u8; loaded_usize];
    if reader.ReadBytes(&mut buffer).is_err() {
        let _ = reader.Close();
        let _ = stream.Close();
        return None;
    }

    let _ = reader.Close();
    let _ = stream.Close();
    Some(buffer)
}

fn read_session_state(
    app: &AppHandle,
    session: &GlobalSystemMediaTransportControlsSession,
) -> MediaStateDto {
    let now_ms = current_timestamp_ms();
    let source_app = session
        .SourceAppUserModelId()
        .ok()
        .map(|raw| normalize_source_app(&raw.to_string_lossy()))
        .unwrap_or_else(|| "Media".to_string());

    let is_playing = session
        .GetPlaybackInfo()
        .ok()
        .and_then(|info| info.PlaybackStatus().ok())
        .map(|status| status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
        .unwrap_or(false);

    let (title, artist, artwork_path) = match session
        .TryGetMediaPropertiesAsync()
        .ok()
        .and_then(|op| op.join().ok())
    {
        Some(props) => {
            let title = props
                .Title()
                .ok()
                .map(|value| value.to_string_lossy().trim().to_string())
                .unwrap_or_default();
            let artist = props
                .Artist()
                .ok()
                .map(|value| value.to_string_lossy().trim().to_string())
                .unwrap_or_default();
            let artwork = props
                .Thumbnail()
                .ok()
                .and_then(|thumb| read_thumbnail_bytes(&thumb))
                .and_then(|bytes| save_temp_artwork(app, &bytes));
            (title, artist, artwork)
        }
        None => (String::new(), String::new(), None),
    };

    let (position_sec, duration_sec) = match session.GetTimelineProperties() {
        Ok(timeline) => {
            let start_ticks = timeline.StartTime().ok().map(|t| t.Duration).unwrap_or(0);
            let end_ticks = timeline.EndTime().ok().map(|t| t.Duration).unwrap_or(0);
            let pos_ticks = timeline.Position().ok().map(|t| t.Duration).unwrap_or(0);

            let baseline = if start_ticks > 0 && end_ticks > start_ticks && pos_ticks >= start_ticks
            {
                start_ticks
            } else {
                0
            };

            let duration = ((end_ticks - baseline).max(0) as f64) / TICKS_PER_SECOND;
            let mut position = ((pos_ticks - baseline).max(0) as f64) / TICKS_PER_SECOND;

            if is_playing {
                if let Ok(last_updated) = timeline.LastUpdatedTime() {
                    if last_updated.UniversalTime > FILETIME_UNIX_EPOCH_TICKS {
                        let last_updated_ms =
                            (last_updated.UniversalTime - FILETIME_UNIX_EPOCH_TICKS) / 10_000;
                        let elapsed_sec = (now_ms - last_updated_ms).max(0) as f64 / 1000.0;
                        if elapsed_sec.is_finite() && elapsed_sec <= 86_400.0 {
                            position += elapsed_sec;
                        }
                    }
                }
            }

            if duration > 0.0 {
                position = position.clamp(0.0, duration);
            } else {
                position = position.max(0.0);
            }

            (position, duration)
        }
        Err(_) => (0.0, 0.0),
    };

    if title.is_empty() && artist.is_empty() && !is_playing && duration_sec <= 0.0 {
        return MediaStateDto::idle();
    }

    MediaStateDto {
        is_playing,
        has_active_session: true,
        title,
        artist,
        source_app,
        artwork_path,
        position_sec,
        duration_sec,
        updated_at_ms: now_ms,
    }
}

fn execute_control(
    session: &GlobalSystemMediaTransportControlsSession,
    action: MediaControlAction,
) {
    match action {
        MediaControlAction::PlayPause => {
            if let Ok(op) = session.TryTogglePlayPauseAsync() {
                let _ = op.join();
            }
        }
        MediaControlAction::Next => {
            if let Ok(op) = session.TrySkipNextAsync() {
                let _ = op.join();
            }
        }
        MediaControlAction::Prev => {
            if let Ok(op) = session.TrySkipPreviousAsync() {
                let _ = op.join();
            }
        }
        MediaControlAction::Seek(sec) => {
            if !sec.is_finite() || sec < 0.0 {
                return;
            }
            let start_ticks = session
                .GetTimelineProperties()
                .ok()
                .and_then(|timeline| {
                    let start = timeline.StartTime().ok()?.Duration;
                    let end = timeline.EndTime().ok()?.Duration;
                    if start > 0 && end > start {
                        Some(start)
                    } else {
                        None
                    }
                })
                .unwrap_or(0);
            let target_ticks = start_ticks.saturating_add((sec * TICKS_PER_SECOND).round() as i64);
            if let Ok(op) = session.TryChangePlaybackPositionAsync(target_ticks) {
                let _ = op.join();
            }
        }
    }
}

fn run_smtc_loop(
    app: AppHandle,
    shared: Arc<Mutex<MediaStateDto>>,
    signal_tx: mpsc::Sender<WorkerSignal>,
    signal_rx: mpsc::Receiver<WorkerSignal>,
) {
    let _com_guard = ComGuard::init_mta();

    let manager = match GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .ok()
        .and_then(|op| op.join().ok())
    {
        Some(manager) => manager,
        None => {
            publish_state(&app, &shared, MediaStateDto::idle());
            while let Ok(signal) = signal_rx.recv() {
                if matches!(signal, WorkerSignal::Shutdown) {
                    break;
                }
            }
            return;
        }
    };

    let tx_current = signal_tx.clone();
    let current_changed_token = manager
        .CurrentSessionChanged(&TypedEventHandler::<
            GlobalSystemMediaTransportControlsSessionManager,
            CurrentSessionChangedEventArgs,
        >::new(move |_, _| {
            let _ = tx_current.send(WorkerSignal::RefreshSessions);
            Ok(())
        }))
        .ok();

    let tx_sessions = signal_tx.clone();
    let sessions_changed_token = manager
        .SessionsChanged(&TypedEventHandler::<
            GlobalSystemMediaTransportControlsSessionManager,
            SessionsChangedEventArgs,
        >::new(move |_, _| {
            let _ = tx_sessions.send(WorkerSignal::RefreshSessions);
            Ok(())
        }))
        .ok();

    let mut bound_session: Option<BoundSession> =
        select_active_session(&manager).map(|session| BoundSession::bind(session, &signal_tx));

    let initial_state = match &bound_session {
        Some(active) => read_session_state(&app, &active.session),
        None => MediaStateDto::idle(),
    };
    publish_state(&app, &shared, initial_state);

    loop {
        let first_signal = match signal_rx.recv_timeout(RESYNC_INTERVAL) {
            Ok(signal) => Some(signal),
            Err(mpsc::RecvTimeoutError::Timeout) => Some(WorkerSignal::RefreshCurrent),
            Err(mpsc::RecvTimeoutError::Disconnected) => break,
        };

        let mut need_rebind = false;
        let mut need_refresh = false;
        let mut shutdown = false;
        let mut pending_controls = Vec::new();

        if let Some(sig) = first_signal {
            match sig {
                WorkerSignal::RefreshSessions => {
                    need_rebind = true;
                    need_refresh = true;
                }
                WorkerSignal::RefreshCurrent => {
                    need_refresh = true;
                }
                WorkerSignal::Control(action) => {
                    pending_controls.push(action);
                    need_refresh = true;
                }
                WorkerSignal::Shutdown => {
                    shutdown = true;
                }
            }
        }

        while let Ok(sig) = signal_rx.try_recv() {
            match sig {
                WorkerSignal::RefreshSessions => {
                    need_rebind = true;
                    need_refresh = true;
                }
                WorkerSignal::RefreshCurrent => {
                    need_refresh = true;
                }
                WorkerSignal::Control(action) => {
                    pending_controls.push(action);
                    need_refresh = true;
                }
                WorkerSignal::Shutdown => {
                    shutdown = true;
                }
            }
        }

        if shutdown {
            break;
        }

        if need_rebind || bound_session.is_none() {
            if let Some(old) = bound_session.take() {
                old.unbind();
            }
            bound_session = select_active_session(&manager)
                .map(|session| BoundSession::bind(session, &signal_tx));
        }

        if !pending_controls.is_empty() {
            if let Some(active) = &bound_session {
                for action in pending_controls {
                    execute_control(&active.session, action);
                }
            }
        }

        if need_refresh {
            let next_state = match &bound_session {
                Some(active) => read_session_state(&app, &active.session),
                None => MediaStateDto::idle(),
            };
            publish_state(&app, &shared, next_state);
        }
    }

    if let Some(active) = bound_session {
        active.unbind();
    }
    if let Some(token) = current_changed_token {
        let _ = manager.RemoveCurrentSessionChanged(token);
    }
    if let Some(token) = sessions_changed_token {
        let _ = manager.RemoveSessionsChanged(token);
    }
}

pub(super) fn start_platform_listener(
    app: AppHandle,
    state: Arc<Mutex<MediaStateDto>>,
    control_rx: mpsc::Receiver<MediaControlAction>,
) {
    let (signal_tx, signal_rx) = mpsc::channel();
    let forward_tx = signal_tx.clone();

    let _ = thread::Builder::new()
        .name("media-control-relay".to_string())
        .spawn(move || {
            while let Ok(action) = control_rx.recv() {
                if forward_tx.send(WorkerSignal::Control(action)).is_err() {
                    break;
                }
            }
            let _ = forward_tx.send(WorkerSignal::Shutdown);
        });

    let _ = thread::Builder::new()
        .name("media-session-smtc".to_string())
        .spawn(move || {
            run_smtc_loop(app, state, signal_tx, signal_rx);
        });
}
