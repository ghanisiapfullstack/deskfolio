use serde::Serialize;
use std::collections::HashSet;
use std::sync::Mutex;
use std::time::Instant;
use sysinfo::{CpuRefreshKind, Disks, MemoryRefreshKind, Networks, RefreshKind, System};
use tauri::State;

const BYTES_PER_GIB: f64 = 1_073_741_824.0;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemMetrics {
    pub cpu_percent: u32,
    pub ram_used_gb: f64,
    pub ram_total_gb: f64,
    pub storage_used_gb: u64,
    pub storage_total_gb: u64,
    pub net_down_mbps: f64,
    pub net_up_mbps: f64,
}

pub struct MonitorInner {
    system: System,
    disks: Disks,
    networks: Networks,
    last_net_sample: Instant,
}

pub struct SystemMonitorState(pub Mutex<MonitorInner>);

impl SystemMonitorState {
    pub fn new() -> Self {
        let mut system = System::new_with_specifics(
            RefreshKind::nothing()
                .with_cpu(CpuRefreshKind::everything())
                .with_memory(MemoryRefreshKind::everything()),
        );
        system.refresh_cpu_usage();
        system.refresh_memory();

        let disks = Disks::new_with_refreshed_list();
        let networks = Networks::new_with_refreshed_list();

        Self(Mutex::new(MonitorInner {
            system,
            disks,
            networks,
            last_net_sample: Instant::now(),
        }))
    }
}

impl Default for SystemMonitorState {
    fn default() -> Self {
        Self::new()
    }
}

fn round_one_decimal(value: f64) -> f64 {
    if !value.is_finite() || value < 0.0 {
        return 0.0;
    }
    (value * 10.0).round() / 10.0
}

#[tauri::command]
pub fn get_system_metrics(state: State<'_, SystemMonitorState>) -> Result<SystemMetrics, String> {
    let mut inner = state
        .0
        .lock()
        .map_err(|_| "Failed to acquire system monitor lock.".to_string())?;

    inner.system.refresh_cpu_usage();
    inner.system.refresh_memory();
    inner.disks.refresh(true);
    inner.networks.refresh(true);

    let cpu_raw = inner.system.global_cpu_usage();
    let cpu_percent = if cpu_raw.is_finite() {
        cpu_raw.clamp(0.0, 100.0).round() as u32
    } else {
        0
    };

    let ram_total_gb = round_one_decimal(inner.system.total_memory() as f64 / BYTES_PER_GIB);
    let ram_used_gb = round_one_decimal(inner.system.used_memory() as f64 / BYTES_PER_GIB);

    let mut seen_disks = HashSet::new();
    let mut storage_total_bytes: u64 = 0;
    let mut storage_used_bytes: u64 = 0;

    for disk in inner.disks.list() {
        let total = disk.total_space();
        if total == 0 {
            continue;
        }

        let key = if cfg!(windows) {
            disk.mount_point().to_string_lossy().to_string()
        } else {
            let dev_name = disk.name().to_string_lossy();
            if dev_name.is_empty() {
                disk.mount_point().to_string_lossy().to_string()
            } else {
                dev_name.to_string()
            }
        };

        if seen_disks.insert(key) {
            let available = disk.available_space().min(total);
            storage_total_bytes = storage_total_bytes.saturating_add(total);
            storage_used_bytes = storage_used_bytes.saturating_add(total.saturating_sub(available));
        }
    }

    let storage_total_gb = (storage_total_bytes as f64 / BYTES_PER_GIB).round() as u64;
    let storage_used_gb = (storage_used_bytes as f64 / BYTES_PER_GIB).round() as u64;

    let now = Instant::now();
    let elapsed_secs = now
        .duration_since(inner.last_net_sample)
        .as_secs_f64()
        .max(0.1);
    inner.last_net_sample = now;

    let mut rx_bytes: u64 = 0;
    let mut tx_bytes: u64 = 0;
    for (_iface, data) in &inner.networks {
        rx_bytes = rx_bytes.saturating_add(data.received());
        tx_bytes = tx_bytes.saturating_add(data.transmitted());
    }

    let net_down_mbps = round_one_decimal((rx_bytes as f64 * 8.0) / (elapsed_secs * 1_000_000.0));
    let net_up_mbps = round_one_decimal((tx_bytes as f64 * 8.0) / (elapsed_secs * 1_000_000.0));

    Ok(SystemMetrics {
        cpu_percent,
        ram_used_gb,
        ram_total_gb,
        storage_used_gb,
        storage_total_gb,
        net_down_mbps,
        net_up_mbps,
    })
}
