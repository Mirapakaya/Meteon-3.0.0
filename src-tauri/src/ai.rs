// the optional assistant: off until someone adds their own key. the key stays in this process and the
// system keychain, the page only ever sees the conversation
use crate::{paths, search};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;
use tokio::sync::oneshot;

const MAX_TOKENS: u64 = 16000;
// pictures sent with one message, and times a paused turn is carried on
const MAX_IMAGES: usize = 8;
const MAX_PAUSES: usize = 5;
const ANTHROPIC: &str = "https://api.anthropic.com/v1";
const KEYCHAIN_SERVICE: &str = "Meteon";
const KEYCHAIN_USER: &str = "assistant";
// how the web is searched when nothing else was picked: the model's own search, or exa for those without one
const SEARCH_AUTO: &str = "auto";

struct Provider {
    id: &'static str,
    label: &'static str,
    // an openai compatible endpoint, empty for claude which has its own api
    base_url: &'static str,
    needs_key: bool,
    default_model: &'static str,
    key_url: &'static str,
}

const PROVIDERS: [Provider; 18] = [
    Provider {
        id: "anthropic",
        label: "Claude",
        base_url: "",
        needs_key: true,
        default_model: "",
        key_url: "https://console.anthropic.com/settings/keys",
    },
    Provider {
        id: "openai",
        label: "ChatGPT",
        base_url: "https://api.openai.com/v1",
        needs_key: true,
        default_model: "",
        key_url: "https://platform.openai.com/api-keys",
    },
    Provider {
        id: "gemini",
        label: "Gemini",
        base_url: "https://generativelanguage.googleapis.com/v1beta/openai",
        needs_key: true,
        default_model: "",
        key_url: "https://aistudio.google.com/apikey",
    },
    Provider {
        id: "openrouter",
        label: "OpenRouter",
        base_url: "https://openrouter.ai/api/v1",
        needs_key: true,
        default_model: "",
        key_url: "https://openrouter.ai/keys",
    },
    Provider {
        id: "groq",
        label: "Groq",
        base_url: "https://api.groq.com/openai/v1",
        needs_key: true,
        default_model: "",
        key_url: "https://console.groq.com/keys",
    },
    Provider {
        id: "qwen",
        label: "Qwen",
        base_url: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
        needs_key: true,
        default_model: "",
        key_url: "https://dashscope.console.aliyun.com/",
    },
    Provider {
        id: "opencode",
        label: "OpenCode",
        base_url: "https://opencode.ai/inference/openai/v1",
        needs_key: true,
        default_model: "",
        key_url: "https://opencode.ai/console",
    },
    Provider {
        id: "mistral",
        label: "Mistral",
        base_url: "https://api.mistral.ai/v1",
        needs_key: true,
        default_model: "",
        key_url: "https://console.mistral.ai/api-keys",
    },
    Provider {
        id: "deepseek",
        label: "DeepSeek",
        base_url: "https://api.deepseek.com/v1",
        needs_key: true,
        default_model: "",
        key_url: "https://platform.deepseek.com/api_keys",
    },
    Provider {
        id: "xai",
        label: "xAI",
        base_url: "https://api.x.ai/v1",
        needs_key: true,
        default_model: "",
        key_url: "https://console.x.ai/",
    },
    Provider {
        id: "cerebras",
        label: "Cerebras",
        base_url: "https://api.cerebras.ai/v1",
        needs_key: true,
        default_model: "",
        key_url: "https://cloud.cerebras.ai/",
    },
    Provider {
        id: "nvidia",
        label: "NVIDIA NIM",
        base_url: "https://integrate.api.nvidia.com/v1",
        needs_key: true,
        default_model: "",
        key_url: "https://build.nvidia.com/",
    },
    Provider {
        id: "cloudflare",
        label: "Cloudflare Workers AI",
        base_url: "https://api.cloudflare.com/client/v4/accounts/ACCOUNT_ID/ai/v1",
        needs_key: true,
        default_model: "",
        key_url: "https://dash.cloudflare.com/",
    },
    Provider {
        id: "cohere",
        label: "Cohere",
        base_url: "https://api.cohere.com/compatibility/v1",
        needs_key: true,
        default_model: "",
        key_url: "https://dashboard.cohere.com/api-keys",
    },
    Provider {
        id: "together",
        label: "Together",
        base_url: "https://api.together.xyz/v1",
        needs_key: true,
        default_model: "",
        key_url: "https://api.together.ai/settings/api-keys",
    },
    Provider {
        id: "fireworks",
        label: "Fireworks",
        base_url: "https://api.fireworks.ai/inference/v1",
        needs_key: true,
        default_model: "",
        key_url: "https://fireworks.ai/account/api-keys",
    },
    Provider {
        id: "huggingface",
        label: "Hugging Face",
        base_url: "https://router.huggingface.co/v1",
        needs_key: true,
        default_model: "",
        key_url: "https://huggingface.co/settings/tokens",
    },
    Provider {
        id: "custom",
        label: "Other",
        base_url: "http://localhost:11434/v1",
        needs_key: false,
        default_model: "",
        key_url: "",
    },
];

fn provider_of(id: &str) -> &'static Provider {
    PROVIDERS
        .iter()
        .find(|provider| provider.id == id)
        .unwrap_or(&PROVIDERS[0])
}

#[derive(Clone, Default)]
struct ProviderProfile {
    model: String,
    base_url: String,
}

#[derive(Clone)]
struct Stored {
    provider: String,
    model: String,
    base_url: String,
    profiles: HashMap<String, ProviderProfile>,
    search: String,
    search_url: String,
}

struct State {
    stored: Option<Stored>,
    // per-provider keys read from the keychain / Android Keystore (or session memory)
    keys: Option<HashMap<String, Option<String>>>,
    keychain: Option<bool>,
    // the keys for searching the web, by who does it
    search_keys: Option<HashMap<String, Option<String>>>,
}

static STATE: Mutex<State> = Mutex::new(State {
    stored: None,
    keys: None,
    keychain: None,
    search_keys: None,
});

fn key_slot(provider: &str) -> String {
    format!("{KEYCHAIN_USER}-provider-{provider}")
}
static RUNNING: Mutex<Option<HashMap<String, oneshot::Sender<()>>>> = Mutex::new(None);

fn settings_file() -> PathBuf {
    paths::data_dir().join("assistant.json")
}

// the key lives in the system keychain on a computer
#[cfg(desktop)]
mod keychain {
    use super::{KEYCHAIN_SERVICE, KEYCHAIN_USER};

    fn entry(user: &str) -> Option<keyring::Entry> {
        keyring::Entry::new(KEYCHAIN_SERVICE, user).ok()
    }

    // a keychain counts when it answers, even to say there is no key in it yet
    pub fn works() -> bool {
        entry(KEYCHAIN_USER).is_some_and(|entry| {
            matches!(entry.get_password(), Ok(_) | Err(keyring::Error::NoEntry))
        })
    }

    pub fn read(user: &str) -> Option<String> {
        entry(user).and_then(|entry| entry.get_password().ok())
    }

    pub fn write(user: &str, key: Option<&str>) {
        if let Some(entry) = entry(user) {
            let _ = match key {
                Some(key) => entry.set_password(key),
                None => entry.delete_credential(),
            };
        }
    }
}

// on Android, secrets live in Android Keystore (AES-256-GCM) via DevicePlugin and are mirrored in memory;
// any legacy plaintext file is read once for migration and immediately removed
#[cfg(mobile)]
mod keychain {
    use std::collections::HashMap;
    use std::sync::Mutex;

    static CACHE: Mutex<Option<HashMap<String, String>>> = Mutex::new(None);

    fn legacy_file(user: &str) -> std::path::PathBuf {
        crate::paths::data_dir().join(format!("{user}-key"))
    }

    pub fn works() -> bool {
        true
    }

    pub fn set_cached(user: &str, key: Option<String>) {
        let mut guard = CACHE.lock().unwrap_or_else(|p| p.into_inner());
        let map = guard.get_or_insert_with(HashMap::new);
        match key {
            Some(v) if !v.is_empty() => {
                map.insert(user.to_string(), v);
            }
            _ => {
                map.remove(user);
            }
        }
    }

    pub fn read(user: &str) -> Option<String> {
        if let Ok(guard) = CACHE.lock() {
            if let Some(val) = guard.as_ref().and_then(|m| m.get(user)) {
                return Some(val.clone());
            }
        }
        // migrate legacy plaintext file once and delete it
        let path = legacy_file(user);
        if let Ok(legacy) = std::fs::read_to_string(&path) {
            let _ = std::fs::remove_file(&path);
            let trimmed = legacy.trim().to_string();
            if !trimmed.is_empty() {
                set_cached(user, Some(trimmed.clone()));
                return Some(trimmed);
            }
        }
        None
    }

    pub fn write(user: &str, key: Option<&str>) {
        let _ = std::fs::remove_file(legacy_file(user));
        set_cached(user, key.map(|s| s.to_string()));
    }
}

