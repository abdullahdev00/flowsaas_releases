mod printer;
mod caller_server;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_updater::Builder::new().build())
    .plugin(tauri_plugin_process::init())
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      caller_server::start_caller_id_server(app.handle().clone());
      Ok(())
    })
    .invoke_handler(tauri::generate_handler![
      printer::get_printers,
      printer::print_raw,
      printer::print_network,
      caller_server::get_local_ips,
    ])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
