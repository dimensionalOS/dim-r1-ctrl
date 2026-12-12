//! Controller's `dimos-app-server` (dimOS Desktop app contract, docs/apps.md in dimos-desktop): serves the built
//! page and every action as an HTTP endpoint (api.rs, listed at /openapi.json): an mcap recorder that subscribes to
//! dimos topics over zenoh while a recording runs, location labels, live annotations, the agent's view of the page,
//! the page's settings, the camera and driving.

mod action_buttons;
mod annotations;
mod api;
mod asks;
mod cdr;
mod desktop;
mod dimos_app;
mod drive;
mod frontend;
mod image;
mod labels;
mod layout;
mod logs;
mod hook_install;
mod host;
mod manipulation;
mod msgs;
mod poses;
mod record;
mod recorder;
mod recordings;
mod routes;
mod settings;
mod snapshots;

use std::path::PathBuf;
use std::sync::Arc;

use anyhow::{Context, Result};
use clap::Parser;

#[derive(Parser, Debug, Clone)]
#[command(about = "Controller backend: the page, driving, and an mcap recorder")]
pub struct Args {
    /// serve HTTP on this TCP port instead of DIMOS_APP's socket (development)
    #[arg(long)]
    port: Option<u16>,
    /// the built page (vite's dist); the nix wrapper sets it
    #[arg(long, env = "CONTROLLER_FRONTEND")]
    frontend: Option<PathBuf>,
    /// where recordings go [default: the shared folder the dimos gateway names (recordings.rs)/controller (or its
    /// live-viewer folder, if this app made one before it was renamed), else DIMOS_APP's dataDir/recordings]
    #[arg(long, env = "CONTROLLER_RECORD_DIR")]
    record_dir: Option<PathBuf>,
    /// print the endpoints (openapi.json) and exit: scripts/check_endpoints.ts compares them with dimos.yaml
    #[arg(long)]
    openapi_json: bool,
}

/// The app's name before it was renamed: its data dir and recordings folder are still used (see `default_record_dir`,
/// `settings_file`), so nothing a user made is lost.
const OLD_APP_NAME: &str = "dim-live-viewer";

/// Where recordings go when nobody says: the shared recordings folder the dimos gateway names (recordings.rs, where
/// other apps find them), else the app's own data dir, never the app's own (git) checkout. A `live-viewer` folder from
/// before the rename stays in use.
async fn default_record_dir() -> PathBuf {
    if let Some(dir) = recordings::ask().await {
        let old = PathBuf::from(&dir).join("live-viewer");
        return if old.is_dir() {
            old
        } else {
            PathBuf::from(dir).join("controller")
        };
    }
    let data = dimos_app::data_dir();
    let old = data
        .parent()
        .map(|apps| apps.join(OLD_APP_NAME).join("recordings"))
        .filter(|old| old.is_dir());
    match old {
        Some(old) if !data.join("recordings").is_dir() => old,
        _ => data.join("recordings"),
    }
}

fn app_data() -> Option<PathBuf> {
    dimos_app::field(|app| app.data_dir.as_ref()).map(PathBuf::from)
}

/// `settings.json` in the app's data dir. Installed under its new name, the app starts from the settings it had under
/// the old one (a copy: the old install, if still there, keeps its own).
fn settings_file() -> Option<PathBuf> {
    let data = app_data()?;
    let file = data.join("settings.json");
    let old = data
        .parent()
        .map(|apps| apps.join(OLD_APP_NAME).join("settings.json"));
    if let Some(old) = old.filter(|old| !file.exists() && old.is_file() && *old != file) {
        let _ = std::fs::create_dir_all(&data);
        if std::fs::copy(&old, &file).is_ok() {
            eprintln!("controller: settings carried over from {}", old.display());
        }
    }
    Some(file)
}