#[cfg(target_os = "android")]
pub async fn sync_mobile_secrets_in<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    for provider in &PROVIDERS {
        let slot = key_slot(provider.id);
        if let Some(val) = crate::device::load_secret(app, &slot).await {
            keychain::set_cached(&slot, Some(val));
        }
    }
    if let Some(legacy) = crate::device::load_secret(app, KEYCHAIN_USER).await {
        keychain::set_cached(KEYCHAIN_USER, Some(legacy));
    }
}

#[cfg(target_os = "android")]
pub async fn flush_mobile_secret<R: tauri::Runtime>(app: &tauri::AppHandle<R>, provider: &str) {
    let slot = key_slot(provider);
    let val = keychain::read(&slot);
    crate::device::save_secret(app, &slot, val.as_deref()).await;
}

fn keychain_works(state: &mut State) -> bool {
    *state.keychain.get_or_insert_with(keychain::works)
}

fn search_provider(id: &str) -> String {
    search::PROVIDERS
        .iter()
        .find(|known| **known == id)
        .unwrap_or(&SEARCH_AUTO)
        .to_string()
}

// who answers a search, and so whose key is asked for: exa when nothing was picked
fn searched_by(stored: &Stored) -> &str {
    if stored.search == SEARCH_AUTO {
        "exa"
    } else {
        &stored.search
    }
}

fn search_key(state: &mut State, provider: &str) -> Option<String> {
    // a searxng of one's own has no key
    if provider == "searxng" {
        return None;
    }
    if let Some(key) = state
        .search_keys
        .as_ref()
        .and_then(|keys| keys.get(provider))
    {
        return key.clone();
    }
    let key = if keychain_works(state) {
        keychain::read(&format!("{KEYCHAIN_USER}-{provider}"))
    } else {
        None
    };
    state
        .search_keys
        .get_or_insert_with(HashMap::new)
        .insert(provider.to_string(), key.clone());
    key
}

fn set_search_key(state: &mut State, provider: &str, key: Option<String>) {
    if keychain_works(state) {
        keychain::write(&format!("{KEYCHAIN_USER}-{provider}"), key.as_deref());
    }
    state
        .search_keys
        .get_or_insert_with(HashMap::new)
        .insert(provider.to_string(), key);
}

fn load(state: &mut State) -> Stored {
    if let Some(stored) = &state.stored {
        return stored.clone();
    }
    let raw = paths::read_json(&settings_file()).unwrap_or(Value::Null);
    let provider = provider_of(raw["provider"].as_str().unwrap_or("anthropic"));
    let mut profiles: HashMap<String, ProviderProfile> = HashMap::new();
    if let Some(map) = raw["profiles"].as_object() {
        for (id, entry) in map {
            let p = provider_of(id);
            profiles.insert(
                id.clone(),
                ProviderProfile {
                    model: entry["model"]
                        .as_str()
                        .unwrap_or(p.default_model)
                        .to_string(),
                    base_url: entry["baseUrl"].as_str().unwrap_or(p.base_url).to_string(),
                },
            );
        }
    }
    let active_model = raw["model"]
        .as_str()
        .or_else(|| profiles.get(provider.id).map(|p| p.model.as_str()))
        .unwrap_or(provider.default_model)
        .to_string();
    let active_url = raw["baseUrl"]
        .as_str()
        .or_else(|| profiles.get(provider.id).map(|p| p.base_url.as_str()))
        .unwrap_or(provider.base_url)
        .to_string();
    profiles
        .entry(provider.id.to_string())
        .or_insert_with(|| ProviderProfile {
            model: active_model.clone(),
            base_url: active_url.clone(),
        });
    let stored = Stored {
        provider: provider.id.to_string(),
        model: active_model,
        base_url: active_url,
        profiles,
        search: search_provider(raw["search"].as_str().unwrap_or_default()),
        search_url: raw["searchUrl"].as_str().unwrap_or_default().to_string(),
    };
    state.stored = Some(stored.clone());
    stored
}

