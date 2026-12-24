use crate::model::*;
use aes_gcm::{
    aead::{rand_core::RngCore, Aead, OsRng},
    Aes256Gcm, KeyInit, Nonce,
};
use serde::{de::DeserializeOwned, Serialize};
use windows_sys::Win32::{Foundation::LocalFree, Security::Cryptography::*};
fn protect(data: &[u8], encrypt: bool) -> Res<Vec<u8>> {
    use std::ptr::{null, null_mut};
    check(data.len() <= 32 * 1024 * 1024, "Record too large")?;
    let source = CRYPT_INTEGER_BLOB {
        cbData: data.len() as u32,
        pbData: data.as_ptr().cast_mut(),
    };
    let mut dest = CRYPT_INTEGER_BLOB {
        cbData: 0,
        pbData: null_mut(),
    };
    // DPAPI allocates the output with LocalAlloc. Never request machine-wide protection.
    unsafe {
        let ok = if encrypt {
            CryptProtectData(
                &source,
                null(),
                null(),
                null_mut(),
                null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut dest,
            )
        } else {
            CryptUnprotectData(
                &source,
                null_mut(),
                null(),
                null_mut(),
                null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut dest,
            )
        };
        check(
            ok != 0 && !dest.pbData.is_null(),
            "Windows could not unlock this record. Check your account or backup.",
        )?;
        let bytes = std::slice::from_raw_parts(dest.pbData, dest.cbData as usize).to_vec();
        LocalFree(dest.pbData.cast());
        Ok(bytes)
    }
}
pub fn seal<T: Serialize>(value: &T) -> Res<Vec<u8>> {
    protect(
        &serde_json::to_vec(value).map_err(|_| "Invalid data")?,
        true,
    )
}
pub fn read<T: DeserializeOwned>(value: &[u8]) -> Res<T> {
    serde_json::from_slice(&protect(value, false)?).map_err(|_| "Damaged data".into())
}
const HEADER: &[u8] = b"CHECKPOINT\x01";
pub fn portable(mut data: Vec<u8>, pass: &str, encrypt: bool) -> Res<Vec<u8>> {
    check(
        pass.len() >= 12 && valid(pass, 512),
        "Use a passphrase of 12–512 bytes",
    )?;
    check(
        data.len() + if encrypt { 55 } else { 0 } <= 128 * 1024 * 1024,
        "File too large",
    )?;
    let mut header = [0u8; 39];
    if encrypt {
        header[..11].copy_from_slice(HEADER);
        OsRng.fill_bytes(&mut header[11..]);
    } else {
        check(
            data.starts_with(HEADER) && data.len() >= 55,
            "Unknown checkpoint format",
        )?;
        header.copy_from_slice(&data[..39]);
        data.drain(..39);
    }
    let mut key = [0; 32];
    argon2::Argon2::default()
        .hash_password_into(pass.as_bytes(), &header[11..27], &mut key)
        .map_err(|_| "Key derivation failed")?;
    let cipher = Aes256Gcm::new((&key).into());
    key.fill(0);
    let nonce = Nonce::from_slice(&header[27..]);
    if encrypt {
        let mut result = header.to_vec();
        result.extend(
            cipher
                .encrypt(nonce, data.as_slice())
                .map_err(|_| "Export failed")?,
        );
        Ok(result)
    } else {
        cipher
            .decrypt(nonce, data.as_slice())
            .map_err(|_| "Wrong password or damaged checkpoint".into())
    }
}
pub fn import(data: Vec<u8>, pass: &str) -> Res<Save> {
    check(data.len() <= 16 * 1024 * 1024, "File too large")?;
    let mut s: Save =
        serde_json::from_slice(&portable(data, pass, false)?).map_err(|_| "Invalid checkpoint")?;
    s.id = id();
    s.slot = 0;
    s.project.clear();
    s.kind = "manual".into();
    s.details.shot.clear();
    s.details.imported = true;
    s.details.protected = false;
    check(s.items.len() <= 1000, "Too many items")?;
    s.details.validate()?;
    for i in &mut s.items {
        i.key.clear();
        i.layout = None;
        i.icon.clear();
        i.validate()?;
        if i.kind != "tab" {
            i.path.clear();
        }
    }
    Ok(s)
}
