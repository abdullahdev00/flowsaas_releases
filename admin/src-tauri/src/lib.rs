mod printer;
mod serial_printer;
mod caller_server;
mod mongo_service;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_updater::Builder::new().build())
    .plugin(tauri_plugin_process::init())
    .manage(mongo_service::MongoState::default())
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
      serial_printer::get_serial_ports,
      serial_printer::print_serial,
      caller_server::get_local_ips,
      mongo_service::mongo_connect,
      mongo_service::mongo_find,
      mongo_service::mongo_insert_one,
      mongo_service::mongo_update_one,
      mongo_service::mongo_delete_one,
    ])

    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
