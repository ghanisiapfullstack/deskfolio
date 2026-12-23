use crate::auth::{CloudProvider, StoredOAuthToken};
use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use rand::rngs::OsRng;
use rand::RngCore;
use std::fs;
use std::path::{Path, PathBuf};

const KEYRING_SERVICE: &str = "com.dashboard.wallpaper.oauth";
const VAULT_DIR_NAME: &str = ".vault";
const VAULT_KEY_FILE: &str = ".key";
const AES_KEY_LEN: usize = 32;
const AES_NONCE_LEN: usize = 12;

fn vault_dir(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join(VAULT_DIR_NAME)
}

fn vault_key_path(app_data_dir: &Path) -> PathBuf {
    vault_dir(app_data_dir).join(VAULT_KEY_FILE)
}

fn vault_token_path(app_data_dir: &Path, provider: CloudProvider) -> PathBuf {
    vault_dir(app_data_dir).join(format!("{}.enc", provider.as_str()))
}

#[cfg(unix)]
fn set_private_dir_permissions(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o700));
}

#[cfg(not(unix))]
fn set_private_dir_permissions(_path: &Path) {}

#[cfg(unix)]
fn set_private_file_permissions(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
}

#[cfg(not(unix))]
fn set_private_file_permissions(_path: &Path) {}

fn ensure_vault_key(app_data_dir: &Path) -> Result<[u8; AES_KEY_LEN], String> {
    let dir = vault_dir(app_data_dir);
    fs::create_dir_all(&dir)
        .map_err(|e| format!("Failed to create secure vault directory: {e}"))?;
    set_private_dir_permissions(&dir);

    let key_path = vault_key_path(app_data_dir);
    if key_path.is_file() {
        let bytes =
            fs::read(&key_path).map_err(|e| format!("Failed to read secure vault key: {e}"))?;
        if bytes.len() == AES_KEY_LEN {
            let mut key = [0u8; AES_KEY_LEN];
            key.copy_from_slice(&bytes);
            set_private_file_permissions(&key_path);
            return Ok(key);
        }
    }

    let mut key = [0u8; AES_KEY_LEN];
    OsRng.fill_bytes(&mut key);
    fs::write(&key_path, key).map_err(|e| format!("Failed to write secure vault key: {e}"))?;
    set_private_file_permissions(&key_path);
    Ok(key)
}

fn read_existing_vault_key(app_data_dir: &Path) -> Result<Option<[u8; AES_KEY_LEN]>, String> {
    let key_path = vault_key_path(app_data_dir);
    if !key_path.is_file() {
        return Ok(None);
    }
    let bytes = fs::read(&key_path).map_err(|e| format!("Failed to read secure vault key: {e}"))?;
    if bytes.len() != AES_KEY_LEN {
        return Err("Secure vault key file is corrupted.".to_string());
    }
    let mut key = [0u8; AES_KEY_LEN];
    key.copy_from_slice(&bytes);
    Ok(Some(key))
}

pub(crate) fn encrypt_bytes(key: &[u8; AES_KEY_LEN], plaintext: &[u8]) -> Result<Vec<u8>, String> {
    let cipher = Aes256Gcm::new_from_slice(key)
        .map_err(|_| "Failed to initialize AES-256-GCM cipher.".to_string())?;
    let mut nonce_bytes = [0u8; AES_NONCE_LEN];
    OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);

    let ciphertext = cipher
        .encrypt(nonce, plaintext)
        .map_err(|_| "Failed to encrypt OAuth credential payload.".to_string())?;

    let mut combined = Vec::with_capacity(AES_NONCE_LEN + ciphertext.len());
    combined.extend_from_slice(&nonce_bytes);
    combined.extend_from_slice(&ciphertext);
    Ok(combined)
}

pub(crate) fn decrypt_bytes(key: &[u8; AES_KEY_LEN], payload: &[u8]) -> Result<Vec<u8>, String> {
    if payload.len() <= AES_NONCE_LEN {
        return Err("Encrypted OAuth credential payload is truncated.".to_string());
    }
    let (nonce_bytes, ciphertext) = payload.split_at(AES_NONCE_LEN);
    let cipher = Aes256Gcm::new_from_slice(key)
        .map_err(|_| "Failed to initialize AES-256-GCM cipher.".to_string())?;
    let nonce = Nonce::from_slice(nonce_bytes);

    cipher
        .decrypt(nonce, ciphertext)
        .map_err(|_| "Failed to decrypt or verify OAuth credential payload.".to_string())
}

fn save_token_to_vault(
    app_data_dir: &Path,
    provider: CloudProvider,
    serialized: &[u8],
) -> Result<(), String> {
    let key = ensure_vault_key(app_data_dir)?;
    let encrypted = encrypt_bytes(&key, serialized)?;
    let token_path = vault_token_path(app_data_dir, provider);
    fs::write(&token_path, encrypted)
        .map_err(|e| format!("Failed to persist encrypted OAuth credential: {e}"))?;
    set_private_file_permissions(&token_path);
    Ok(())
}

