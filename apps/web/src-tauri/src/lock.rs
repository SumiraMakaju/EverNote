use argon2::{
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use std::time::{Duration, Instant};

fn text<E: ToString>(e: E) -> String { e.to_string() }

pub fn hash(password: &str) -> Result<String, String> {
    if password.chars().count() < 10 {
        return Err("Use a password of at least 10 characters.".into());
    }
    let mut bytes = [0u8; 16];
    getrandom::getrandom(&mut bytes).map_err(text)?;
    let salt = SaltString::encode_b64(&bytes).map_err(text)?;
    let phc = Argon2::default().hash_password(password.as_bytes(), &salt).map_err(text)?;
    Ok(phc.to_string())
}

fn matches(phc: &str, password: &str) -> bool {
    PasswordHash::new(phc)
        .map(|parsed| Argon2::default().verify_password(password.as_bytes(), &parsed).is_ok())
        .unwrap_or(false)
}

// A screen lock: it stores only a hash of the password, never the password.
pub struct Lock {
    phc: Option<String>,
    unlocked: bool,
    failures: u32,
    blocked_until: Option<Instant>,
}

impl Lock {
    pub fn new(phc: Option<String>) -> Self {
        Lock { phc, unlocked: false, failures: 0, blocked_until: None }
    }
    pub fn configured(&self) -> bool { self.phc.is_some() }
    pub fn unlocked(&self) -> bool { self.unlocked }
    pub fn lock(&mut self) { self.unlocked = false; }

    // Returns the hash so the caller can save it to disk.
    pub fn set(&mut self, password: &str) -> Result<String, String> {
        if self.configured() {
            return Err("A password is already set.".into());
        }
        let phc = hash(password)?;
        self.phc = Some(phc.clone());
        self.unlocked = true;
        Ok(phc)
    }

    pub fn unlock(&mut self, password: &str) -> Result<(), String> {
        let phc = self.phc.clone().ok_or("No password has been set.")?;
        if let Some(until) = self.blocked_until {
            let now = Instant::now();
            if now < until {
                return Err(format!("Too many attempts. Try again in {} seconds.", (until - now).as_secs() + 1));
            }
        }
        if matches(&phc, password) {
            self.failures = 0;
            self.blocked_until = None;
            self.unlocked = true;
            return Ok(());
        }
        self.failures += 1;
        if self.failures >= 5 {
            self.failures = 0;
            self.blocked_until = Some(Instant::now() + Duration::from_secs(30));
        }
        Err("Wrong password.".into())
    }

    pub fn change(&mut self, current: &str, new: &str) -> Result<String, String> {
        let phc = self.phc.clone().ok_or("No password has been set.")?;
        if !self.unlocked || !matches(&phc, current) {
            return Err("The current password is wrong.".into());
        }
        let updated = hash(new)?;
        self.phc = Some(updated.clone());
        Ok(updated)
    }
}