fn save(state: &mut State, stored: Stored) -> Result<(), String> {
    let mut profiles_json = serde_json::Map::new();
    for (id, p) in &stored.profiles {
        profiles_json.insert(
            id.clone(),
            json!({ "model": p.model, "baseUrl": p.base_url }),
        );
    }
    let body = serde_json::to_vec_pretty(&json!({
        "provider": stored.provider,
        "model": stored.model,
        "baseUrl": stored.base_url,
        "profiles": profiles_json,
        "search": stored.search,
        "searchUrl": stored.search_url,
    }))
    .map_err(|error| error.to_string())?;
    state.stored = Some(stored);
    let file = settings_file();
    paths::write_atomic_plain(&file, &body).map_err(|error| error.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&file, std::fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

fn read_key_for(state: &mut State, provider_id: &str) -> Option<String> {
    if let Some(cached) = state.keys.as_ref().and_then(|map| map.get(provider_id)) {
        return cached.clone();
    }
    let slot = key_slot(provider_id);
    let mut key = if keychain_works(state) {
        keychain::read(&slot)
    } else {
        None
    };
    // One-time migration from legacy single key slot for the active provider
    if key.is_none() && keychain_works(state) {
        let active = load(state).provider;
        if active == provider_id {
            if let Some(legacy) = keychain::read(KEYCHAIN_USER) {
                keychain::write(&slot, Some(&legacy));
                keychain::write(KEYCHAIN_USER, None);
                key = Some(legacy);
            }
        }
    }
    state
        .keys
        .get_or_insert_with(HashMap::new)
        .insert(provider_id.to_string(), key.clone());
    key
}

fn read_key(state: &mut State) -> Option<String> {
    let provider_id = load(state).provider;
    read_key_for(state, &provider_id)
}

fn public_settings(state: &mut State) -> Value {
    let stored = load(state);
    let has_key = read_key(state).is_some();
    let has_search_key = search_key(state, searched_by(&stored)).is_some();
    let providers: Vec<Value> = PROVIDERS
        .iter()
        .map(|provider| {
            json!({
                "id": provider.id,
                "label": provider.label,
                "baseUrl": provider.base_url,
                "needsKey": provider.needs_key,
                "defaultModel": provider.default_model,
                "keyUrl": provider.key_url,
            })
        })
        .collect();
    json!({
        "provider": stored.provider,
        "model": stored.model,
        "baseUrl": stored.base_url,
        "hasKey": has_key,
        "keyStorage": if keychain_works(state) { "system" } else { "session" },
        "providers": providers,
        "search": {
            "provider": stored.search,
            "url": stored.search_url,
            "hasKey": has_search_key,
        },
    })
}

pub fn settings() -> Value {
    let mut state = STATE.lock().unwrap_or_else(|poison| poison.into_inner());
    public_settings(&mut state)
}

fn set_key_for(state: &mut State, provider_id: &str, key: Option<String>) {
    let slot = key_slot(provider_id);
    if keychain_works(state) {
        keychain::write(&slot, key.as_deref());
    }
    state
        .keys
        .get_or_insert_with(HashMap::new)
        .insert(provider_id.to_string(), key);
}

// a key of null removes only the active provider's key; switching provider preserves every provider's key, model, and url
pub fn configure(patch: Value) -> Result<Value, String> {
    let mut state = STATE.lock().unwrap_or_else(|poison| poison.into_inner());
    let current = load(&mut state);
    let mut next = current.clone();
    next.profiles.insert(
        current.provider.clone(),
        ProviderProfile {
            model: current.model.clone(),
            base_url: current.base_url.clone(),
        },
    );
    if let Some(id) = patch["provider"]
        .as_str()
        .filter(|id| *id != current.provider)
    {
        let provider = provider_of(id);
        let profile = next.profiles.get(provider.id).cloned();
        next.provider = provider.id.into();
        next.model = profile
            .as_ref()
            .map(|p| p.model.clone())
            .filter(|m| !m.is_empty())
            .unwrap_or_else(|| provider.default_model.into());
        next.base_url = profile
            .as_ref()
            .map(|p| p.base_url.clone())
            .filter(|u| !u.is_empty())
            .unwrap_or_else(|| provider.base_url.into());
    }
    if let Some(model) = patch["model"].as_str() {
        next.model = model.trim().chars().take(200).collect();
    }
    if let Some(url) = patch["baseUrl"].as_str() {
        next.base_url = url.trim().trim_end_matches('/').chars().take(500).collect();
    }
    next.profiles.insert(
        next.provider.clone(),
        ProviderProfile {
            model: next.model.clone(),
            base_url: next.base_url.clone(),
        },
    );
    let active_provider = next.provider.clone();
    match patch.get("key") {
        Some(Value::Null) => set_key_for(&mut state, &active_provider, None),
        Some(Value::String(key)) if !key.trim().is_empty() => {
            set_key_for(&mut state, &active_provider, Some(key.trim().to_string()))
        }
        _ => {}
    }
    let search = &patch["search"];
    if let Some(id) = search["provider"].as_str() {
        next.search = search_provider(id);
    }
    if let Some(url) = search["url"].as_str() {
        next.search_url = url.trim().chars().take(500).collect();
    }
    match search.get("key") {
        Some(Value::Null) => set_search_key(&mut state, searched_by(&next), None),
        Some(Value::String(key)) if !key.trim().is_empty() => {
            set_search_key(&mut state, searched_by(&next), Some(key.trim().to_string()))
        }
        _ => {}
    }
    save(&mut state, next)?;
    Ok(public_settings(&mut state))
}

fn snapshot() -> (Stored, Option<String>) {
    let mut state = STATE.lock().unwrap_or_else(|poison| poison.into_inner());
    let stored = load(&mut state);
    let key = read_key(&mut state);
    (stored, key)
}

// requests to a model on this computer can take many minutes to start answering, so nothing times out
fn client() -> reqwest::Client {
    reqwest::Client::builder()
        .user_agent(concat!("Meteon/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(std::time::Duration::from_secs(20))
        .build()
        .unwrap_or_default()
}

fn describe_error(error: &reqwest::Error, local: bool) -> String {
    let mut reason = error.to_string();
    let mut source = std::error::Error::source(error);
    while let Some(inner) = source {
        reason.push(' ');
        reason.push_str(&inner.to_string());
        source = inner.source();
    }
    let lower = reason.to_lowercase();
    if lower.contains("dns") || lower.contains("lookup") || lower.contains("resolve") {
        return "Could not reach the service. Are you online?".into();
    }
    if error.is_connect() || lower.contains("refused") {
        return if local {
            "Could not reach the model. Check that it is running and the address in Settings is right.".into()
        } else {
            "Could not reach the service. Are you online?".into()
        };
    }
    if lower.contains("reset")
        || lower.contains("closed")
        || lower.contains("incomplete")
        || error.is_body()
    {
        return "The model stopped before answering. It may have run out of memory, try a smaller model.".into();
    }
    reason
}

// why a turn failed, with a code for the reasons the panel words in the chosen language
#[derive(Debug)]
struct Failure {
    message: String,
    code: Option<&'static str>,
    status: Option<u16>,
    retryable: bool,
    retry_after_ms: Option<u64>,
    details: String,
}

impl From<String> for Failure {
    fn from(message: String) -> Self {
        let retryable = is_retryable_network_text(&message);
        Failure {
            details: redact_secrets(&message),
            message: redact_secrets(&message),
            code: None,
            status: None,
            retryable,
            retry_after_ms: None,
        }
    }
}

const MAX_RETRIES: u32 = 3;

fn is_daily_quota(text: &str) -> bool {
    let lower = text.to_lowercase();
    [
        "insufficient_quota",
        "insufficient quota",
        "daily limit",
        "daily quota",
        "quota exceeded",
        "quota exhausted",
        "per day",
        "requests per day",
        "exceeded your current quota",
        "billing",
    ]
    .iter()
    .any(|needle| lower.contains(needle))
}

fn is_retryable_status(status: u16, body: &str) -> bool {
    match status {
        400 | 401 | 403 | 404 => false,
        429 => !is_daily_quota(body),
        500 | 502 | 503 | 504 | 529 => true,
        _ => false,
    }
}

fn is_retryable_network_text(text: &str) -> bool {
    let lower = text.to_lowercase();
    ["timeout", "timed out", "connection reset", "temporarily"]
        .iter()
        .any(|needle| lower.contains(needle))
}

fn parse_retry_after_ms(header: Option<&str>) -> Option<u64> {
    let raw = header?.trim();
    if let Ok(secs) = raw.parse::<f64>() {
        if secs.is_finite() && secs > 0.0 {
            return Some((secs * 1000.0).round().min(30_000.0) as u64);
        }
    }
    None
}

fn backoff_delay_ms(attempt: u32, retry_after_ms: Option<u64>) -> u64 {
    let base = (1000u64.saturating_mul(1u64 << attempt.min(3))).min(8000);
    // deterministic-safe lightweight jitter from system clock nanos (0.75x..1.25x)
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.subsec_nanos() as u64)
        .unwrap_or(500);
    let factor = 750 + (nanos % 501);
    let jittered = base.saturating_mul(factor) / 1000;
    jittered.max(retry_after_ms.unwrap_or(0)).min(30_000)
}

fn redact_secrets(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut rest = input;
    for marker in ["sk-", "AIza", "gsk_", "xai-", "hf_", "tvly-"] {
        let mut rebuilt = String::with_capacity(rest.len());
        let mut cursor = rest;
        while let Some(idx) = cursor.find(marker) {
            rebuilt.push_str(&cursor[..idx]);
            let after = &cursor[idx..];
            let token_len = after
                .find(|c: char| !(c.is_ascii_alphanumeric() || c == '-' || c == '_'))
                .unwrap_or(after.len());
            if token_len >= marker.len() + 10 {
                rebuilt.push_str("[redacted-key]");
                cursor = &after[token_len..];
            } else {
                rebuilt.push_str(&after[..token_len]);
                cursor = &after[token_len..];
            }
        }
        rebuilt.push_str(cursor);
        out = rebuilt;
        rest = input;
        if out != input {
            // apply sequentially over updated buffer below
            break;
        }
    }
    if out.is_empty() {
        out = input.to_string();
    }
    for marker in ["sk-", "AIza", "gsk_", "xai-", "hf_", "tvly-"] {
        if !out.contains(marker) {
            continue;
        }
        let mut rebuilt = String::with_capacity(out.len());
        let mut cursor = out.as_str();
        while let Some(idx) = cursor.find(marker) {
            rebuilt.push_str(&cursor[..idx]);
            let after = &cursor[idx..];
            let token_len = after
                .find(|c: char| !(c.is_ascii_alphanumeric() || c == '-' || c == '_'))
                .unwrap_or(after.len());
            if token_len >= marker.len() + 10 {
                rebuilt.push_str("[redacted-key]");
            } else {
                rebuilt.push_str(&after[..token_len]);
            }
            cursor = &after[token_len..];
        }
        rebuilt.push_str(cursor);
        out = rebuilt;
    }
    out
}

async fn send_json_with_retry<F>(make_request: F, local: bool) -> Result<Value, Failure>
where
    F: Fn() -> reqwest::RequestBuilder,
{
    let mut attempt: u32 = 0;
    loop {
        match make_request().send().await {
            Ok(response) => {
                if response.status().is_success() {
                    return response
                        .json()
                        .await
                        .map_err(|error| Failure::from(describe_error(&error, local)));
                }
                let status = response.status().as_u16();
                let retry_after_ms = parse_retry_after_ms(
                    response
                        .headers()
                        .get(reqwest::header::RETRY_AFTER)
                        .and_then(|v| v.to_str().ok()),
                );
                let body = response.text().await.unwrap_or_default();
                let mut failure = error_of(status, &body, local);
                failure.retry_after_ms = retry_after_ms;
                let can_retry = failure.code.is_none()
                    && is_retryable_status(status, &body)
                    && attempt < MAX_RETRIES;
                if can_retry {
                    let wait = backoff_delay_ms(attempt, retry_after_ms);
                    attempt += 1;
                    tokio::time::sleep(std::time::Duration::from_millis(wait)).await;
                    continue;
                }
                return Err(failure);
            }
            Err(error) => {
                let message = describe_error(&error, local);
                let is_transient =
                    error.is_timeout() || error.is_connect() || is_retryable_network_text(&message);
                if is_transient && attempt < MAX_RETRIES {
                    let wait = backoff_delay_ms(attempt, None);
                    attempt += 1;
                    tokio::time::sleep(std::time::Duration::from_millis(wait)).await;
                    continue;
                }
                let mut failure = Failure::from(message);
                failure.retryable = is_transient;
                return Err(failure);
            }
        }
    }
}

impl From<&str> for Failure {
    fn from(message: &str) -> Self {
        message.to_string().into()
    }
}

const CONTEXT_FULL: &str =
    "Context window limit reached. The conversation no longer fits the model. Start a new chat, or give the model a longer context length in its settings.";

// local_chat: a conversation was sent to a model on this computer
async fn http_error(response: reqwest::Response, local_chat: bool) -> Failure {
    let status = response.status().as_u16();
    // read as text first, a gateway or a local server that crashed often answers in plain text or html
    let body = response.text().await.unwrap_or_default();
    error_of(status, &body, local_chat)
}

fn error_of(status: u16, body: &str, local_chat: bool) -> Failure {
    let (detail, code) = detail_of(status, body);
    let message = match status {
        401 => "The API key was not accepted.".into(),
        403 => "This API key is not allowed to use that model.".into(),
        404 => "That model was not found. Pick another one in Settings.".into(),
        429 => "Too many requests for now, try again in a moment.".into(),
        _ if context_overflow(&detail, &code) => {
            return Failure {
                message: CONTEXT_FULL.into(),
                code: Some("context"),
                status: Some(status),
                retryable: false,
                retry_after_ms: None,
                details: redact_secrets(&detail),
            }
        }
        // a model on this computer that runs out of room for the conversation often dies without a word,
        // and the server in front of it answers with a bare 500, 502 or 503
        500 | 502 | 503 if local_chat && detail.is_empty() => {
            return Failure {
                message: format!("Context window limit most likely reached: the model returned an error ({status}) without saying why. Start a new chat, or give the model a longer context length in its settings."),
                code: Some("contextLikely"),
                status: Some(status),
                retryable: false,
                retry_after_ms: None,
                details: String::new(),
            }
        }
        _ if detail.is_empty() => format!("The service returned an error ({status})."),
        _ => format!("The service returned an error ({status}): {detail}"),
    };
    let clean_message = redact_secrets(&message);
    Failure {
        retryable: is_retryable_status(status, body),
        retry_after_ms: None,
        details: redact_secrets(&detail),
        message: clean_message,
        code: None,
        status: Some(status),
    }
}

// the reason a service gave, and its error code or type, from json in any of the usual shapes or plain text
fn detail_of(status: u16, body: &str) -> (String, String) {
    let text = body.trim();
    if let Ok(json) = serde_json::from_str::<Value>(text) {
        // gemini's openai endpoint wraps its error in a list
        let json = json.get(0).unwrap_or(&json);
        let error = &json["error"];
        let detail = error
            .as_str()
            .or(error["message"].as_str())
            .or(json["message"].as_str())
            .or(json["detail"].as_str())
            .unwrap_or_default()
            .trim()
            .to_string();
        let code = [&error["code"], &error["type"], &json["code"]]
            .iter()
            .find_map(|value| value.as_str())
            .unwrap_or_default()
            .to_string();
        return (detail, code);
    }
    // an html error page or the bare name of the status says nothing more than the number
    let reason = reqwest::StatusCode::from_u16(status)
        .ok()
        .and_then(|status| status.canonical_reason())
        .unwrap_or_default()
        .to_lowercase();
    let words = text
        .trim_start_matches(|letter: char| letter.is_ascii_digit() || letter.is_whitespace())
        .to_lowercase();
    if text.starts_with('<') || words.is_empty() || words == reason {
        return (String::new(), String::new());
    }
    let detail = match text.char_indices().nth(300) {
        Some((end, _)) => format!("{}…", &text[..end]),
        None => text.to_string(),
    };
    (detail, String::new())
}

// how the services and local servers say a conversation no longer fits the model
fn context_overflow(detail: &str, code: &str) -> bool {
    let code = code.to_lowercase();
    if code.contains("context_length")
        || code.contains("context_size")
        || code.contains("context_window")
    {
        return true;
    }
    let detail = detail.to_lowercase();
    [
        "context length",
        "context_length",
        "context size",
        "context window",
        "context limit",
        "context overflow",
        "maximum context",
        "available context",
        "n_ctx",
        "prompt is too long",
        "input length exceeds",
        "input token count",
    ]
    .iter()
    .any(|phrase| detail.contains(phrase))
}

fn anthropic(request: reqwest::RequestBuilder, key: &str) -> reqwest::RequestBuilder {
    request
        .header("x-api-key", key)
        .header("anthropic-version", "2023-06-01")
}

pub async fn models() -> Value {
    let (stored, key) = snapshot();
    let provider = provider_of(&stored.provider);
    if provider.needs_key && key.is_none() {
        return json!({ "ok": false, "models": [], "error": "Add an API key first." });
    }
    let client = client();
    let local = provider.id == "custom";
    let mut models: Vec<String> = Vec::new();
    if provider.id == "anthropic" {
        let key = key.unwrap_or_default();
        let mut after: Option<String> = None;
        loop {
            let mut url = format!("{ANTHROPIC}/models?limit=1000");
            if let Some(after) = &after {
                url.push_str(&format!("&after_id={after}"));
            }
            let response = match anthropic(client.get(url), &key).send().await {
                Ok(response) => response,
                Err(error) => {
                    return json!({ "ok": false, "models": [], "error": describe_error(&error, false) })
                }
            };
            if !response.status().is_success() {
                return json!({ "ok": false, "models": [], "error": http_error(response, false).await.message });
            }
            let page: Value = response.json().await.unwrap_or(Value::Null);
            for item in page["data"].as_array().into_iter().flatten() {
                if let Some(id) = item["id"].as_str() {
                    models.push(id.to_string());
                }
            }
            match (page["has_more"].as_bool(), page["last_id"].as_str()) {
                (Some(true), Some(last)) => after = Some(last.to_string()),
                _ => break,
            }
        }
        models.sort();
        let meta: Vec<Value> = models
            .iter()
            .map(|id| {
                json!({
                    "id": id,
                    "name": id,
                    "free": false,
                    "tools": true,
                    "vision": !id.contains("claude-2"),
                    "reasoning": id.contains("3-7") || id.contains("opus-4") || id.contains("sonnet-4"),
                    "contextLength": Value::Null,
                    "local": false,
                })
            })
            .collect();
        return json!({ "ok": true, "models": models, "meta": meta });
    }
    if stored.provider == "cloudflare" && stored.base_url.contains("ACCOUNT_ID") {
        return json!({
            "ok": false,
            "models": [],
            "error": "Replace ACCOUNT_ID in the Base URL with your Cloudflare Account ID first."
        });
    }
    let base_url = stored.base_url.trim_end_matches('/').to_string();
    let free_tier_only = if stored.provider == "openrouter" {
        if let Some(key) = &key {
            let check = client
                .get(format!("{base_url}/auth/key"))
                .bearer_auth(key)
                .header("HTTP-Referer", "https://github.com/Mirapakaya/Meteon")
                .header("X-Title", "Meteon")
                .timeout(std::time::Duration::from_secs(5))
                .send()
                .await;
            match check {
                Ok(resp) if resp.status().is_success() => {
                    let info: Value = resp.json().await.unwrap_or(Value::Null);
                    openrouter_free_tier_only(&info)
                }
                _ => false,
            }
        } else {
            false
        }
    } else {
        false
    };
    let mut request = client.get(format!("{base_url}/models"));
    if stored.provider == "openrouter" {
        request = request
            .header("HTTP-Referer", "https://github.com/Mirapakaya/Meteon")
            .header("X-Title", "Meteon");
    }
    if let Some(key) = &key {
        request = request.bearer_auth(key);
    }
    let response = match request.send().await {
        Ok(response) => response,
        Err(error) => {
            return json!({ "ok": false, "models": [], "error": describe_error(&error, local) })
        }
    };
    // listing the models sends no conversation, so a bare failure says nothing about the context window
    if !response.status().is_success() {
        return json!({ "ok": false, "models": [], "error": http_error(response, false).await.message });
    }
    let body: Value = response.json().await.unwrap_or(Value::Null);
    let mut meta: Vec<Value> = Vec::new();
    let is_local_url =
        stored.base_url.contains("localhost") || stored.base_url.contains("127.0.0.1");
    let entries = body["data"]
        .as_array()
        .or_else(|| body["models"].as_array())
        .into_iter()
        .flatten();
    // only chat-capable models for this provider, excluding embeddings, image/video/audio, rerank, moderation
    for item in entries {
        let id = match item["id"].as_str().or_else(|| item["name"].as_str()) {
            Some(s) => s.trim_start_matches("models/").to_string(),
            None => continue,
        };
        if !is_chat_model(provider.id, &id, item) {
            continue;
        }
        let lower = id.to_ascii_lowercase();
        let free_flag = model_pricing_free(&id, item);
        let tools = item["supported_parameters"]
            .as_array()
            .is_some_and(|arr| arr.iter().any(|v| v.as_str() == Some("tools")))
            || item["capabilities"]["tool_calling"].as_bool() == Some(true)
            || item["capabilities"]["function_calling"].as_bool() == Some(true)
            || item["supports_tools"].as_bool() == Some(true);
        let vision = item["architecture"]["modality"]
            .as_str()
            .is_some_and(|m| m.contains("image"))
            || item["capabilities"]["vision"].as_bool() == Some(true)
            || item["supports_image_input"].as_bool() == Some(true)
            || lower.contains("vision")
            || lower.contains("-vl");
        let reasoning = is_reasoning_model(&id, item);
        let context_length = item["context_length"]
            .as_u64()
            .or_else(|| item["context_window"].as_u64())
            .or_else(|| item["max_context_length"].as_u64())
            .or_else(|| item["top_provider"]["context_length"].as_u64());
        let name = item["name"].as_str().unwrap_or(&id).to_string();
        meta.push(json!({
            "id": id,
            "name": name,
            "free": match free_flag {
                Some(true) => json!(true),
                Some(false) => json!(false),
                None => Value::Null,
            },
            "tools": tools,
            "vision": vision,
            "reasoning": reasoning,
            "contextLength": context_length,
            "local": local || is_local_url,
        }));
        models.push(id);
    }
    let total_models = meta.len();
    let has_free = meta.iter().any(|m| m["free"].as_bool() == Some(true));
    if free_tier_only && has_free {
        meta.retain(|m| m["free"].as_bool() == Some(true));
    }
    meta.sort_by(|a, b| {
        let rank = |m: &Value| -> u8 {
            match (
                m["free"].as_bool() == Some(true),
                m["tools"].as_bool() == Some(true),
            ) {
                (true, true) => 0,
                (false, true) => 1,
                (true, false) => 2,
                (false, false) => 3,
            }
        };
        rank(a)
            .cmp(&rank(b))
            .then_with(|| a["id"].as_str().cmp(&b["id"].as_str()))
    });
    models = meta
        .iter()
        .filter_map(|m| m["id"].as_str().map(str::to_string))
        .collect();
    json!({
        "ok": true,
        "models": models,
        "meta": meta,
        "freeTierOnly": free_tier_only && has_free,
        "totalModels": total_models,
    })
}

pub fn cancel(id: &str) {
    if let Some(sender) = RUNNING
        .lock()
        .ok()
        .and_then(|mut running| running.as_mut()?.remove(id))
    {
        let _ = sender.send(());
    }
}

// one reply from the model: the new input is added to the history, the reply comes back with it
pub async fn turn(request: Value) -> Value {
    let (stored, key) = snapshot();
    let provider = provider_of(&stored.provider);
    if provider.needs_key && key.is_none() {
        return json!({ "ok": false, "error": "Add an API key in Settings first." });
    }
    if stored.model.is_empty() {
        return json!({ "ok": false, "error": "Choose a model in Settings first." });
    }
    let id = request["id"].as_str().unwrap_or_default().to_string();
    let (stop, stopped) = oneshot::channel();
    if let Ok(mut running) = RUNNING.lock() {
        running
            .get_or_insert_with(HashMap::new)
            .insert(id.clone(), stop);
    }
    let work = async {
        if provider.id == "anthropic" {
            claude_turn(&request, &stored, key.as_deref().unwrap_or_default()).await
        } else {
            compatible_turn(&request, &stored, key.as_deref()).await
        }
    };
    let result = tokio::select! {
        result = work => result.unwrap_or_else(|failure| {
            json!({
                "ok": false,
                "error": failure.message,
                "code": failure.code,
                "status": failure.status,
                "retryable": failure.retryable,
                "retryAfterMs": failure.retry_after_ms,
                "details": failure.details,
            })
        }),
        _ = stopped => json!({ "ok": false, "error": "Stopped." }),
    };
    if let Ok(mut running) = RUNNING.lock() {
        running.get_or_insert_with(HashMap::new).remove(&id);
    }
    result
}

// the web searched for the model, which asked for it with a tool
pub async fn web_search(request: Value) -> Value {
    let search = {
        let mut state = STATE.lock().unwrap_or_else(|poison| poison.into_inner());
        let stored = load(&mut state);
        let provider = searched_by(&stored).to_string();
        search::Search {
            key: search_key(&mut state, &provider),
            provider,
            url: stored.search_url,
        }
    };
    let id = request["id"].as_str().unwrap_or_default().to_string();
    let (stop, stopped) = oneshot::channel();
    if let Ok(mut running) = RUNNING.lock() {
        running
            .get_or_insert_with(HashMap::new)
            .insert(id.clone(), stop);
    }
    let query = request["query"].as_str().unwrap_or_default();
    let result = tokio::select! {
        result = search::run(&search, query) => result,
        _ = stopped => Err("Stopped.".to_string()),
    };
    if let Ok(mut running) = RUNNING.lock() {
        running.get_or_insert_with(HashMap::new).remove(&id);
    }
    match result {
        Ok(text) => json!({ "ok": true, "text": text }),
        Err(error) => json!({ "ok": false, "error": error }),
    }
}

// pictures sent with a message, each { mediaType, data } with the data in base64
fn images_of(add: &Value) -> Vec<(String, String)> {
    add["images"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|image| {
            let kind = image["mediaType"].as_str()?;
            let data = image["data"].as_str()?;
            matches!(
                kind,
                "image/jpeg" | "image/png" | "image/gif" | "image/webp"
            )
            .then(|| (kind.to_string(), data.to_string()))
        })
        .take(MAX_IMAGES)
        .collect()
}

fn claude_images(add: &Value) -> Vec<Value> {
    images_of(add)
        .into_iter()
        .map(|(kind, data)| {
            json!({ "type": "image", "source": { "type": "base64", "media_type": kind, "data": data } })
        })
        .collect()
}

// claude models before 4.6 have the first web search tool and think within a budget, later ones decide
// how much to think themselves
fn older_claude(model: &str) -> bool {
    let model = model.to_ascii_lowercase();
    model.starts_with("claude-3")
        || [
            "-4-5",
            "-4-1",
            "-4-0",
            "-4-2025",
            "opus-4-2025",
            "sonnet-4-2025",
        ]
        .iter()
        .any(|old| model.contains(old))
}

// one request to claude with what the panel asked for: searching the web and thinking longer
fn claude_body(request: &Value, stored: &Stored, history: &[Value]) -> Value {
    let mut tools: Vec<Value> = request["tools"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|tool| json!({ "name": tool["name"], "description": tool["description"], "input_schema": tool["parameters"] }))
        .collect();
    let older = older_claude(&stored.model);
    let options = &request["options"];
    if options["webSearch"].as_bool() == Some(true) {
        tools.push(json!({
            "type": if older { "web_search_20250305" } else { "web_search_20260318" },
            "name": "web_search",
            "max_uses": 5,
        }));
    }
    let max_tokens = claude_max_tokens(&stored.model);
    let mut body = json!({
        "model": stored.model,
        "max_tokens": max_tokens,
        "system": request["system"],
        "messages": history,
        // the rules and tools stay the same all conversation, so they are read from the cache after the first turn
        "cache_control": { "type": "ephemeral" },
    });
    if !tools.is_empty() {
        body["tools"] = json!(tools);
    }
    if options["reasoning"].as_bool() == Some(true) {
        if older {
            body["thinking"] = json!({ "type": "enabled", "budget_tokens": MAX_TOKENS / 2 });
        } else {
            body["thinking"] = json!({ "type": "adaptive" });
            body["output_config"] = json!({ "effort": "high" });
        }
    }
    body
}

async fn claude_turn(request: &Value, stored: &Stored, key: &str) -> Result<Value, Failure> {
    if stored.model.trim().is_empty() {
        return Err("Choose a model in Settings before sending a message.".into());
    }
    let mut history = request["history"].as_array().cloned().unwrap_or_default();
    let add = &request["add"];
    let images = claude_images(add);
    if add["kind"] == "user" {
        if images.is_empty() {
            history.push(json!({ "role": "user", "content": add["text"] }));
        } else {
            let mut content = images;
            content.push(json!({ "type": "text", "text": add["text"] }));
            history.push(json!({ "role": "user", "content": content }));
        }
    } else {
        let mut content: Vec<Value> = add["results"]
            .as_array()
            .into_iter()
            .flatten()
            .map(|result| {
                let mut block = json!({
                    "type": "tool_result",
                    "tool_use_id": result["id"],
                    "content": result["content"],
                });
                if result["isError"].as_bool() == Some(true) {
                    block["is_error"] = json!(true);
                }
                block
            })
            .collect();
        if let Some(text) = add["text"].as_str().filter(|text| !text.is_empty()) {
            content.push(json!({ "type": "text", "text": text }));
        }
        // pictures from the pages the tools read come after the results, which have to be first
        content.extend(images);
        history.push(json!({ "role": "user", "content": content }));
    }
    let mut content: Vec<Value> = Vec::new();
    let mut reply = Value::Null;
    // a long web search pauses the turn, sending it back as it is lets claude carry on
    for _ in 0..MAX_PAUSES {
        let body = claude_body(request, stored, &history);
        let http = client();
        reply = send_json_with_retry(
            || {
                anthropic(http.post(format!("{ANTHROPIC}/messages")), key)
                    .header("anthropic-beta", "server-side-fallback-2026-07-01")
                    .json(&body)
            },
            false,
        )
        .await?;
        let part = reply["content"].as_array().cloned().unwrap_or_default();
        // the whole reply goes back next time, as it came, so nothing the model needs is lost
        history.push(json!({ "role": "assistant", "content": part }));
        content.extend(part);
        if reply["stop_reason"] != "pause_turn" {
            break;
        }
    }
    // an answer from the web comes in pieces split around what each cites, they belong on one line
    let mut text = String::new();
    let mut cited = false;
    for block in content.iter().filter(|block| block["type"] == "text") {
        let Some(part) = block["text"].as_str() else {
            continue;
        };
        let cites = block["citations"].is_array();
        if !text.is_empty() && !cites && !cited {
            text.push_str("\n\n");
        }
        text.push_str(part);
        cited = cites;
    }
    // what was searched for, shown in the panel like the tools meteon runs
    let searches: Vec<Value> = content
        .iter()
        .filter(|block| block["type"] == "server_tool_use" && block["name"] == "web_search")
        .map(|block| block["input"]["query"].clone())
        .filter(Value::is_string)
        .collect();
    let tool_calls: Vec<Value> = content
        .iter()
        .filter(|block| block["type"] == "tool_use")
        .map(|block| {
            json!({
                "id": block["id"],
                "name": block["name"],
                "input": if block["input"].is_object() { block["input"].clone() } else { json!({}) },
            })
        })
        .collect();
    let model = reply["model"].as_str().unwrap_or(&stored.model).to_string();
    let reason = reply["stop_reason"].as_str().unwrap_or_default();
    if reason == "model_context_window_exceeded" {
        return Err(Failure {
            message: CONTEXT_FULL.into(),
            code: Some("context"),
            status: None,
            retryable: false,
            retry_after_ms: None,
            details: String::new(),
        });
    }
    if reason == "refusal" {
        let explanation = reply["stop_details"]["explanation"]
            .as_str()
            .unwrap_or("The model declined to answer this.");
        return Ok(json!({
            "ok": true,
            "history": history,
            "text": if text.is_empty() { explanation.to_string() } else { text },
            "toolCalls": [],
            "stop": "refusal",
            "model": model,
            "searches": searches,
        }));
    }
    let stop = if reason == "max_tokens" {
        "length"
    } else if !tool_calls.is_empty() && reason == "tool_use" {
        "tools"
    } else {
        "done"
    };
    Ok(json!({
        "ok": true,
        "history": history,
        "text": text,
        "toolCalls": tool_calls,
        "stop": stop,
        "model": model,
        "searches": searches,
    }))
}

fn parse_price(value: &Value) -> Option<f64> {
    match value {
        Value::Number(n) => n.as_f64(),
        Value::String(s) => s.trim().parse::<f64>().ok(),
        _ => None,
    }
    .filter(|p| p.is_finite() && *p >= 0.0)
}

fn is_chat_model(provider_id: &str, id: &str, item: &Value) -> bool {
    let lower = id.to_ascii_lowercase();
    if id.is_empty() {
        return false;
    }
    let skip = [
        "embed",
        "rerank",
        "bge-",
        "bge/",
        "e5-",
        "minilm",
        "mpnet",
        "colpali",
        "tts",
        "stt",
        "whisper",
        "transcribe",
        "speech",
        "voice",
        "dall-e",
        "moderation",
        "guard",
        "shield",
        "safeguard",
        "reward",
        "image",
        "imagen",
        "flux",
        "sdxl",
        "diffusion",
        "audio",
        "realtime",
        "veo",
        "sora",
        "kling",
        "luma",
        "ocr",
        "layout",
        "clip-",
        "clip/",
        "computer-use",
        "canary",
        "parakeet",
        "embedding",
        "-tts",
        "-image",
        "-live",
        "native-audio",
        "lyria",
        "aqa",
        "bisheng",
        "robotics",
        "deep-research",
        "nano-banana",
        "learnlm",
        "bison",
        "gecko",
        "babbage",
        "davinci",
        "instruct",
        "omni-moderation",
        "orpheus",
        "prompt-guard",
        "playai",
        "voxtral",
        "siglip",
        "neva",
        "kosmos",
        "paligemma",
        "vila",
        "fuyu",
        "deplot",
        "retriever",
        "translate",
        "nllb",
        "fastpitch",
        "hifigan",
        "openfold",
        "boltz",
        "molmim",
        "genmol",
        "protein",
        "diffdock",
        "bionemo",
        ":extended",
        ":batch",
        ":floor",
        ":nitro",
        "bodybuilder",
        "search-preview",
        "codex-mini",
    ];
    if skip.iter().any(|word| lower.contains(word)) {
        return false;
    }
    // provider-specific capability checks
    if provider_id == "opencode" && item["type"].as_str().is_some_and(|k| k != "chat") {
        return false;
    }
    if provider_id == "together" && item["type"].as_str().is_some_and(|k| k != "chat") {
        return false;
    }
    if provider_id == "mistral" && item["capabilities"]["completion_chat"].as_bool() == Some(false)
    {
        return false;
    }
    if provider_id == "fireworks" && item["supports_chat"].as_bool() == Some(false) {
        return false;
    }
    if provider_id == "cohere" {
        if let Some(endpoints) = item["endpoints"].as_array() {
            if !endpoints.is_empty() && !endpoints.iter().any(|e| e.as_str() == Some("chat")) {
                return false;
            }
        }
    }
    if provider_id == "cloudflare" {
        if let Some(task) = item["task"]["name"].as_str() {
            if !task.eq_ignore_ascii_case("Text Generation") {
                return false;
            }
        }
    }
    if let Some(out_mods) = item["architecture"]["output_modalities"].as_array() {
        if !out_mods.is_empty() && !out_mods.iter().any(|m| m.as_str() == Some("text")) {
            return false;
        }
    }
    if provider_id == "openai" && lower.starts_with("ft:") {
        return false;
    }
    if provider_id == "huggingface" {
        if let Some(providers) = item["providers"].as_array() {
            if providers.is_empty() {
                return false;
            }
        }
    }
    if provider_id == "gemini" {
        if let Some(methods) = item["supportedGenerationMethods"].as_array() {
            if !methods.is_empty()
                && !methods
                    .iter()
                    .any(|m| m.as_str() == Some("generateContent"))
            {
                return false;
            }
        }
    }
    if let Some(tag) = item["pipeline_tag"].as_str() {
        if !matches!(
            tag,
            "text-generation" | "image-text-to-text" | "conversational"
        ) {
            return false;
        }
    }
    true
}

fn openrouter_free_tier_only(info: &Value) -> bool {
    let data = if info["data"].is_object() {
        &info["data"]
    } else {
        info
    };
    if data["is_free_tier"].as_bool() == Some(true) {
        return true;
    }
    if let Some(rem) = data["limit_remaining"].as_f64() {
        if rem.is_finite() && rem <= 0.0 {
            return true;
        }
    }
    false
}

fn claude_max_tokens(model: &str) -> u64 {
    let lower = model.to_ascii_lowercase();
    if lower.starts_with("claude-3-5") {
        8192
    } else if lower.starts_with("claude-3-") && !lower.starts_with("claude-3-7") {
        4096
    } else {
        MAX_TOKENS
    }
}

fn model_pricing_free(id: &str, item: &Value) -> Option<bool> {
    let lower = id.to_ascii_lowercase();
    if lower.ends_with(":free")
        || lower == "openrouter/free"
        || item["free"].as_bool() == Some(true)
        || item["is_free"].as_bool() == Some(true)
        || item["pricing"]
            .as_str()
            .is_some_and(|p| p.eq_ignore_ascii_case("free"))
    {
        return Some(true);
    }
    let prompt =
        parse_price(&item["pricing"]["prompt"]).or_else(|| parse_price(&item["pricing"]["input"]));
    let completion = parse_price(&item["pricing"]["completion"])
        .or_else(|| parse_price(&item["pricing"]["output"]));
    match (prompt, completion) {
        (Some(p), Some(c)) if p == 0.0 && c == 0.0 => Some(true),
        (Some(p), _) if p > 0.0 => Some(false),
        (_, Some(c)) if c > 0.0 => Some(false),
        _ => None,
    }
}

fn is_reasoning_model(id: &str, item: &Value) -> bool {
    let lower = id.to_ascii_lowercase();
    if item["supported_parameters"]
        .as_array()
        .is_some_and(|arr| arr.iter().any(|v| v.as_str() == Some("reasoning")))
        || item["capabilities"]["reasoning"].as_bool() == Some(true)
    {
        return true;
    }
    if lower.contains("reasoner")
        || lower.contains("reasoning")
        || lower.contains("thinking")
        || lower.contains("qwq")
        || lower.contains("magistral")
    {
        return true;
    }
    let tokens: Vec<&str> = lower
        .split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|t| !t.is_empty())
        .collect();
    tokens.iter().any(|t| {
        matches!(
            *t,
            "r1" | "o1" | "o3" | "o4" | "o1mini" | "o3mini" | "o4mini"
        )
    })
}

fn should_strip_unsupported(status: u16, body: &str, needles: &[&str]) -> bool {
    if !matches!(status, 400 | 404 | 422) {
        return false;
    }
    let lower = body.to_ascii_lowercase();
    needles.iter().any(|n| lower.contains(n))
}

fn fold_system_into_user(messages: &[Value]) -> Vec<Value> {
    let mut sys = Vec::new();
    let mut rest = Vec::new();
    for msg in messages {
        if msg["role"].as_str() == Some("system") {
            if let Some(text) = msg["content"].as_str().filter(|s| !s.is_empty()) {
                sys.push(text.to_string());
            }
        } else {
            rest.push(msg.clone());
        }
    }
    if sys.is_empty() {
        return messages.to_vec();
    }
    let prefix = sys.join("\n\n");
    if let Some(first_user) = rest.iter_mut().find(|m| m["role"].as_str() == Some("user")) {
        match &first_user["content"] {
            Value::String(text) => {
                first_user["content"] = json!(format!("{prefix}\n\n{text}"));
            }
            Value::Array(parts) => {
                let mut next = vec![json!({ "type": "text", "text": prefix })];
                next.extend(parts.iter().cloned());
                first_user["content"] = Value::Array(next);
            }
            _ => {
                first_user["content"] = json!(prefix);
            }
        }
    } else {
        rest.insert(0, json!({ "role": "user", "content": prefix }));
    }
    rest
}

fn embedded_body_error(body: &Value) -> Option<Failure> {
    let err = body.get("error")?;
    if err.is_null() {
        return None;
    }
    let status = err["code"]
        .as_u64()
        .and_then(|c| u16::try_from(c).ok())
        .unwrap_or(400);
    let raw = err.to_string();
    Some(error_of(status, &raw, false))
}

fn parse_arguments(raw: Option<&str>) -> Value {
    match raw {
        None | Some("") => json!({}),
        Some(raw) => match serde_json::from_str::<Value>(raw) {
            Ok(value) if value.is_object() => value,
            Ok(_) => json!({}),
            Err(_) => json!({ "__invalid": raw }),
        },
    }
}

async fn compatible_turn(
    request: &Value,
    stored: &Stored,
    key: Option<&str>,
) -> Result<Value, Failure> {
    let mut history = request["history"].as_array().cloned().unwrap_or_default();
    let add = &request["add"];
    // pictures go in a user message as data urls, the way openai's api takes them
    let pictures: Vec<Value> = images_of(add)
        .into_iter()
        .map(|(kind, data)| json!({ "type": "image_url", "image_url": { "url": format!("data:{kind};base64,{data}") } }))
        .collect();
    let with_pictures = |text: &Value| -> Value {
        if pictures.is_empty() {
            return text.clone();
        }
        let mut content = vec![json!({ "type": "text", "text": text })];
        content.extend(pictures.iter().cloned());
        Value::Array(content)
    };
    if add["kind"] == "user" {
        history.push(json!({ "role": "user", "content": with_pictures(&add["text"]) }));
    } else {
        for result in add["results"].as_array().into_iter().flatten() {
            let content = result["content"].as_str().unwrap_or_default();
            history.push(json!({
                "role": "tool",
                "tool_call_id": result["id"],
                "content": if result["isError"].as_bool() == Some(true) { format!("Error: {content}") } else { content.to_string() },
            }));
        }
        match add["text"].as_str().filter(|text| !text.is_empty()) {
            Some(text) => {
                history.push(json!({ "role": "user", "content": with_pictures(&json!(text)) }))
            }
            None if !pictures.is_empty() => history.push(json!({
                "role": "user",
                "content": with_pictures(&json!("The pictures on the pages just read.")),
            })),
            None => {}
        }
    }
    let mut messages = vec![json!({ "role": "system", "content": request["system"] })];
    messages.extend(history.iter().cloned());
    let tools: Vec<Value> = request["tools"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|tool| {
            json!({
                "type": "function",
                "function": { "name": tool["name"], "description": tool["description"], "parameters": tool["parameters"] },
            })
        })
        .collect();
    if stored.model.trim().is_empty() {
        return Err("Choose a model in Settings before sending a message.".into());
    }
    if stored.provider == "cloudflare" && stored.base_url.contains("ACCOUNT_ID") {
        return Err(
            "Replace ACCOUNT_ID in the Base URL with your Cloudflare Account ID first.".into(),
        );
    }
    // strip provider-only echoed fields from assistant history so strict APIs accept it
    let clean_messages: Vec<Value> = messages
        .into_iter()
        .map(|mut msg| {
            if let Some(obj) = msg.as_object_mut() {
                if obj.get("role").and_then(|r| r.as_str()) == Some("assistant") {
                    obj.remove("reasoning");
                    obj.remove("reasoning_content");
                    obj.remove("refusal");
                    obj.remove("annotations");
                }
                if obj.get("role").and_then(|r| r.as_str()) == Some("tool")
                    && obj
                        .get("content")
                        .and_then(|c| c.as_str())
                        .is_none_or(str::is_empty)
                {
                    obj.insert("content".into(), json!("ok"));
                }
            }
            msg
        })
        .collect();
    let mut body = json!({ "model": stored.model, "messages": clean_messages });
    if !tools.is_empty() {
        body["tools"] = json!(tools);
    }
    let options = &request["options"];
    if options["reasoning"].as_bool() == Some(true) {
        if stored.provider == "openrouter" {
            body["reasoning"] = json!({ "effort": "high" });
        } else if matches!(
            stored.provider.as_str(),
            "openai" | "xai" | "gemini" | "groq" | "cerebras"
        ) {
            body["reasoning_effort"] = json!("high");
        }
    }
    // openrouter searches the web for any model it serves
    if options["webSearch"].as_bool() == Some(true) && stored.provider == "openrouter" {
        body["plugins"] = json!([{ "id": "web" }]);
    }
    let http = client();
    let url = format!("{}/chat/completions", stored.base_url.trim_end_matches('/'));
    let local = stored.provider == "custom";
    let is_openrouter = stored.provider == "openrouter";
    let mut payload = body;
    let body: Value = {
        let mut stripped_reasoning = false;
        let mut stripped_plugins = false;
        let mut stripped_tools = false;
        let mut folded_system = false;
        loop {
            let current_payload = payload.clone();
            let attempt = send_json_with_retry(
                || {
                    let mut req = http.post(&url);
                    if let Some(key) = key {
                        req = req.bearer_auth(key);
                    }
                    if is_openrouter {
                        req = req
                            .header("HTTP-Referer", "https://github.com/Mirapakaya/Meteon")
                            .header("X-Title", "Meteon");
                    }
                    req.json(&current_payload)
                },
                local,
            )
            .await;
            match attempt {
                Ok(ok) => {
                    if let Some(failure) = embedded_body_error(&ok) {
                        let status = failure.status.unwrap_or(0);
                        let detail = format!("{} {}", failure.message, failure.details);
                        if !stripped_tools
                            && payload.get("tools").is_some()
                            && should_strip_unsupported(
                                status,
                                &detail,
                                &["tool", "function", "endpoint that support"],
                            )
                        {
                            if let Some(obj) = payload.as_object_mut() {
                                obj.remove("tools");
                            }
                            stripped_tools = true;
                            continue;
                        }
                        return Err(failure);
                    }
                    break ok;
                }
                Err(failure) => {
                    let status = failure.status.unwrap_or(0);
                    let detail = format!("{} {}", failure.message, failure.details);
                    if !stripped_reasoning
                        && (payload.get("reasoning").is_some()
                            || payload.get("reasoning_effort").is_some())
                        && should_strip_unsupported(status, &detail, &["reasoning"])
                    {
                        if let Some(obj) = payload.as_object_mut() {
                            obj.remove("reasoning");
                            obj.remove("reasoning_effort");
                        }
                        stripped_reasoning = true;
                        continue;
                    }
                    if !stripped_plugins
                        && payload.get("plugins").is_some()
                        && should_strip_unsupported(status, &detail, &["plugin"])
                    {
                        if let Some(obj) = payload.as_object_mut() {
                            obj.remove("plugins");
                        }
                        stripped_plugins = true;
                        continue;
                    }
                    if !stripped_tools
                        && payload.get("tools").is_some()
                        && should_strip_unsupported(
                            status,
                            &detail,
                            &["tool", "function", "endpoint that support"],
                        )
                    {
                        if let Some(obj) = payload.as_object_mut() {
                            obj.remove("tools");
                        }
                        stripped_tools = true;
                        continue;
                    }
                    if !folded_system
                        && payload["messages"].as_array().is_some_and(|ms| {
                            ms.iter().any(|m| m["role"].as_str() == Some("system"))
                        })
                        && should_strip_unsupported(
                            status,
                            &detail,
                            &[
                                "system role",
                                "system message",
                                "developer instruction",
                                "developer role",
                            ],
                        )
                    {
                        if let Some(ms) = payload["messages"].as_array() {
                            payload["messages"] = Value::Array(fold_system_into_user(ms));
                            folded_system = true;
                            continue;
                        }
                    }
                    return Err(failure);
                }
            }
        }
    };
    let choice = &body["choices"][0];
    let message = &choice["message"];
    if !message.is_object() {
        return Err("The service sent back an empty reply.".into());
    }
    let stamp = paths::now_ms();
    let calls: Vec<Value> = message["tool_calls"]
        .as_array()
        .into_iter()
        .flatten()
        .enumerate()
        .map(|(index, call)| {
            let mut call = call.clone();
            if call["id"].as_str().is_none_or(str::is_empty) {
                call["id"] = json!(format!("call_{stamp:x}_{index}"));
            }
            call["type"] = json!("function");
            call
        })
        .collect();
    let content = message["content"].as_str().unwrap_or_default().to_string();
    let mut entry = json!({ "role": "assistant", "content": content });
    if !calls.is_empty() {
        entry["tool_calls"] = json!(calls);
    }
    history.push(entry);
    let tool_calls: Vec<Value> = calls
        .iter()
        .map(|call| {
            json!({
                "id": call["id"],
                "name": call["function"]["name"].as_str().unwrap_or_default(),
                "input": parse_arguments(call["function"]["arguments"].as_str()),
            })
        })
        .collect();
    let finish = choice["finish_reason"].as_str().unwrap_or_default();
    let refusal = message["refusal"].as_str().filter(|text| !text.is_empty());
    let refused = finish == "content_filter" || refusal.is_some();
    let text = if message["content"].is_string() {
        content
    } else {
        refusal.unwrap_or_default().to_string()
    };
    let stop = if refused {
        "refusal"
    } else if finish == "length" {
        "length"
    } else if !tool_calls.is_empty() {
        "tools"
    } else {
        "done"
    };
    Ok(json!({
        "ok": true,
        "history": history,
        "text": text,
        "toolCalls": if refused { vec![] } else { tool_calls },
        "stop": stop,
        "model": body["model"].as_str().unwrap_or(&stored.model),
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_conversation_too_long_for_the_model_is_named() {
        let bodies = [
            (
                400,
                r#"{"error":{"message":"This model's maximum context length is 8192 tokens.","type":"invalid_request_error","code":"context_length_exceeded"}}"#,
            ),
            (
                400,
                r#"{"error":{"code":400,"message":"the request exceeds the available context size, try increasing it","type":"exceed_context_size_error"}}"#,
            ),
            (
                400,
                r#"{"type":"error","error":{"type":"invalid_request_error","message":"prompt is too long: 210000 tokens > 200000 maximum"}}"#,
            ),
            (
                500,
                r#"{"error":"input length exceeds the context length"}"#,
            ),
            (
                400,
                r#"{"detail":"Trying to keep the first 9000 tokens when context the overflows. However, the model is loaded with context length of only 4096 tokens."}"#,
            ),
            (
                502,
                "upstream: n_ctx is 4096 but the prompt has 5000 tokens",
            ),
            (
                400,
                r#"{"type":"error","error":{"type":"invalid_request_error","message":"input length and `max_tokens` exceed context limit: 197000 + 8192 > 200000, decrease input length or `max_tokens` and try again"}}"#,
            ),
            (
                400,
                r#"[{"error":{"code":400,"message":"The input token count (1200000) exceeds the maximum number of tokens allowed (1048576).","status":"INVALID_ARGUMENT"}}]"#,
            ),
        ];
        for (status, body) in bodies {
            let failure = error_of(status, body, true);
            assert_eq!(failure.code, Some("context"), "{body}");
            assert_eq!(failure.message, CONTEXT_FULL);
            assert_eq!(failure.status, Some(status));
        }
    }

    #[test]
    fn a_bare_gateway_error_from_a_local_model_points_at_the_context_window() {
        for body in [
            "",
            "Bad Gateway",
            "502 Bad Gateway",
            "<html><body><h1>502 Bad Gateway</h1></body></html>",
        ] {
            let failure = error_of(502, body, true);
            assert_eq!(failure.code, Some("contextLikely"), "{body}");
            assert!(failure.message.contains("(502)"));
        }
        // a service on the internet says nothing about the conversation when its gateway fails
        let failure = error_of(502, "Bad Gateway", false);
        assert_eq!(failure.code, None);
        assert_eq!(failure.message, "The service returned an error (502).");
    }

    #[test]
    fn other_errors_keep_their_own_reason() {
        let failure = error_of(500, "model runner has unexpectedly stopped", true);
        assert_eq!(failure.code, None);
        assert_eq!(
            failure.message,
            "The service returned an error (500): model runner has unexpectedly stopped"
        );
        let failure = error_of(400, r#"{"detail":"unknown field: tools"}"#, false);
        assert_eq!(
            failure.message,
            "The service returned an error (400): unknown field: tools"
        );
        assert_eq!(
            error_of(
                400,
                r#"[{"error":{"code":400,"message":"Invalid value at 'tools'"}}]"#,
                false
            )
            .message,
            "The service returned an error (400): Invalid value at 'tools'"
        );
        assert_eq!(
            error_of(401, r#"{"error":"context length"}"#, false).code,
            None
        );
        assert_eq!(
            error_of(429, "", false).message,
            "Too many requests for now, try again in a moment."
        );
        assert_eq!(error_of(404, "", true).code, None);
    }

    #[test]
    fn filters_chat_models_and_detects_pricing_accurately() {
        assert!(is_chat_model("openai", "gpt-4o", &json!({})));
        assert!(!is_chat_model(
            "openai",
            "text-embedding-3-large",
            &json!({})
        ));
        assert!(!is_chat_model(
            "together",
            "black-forest-labs/FLUX.1-dev",
            &json!({})
        ));
        assert!(!is_chat_model("openrouter", "rerank-v3", &json!({})));
        assert!(!is_chat_model(
            "mistral",
            "mistral-embed",
            &json!({ "capabilities": { "completion_chat": false } })
        ));
        assert!(!is_chat_model(
            "openrouter",
            "weird-model",
            &json!({ "architecture": { "output_modalities": ["image"] } })
        ));
        assert_eq!(model_pricing_free("m:free", &json!({})), Some(true));
        assert_eq!(
            model_pricing_free(
                "m",
                &json!({ "pricing": { "prompt": "0.000", "completion": "0" } })
            ),
            Some(true)
        );
        assert_eq!(
            model_pricing_free("m", &json!({ "pricing": { "prompt": 0, "completion": 0 } })),
            Some(true)
        );
        assert_eq!(
            model_pricing_free(
                "m",
                &json!({ "pricing": { "prompt": "0.000001", "completion": "0.000002" } })
            ),
            Some(false)
        );
        assert_eq!(model_pricing_free("m", &json!({})), None);
        assert!(is_reasoning_model("deepseek/deepseek-r1", &json!({})));
        assert!(is_reasoning_model("openai/o3-mini", &json!({})));
        assert!(!is_reasoning_model("openai/gpt-4o-turbo1", &json!({})));
        assert!(!is_reasoning_model("meta/coder1-pro3", &json!({})));
        assert!(should_strip_unsupported(
            400,
            "Unknown field: reasoning_effort",
            &["reasoning"]
        ));
        assert!(should_strip_unsupported(
            404,
            "No endpoints found that support tool use",
            &["tool", "endpoint that support"]
        ));
        assert!(!should_strip_unsupported(
            404,
            "Model not found",
            &["tool", "endpoint that support"]
        ));
        assert!(openrouter_free_tier_only(
            &json!({ "data": { "is_free_tier": true } })
        ));
        assert!(openrouter_free_tier_only(
            &json!({ "data": { "limit_remaining": 0 } })
        ));
        assert!(!openrouter_free_tier_only(
            &json!({ "data": { "is_free_tier": false, "limit_remaining": 5.0 } })
        ));
        assert_eq!(claude_max_tokens("claude-3-haiku-20240307"), 4096);
        assert_eq!(claude_max_tokens("claude-3-5-sonnet-20241022"), 8192);
        assert_eq!(claude_max_tokens("claude-3-7-sonnet-20250219"), MAX_TOKENS);
        assert!(!is_chat_model(
            "gemini",
            "gemini-2.0-flash-live-001",
            &json!({})
        ));
        assert!(!is_chat_model("gemini", "lyria-realtime-exp", &json!({})));
        assert!(!is_chat_model("gemini", "aqa", &json!({})));
        assert!(!is_chat_model(
            "huggingface",
            "org/model",
            &json!({ "providers": [] })
        ));
        assert!(is_chat_model(
            "huggingface",
            "org/model",
            &json!({ "providers": [{ "provider": "hf-inference" }] })
        ));
        assert!(!is_chat_model("openai", "ft:gpt-4o:org:custom", &json!({})));
        assert!(!is_chat_model(
            "openrouter",
            "openai/gpt-4o:batch",
            &json!({})
        ));
        assert!(is_chat_model("openrouter", "openrouter/free", &json!({})));
        assert_eq!(
            model_pricing_free("openrouter/free", &json!({})),
            Some(true)
        );
        assert!(embedded_body_error(
            &json!({ "error": { "code": 429, "message": "Rate limited" } })
        )
        .is_some());
        assert!(embedded_body_error(&json!({ "choices": [] })).is_none());
        let folded = fold_system_into_user(&[
            json!({ "role": "system", "content": "Be brief." }),
            json!({ "role": "user", "content": "Hi" }),
        ]);
        assert_eq!(folded.len(), 1);
        assert_eq!(folded[0]["content"], "Be brief.\n\nHi");
        assert!(should_strip_unsupported(
            422,
            "Model does not support tools",
            &["tool"]
        ));
    }

    #[test]
    fn retry_rules_match_transient_and_skip_client_or_quota_errors() {
        for status in [429, 500, 502, 503, 504, 529] {
            assert!(
                is_retryable_status(status, "temporary rate limit"),
                "{status}"
            );
        }
        for status in [400, 401, 403, 404] {
            assert!(!is_retryable_status(status, "bad request"), "{status}");
        }
        assert!(!is_retryable_status(429, "You exceeded your current quota"));
        assert!(!is_retryable_status(429, "insufficient_quota"));
        assert_eq!(parse_retry_after_ms(Some("4")), Some(4000));
        assert_eq!(parse_retry_after_ms(Some("999")), Some(30_000));
        assert!(!redact_secrets("bad key sk-1234567890abcdef").contains("sk-1234567890abcdef"));
    }

    #[test]
    fn a_long_plain_text_reason_is_shortened() {
        let failure = error_of(500, &"é".repeat(400), false);
        assert!(failure.message.ends_with('…'));
        assert_eq!(failure.message.matches('é').count(), 300);
    }
}