fn load_token_from_vault(
    app_data_dir: &Path,
    provider: CloudProvider,
) -> Result<Option<StoredOAuthToken>, String> {
    let token_path = vault_token_path(app_data_dir, provider);
    if !token_path.is_file() {
        return Ok(None);
    }
    let Some(key) = read_existing_vault_key(app_data_dir)? else {
        return Ok(None);
    };
    let encrypted =
        fs::read(&token_path).map_err(|e| format!("Failed to read encrypted credential: {e}"))?;
    let plaintext = decrypt_bytes(&key, &encrypted)?;
    let parsed: StoredOAuthToken = serde_json::from_slice(&plaintext)
        .map_err(|e| format!("Failed to decode stored OAuth credential: {e}"))?;
    Ok(Some(parsed))
}

fn delete_token_from_vault(app_data_dir: &Path, provider: CloudProvider) -> Result<(), String> {
    let token_path = vault_token_path(app_data_dir, provider);
    if token_path.exists() {
        fs::remove_file(&token_path)
            .map_err(|e| format!("Failed to delete encrypted credential file: {e}"))?;
    }
    Ok(())
}

pub fn save_token(
    app_data_dir: &Path,
    provider: CloudProvider,
    token: &StoredOAuthToken,
) -> Result<(), String> {
    let serialized = serde_json::to_string(token)
        .map_err(|e| format!("Failed to serialize OAuth credential: {e}"))?;

    if let Ok(entry) = keyring::Entry::new(KEYRING_SERVICE, provider.as_str()) {
        if entry.set_password(&serialized).is_ok() {
            let _ = delete_token_from_vault(app_data_dir, provider);
            return Ok(());
        }
        // Clear any stale OS keyring entry before falling back to encrypted vault
        let _ = entry.delete_credential();
    }

    save_token_to_vault(app_data_dir, provider, serialized.as_bytes())
}

pub fn load_token(
    app_data_dir: &Path,
    provider: CloudProvider,
) -> Result<Option<StoredOAuthToken>, String> {
    if let Ok(entry) = keyring::Entry::new(KEYRING_SERVICE, provider.as_str()) {
        if let Ok(secret) = entry.get_password() {
            if let Ok(parsed) = serde_json::from_str::<StoredOAuthToken>(&secret) {
                return Ok(Some(parsed));
            }
        }
    }

    load_token_from_vault(app_data_dir, provider)
}

pub fn delete_token(app_data_dir: &Path, provider: CloudProvider) -> Result<(), String> {
    if let Ok(entry) = keyring::Entry::new(KEYRING_SERVICE, provider.as_str()) {
        let _ = entry.delete_credential();
    }

    delete_token_from_vault(app_data_dir, provider)
}

#[cfg(test)]
mod tests {
    use super::*;
    use uuid::Uuid;

    #[test]
    fn aes_gcm_roundtrip_and_tamper_detection() -> Result<(), String> {
        let mut key = [0u8; AES_KEY_LEN];
        OsRng.fill_bytes(&mut key);
        let plaintext = b"{\"accessToken\":\"super-secret-token\"}";

        let encrypted = encrypt_bytes(&key, plaintext)?;
        assert!(encrypted.len() > AES_NONCE_LEN + plaintext.len());
        assert!(!encrypted
            .windows(plaintext.len())
            .any(|window| window == plaintext));

        let decrypted = decrypt_bytes(&key, &encrypted)?;
        assert_eq!(decrypted, plaintext);

        // Tampering with ciphertext must fail GCM authentication
        let mut tampered = encrypted.clone();
        if let Some(last) = tampered.last_mut() {
            *last ^= 0x01;
        }
        assert!(decrypt_bytes(&key, &tampered).is_err());

        // Wrong key must fail decryption
        let mut wrong_key = key;
        wrong_key[0] ^= 0xFF;
        assert!(decrypt_bytes(&wrong_key, &encrypted).is_err());

        // Truncated payload must fail cleanly
        assert!(decrypt_bytes(&key, &[0u8; 8]).is_err());
        Ok(())
    }

    #[test]
    fn vault_file_roundtrip_never_stores_plaintext_tokens() -> Result<(), String> {
        let temp_dir =
            std::env::temp_dir().join(format!("dashboard-vault-test-{}", Uuid::new_v4()));
        fs::create_dir_all(&temp_dir).map_err(|e| e.to_string())?;

        let token = StoredOAuthToken {
            access_token: "ya29.secret_access_token_value".to_string(),
            refresh_token: Some("1//secret_refresh_token_value".to_string()),
            expires_at_epoch: 1_900_000_000,
            account_email: Some("reader@example.com".to_string()),
            include_mail: true,
            last_synced_at: Some("2026-12-21T05:00:00Z".to_string()),
        };

        let serialized = serde_json::to_vec(&token).map_err(|e| e.to_string())?;
        save_token_to_vault(&temp_dir, CloudProvider::Google, &serialized)?;

        let enc_bytes = fs::read(vault_token_path(&temp_dir, CloudProvider::Google))
            .map_err(|e| e.to_string())?;
        let enc_lossy = String::from_utf8_lossy(&enc_bytes);
        assert!(!enc_lossy.contains("secret_access_token_value"));
        assert!(!enc_lossy.contains("secret_refresh_token_value"));

        let loaded = load_token_from_vault(&temp_dir, CloudProvider::Google)?;
        assert_eq!(loaded, Some(token));

        delete_token_from_vault(&temp_dir, CloudProvider::Google)?;
        assert_eq!(
            load_token_from_vault(&temp_dir, CloudProvider::Google)?,
            None
        );

        let _ = fs::remove_dir_all(&temp_dir);
        Ok(())
    }
}