/// The page itself is always revalidated: it names the hashed assets of its build, and the nix store's 1970 mtimes
/// otherwise let a browser keep an old page (and the old app) for good after an update. Vite's assets/ are named by
/// their content hash, so a browser keeps those for good without asking again (a new build names new files).
async fn revalidate_html(
    uri: axum::http::Uri,
    mut response: axum::response::Response,
) -> axum::response::Response {
    if response.status().is_success() && uri.path().contains("/assets/") {
        response.headers_mut().insert(
            axum::http::header::CACHE_CONTROL,
            axum::http::HeaderValue::from_static("public, max-age=31536000, immutable"),
        );
        return response;
    }
    let html = response
        .headers()
        .get(axum::http::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|v| v.starts_with("text/html"));
    if html {
        response.headers_mut().insert(
            axum::http::header::CACHE_CONTROL,
            axum::http::HeaderValue::from_static("no-cache"),
        );
    }
    response
}

#[tokio::main]
async fn main() -> Result<()> {
    // zenoh's own log: errors by default, RUST_LOG=zenoh=debug to see its links come and go
    zenoh::init_log_from_env_or("error");
    let args = Args::parse();
    if args.openapi_json {
        println!("{}", serde_json::to_string_pretty(&api::openapi())?);
        return Ok(());
    }
    // always resolved, even when a folder was given: it's what the recorder panel shows as the shared one
    let record_dir = args.record_dir.clone().unwrap_or(default_record_dir().await);
    let frontend = args
        .frontend
        .clone()
        .unwrap_or_else(|| PathBuf::from("frontend/dist"));
    eprintln!(
        "controller: page {}, recordings {}",
        frontend.display(),
        record_dir.display()
    );
    let settings = Arc::new(settings::Settings::load(settings_file()));
    let state = Arc::new(recorder::State::with_settings(
        record_dir,
        dimos_app::field(|app| app.zenoh_connect.as_ref()).unwrap_or_default(),
        settings.clone(),
    ));
    let annotations: Arc<annotations::Annotations> = Arc::default();
    let app_info = dimos_app::get();
    let relay = app_info.and_then(|app| Some((app.desktop_url.clone()?, app.name.clone()?)));
    frontend::spawn(
        &annotations.events,
        state.clone(),
        app_info.and_then(|app| app.zenoh_prefix.clone()),
        relay,
    );
    host::spawn();
    action_buttons::load(app_data().map(|data| data.join("action_buttons.json")));
    let api = api::Api {
        recorder: state.clone(),
        annotations: annotations.clone(),
        settings,
        drive: Arc::default(),
        manipulation: Arc::new(manipulation::Manipulation::new(state.clone())),
        desktop_url: Arc::new(dimos_app::field(|app| app.desktop_url.as_ref()).unwrap_or_default()),
        snapshots: Arc::new(dimos_app::data_dir().join("snapshots")),
    };
    let app = api::routes()
        .router
        .with_state(api)
        // the page's own files only, compressed: its JS is MBs, most of the load time over a robot's Wi-Fi or a phone's
        // tailnet link (the API's event streams and recording downloads stay as they are)
        .fallback_service(tower_http::compression::Compression::new(
            tower_http::services::ServeDir::new(&frontend).fallback(
                tower_http::services::ServeFile::new(frontend.join("index.html")),
            ),
        ))
        .layer(axum::middleware::map_response(revalidate_html));
    // Desktop stops an app server with SIGTERM to its process group
    let shutdown = async {
        let mut terminate =
            tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
                .expect("SIGTERM handler");
        tokio::select! {
            _ = tokio::signal::ctrl_c() => {}
            _ = terminate.recv() => {}
        }
    };
    if let Some(port) = args.port {
        let listener = tokio::net::TcpListener::bind(("127.0.0.1", port))
            .await
            .with_context(|| format!("bind :{port}"))?;
        eprintln!("controller: http://127.0.0.1:{port}/");
        axum::serve(listener, app)
            .with_graceful_shutdown(shutdown)
            .await?;
    } else {
        let socket = dimos_app::field(|app| app.socket.as_ref())
            .map(PathBuf::from)
            .context("DIMOS_APP's socket (or --port) is required")?;
        let _ = std::fs::remove_file(&socket);
        let listener = tokio::net::UnixListener::bind(&socket)
            .with_context(|| format!("bind {}", socket.display()))?;
        axum::serve(listener, app)
            .with_graceful_shutdown(shutdown)
            .await?;
    }
    // a recording in progress is closed cleanly so the file has its summary
    state.stop().await.ok();
    Ok(())
}
