use bson::{doc, Bson, Document};
use mongodb::{
    options::{ClientOptions, FindOptions, UpdateOptions},
    Client,
};
use std::sync::Arc;
use tauri::State;
use tokio::sync::Mutex;

pub struct MongoState {
    pub client: Arc<Mutex<Option<Client>>>,
    pub active_db: Arc<Mutex<String>>,
}

impl Default for MongoState {
    fn default() -> Self {
        Self {
            client: Arc::new(Mutex::new(None)),
            active_db: Arc::new(Mutex::new("techdine_local".to_string())),
        }
    }
}

pub fn bson_to_json(doc: &Document) -> serde_json::Value {
    let bson_val = Bson::Document(doc.clone());
    bson_val.into_relaxed_extjson()
}

pub async fn get_client_and_db(state: &MongoState) -> Result<(Client, String), String> {
    let client_guard = state.client.lock().await;
    let db_guard = state.active_db.lock().await;

    if let Some(client) = &*client_guard {
        Ok((client.clone(), db_guard.clone()))
    } else {
        drop(client_guard);
        drop(db_guard);
        let default_uri = "mongodb://127.0.0.1:27017".to_string();
        let _ = internal_connect(state, &default_uri, "techdine_local").await;

        let client_guard2 = state.client.lock().await;
        let db_guard2 = state.active_db.lock().await;
        if let Some(client) = &*client_guard2 {
            Ok((client.clone(), db_guard2.clone()))
        } else {
            Err("MongoDB is not connected".to_string())
        }
    }
}

pub async fn internal_connect(state: &MongoState, uri: &str, db_name: &str) -> Result<(), String> {
    let mut options = ClientOptions::parse(uri)
        .await
        .map_err(|e| format!("Failed to parse MongoDB URI: {}", e))?;
    options.connect_timeout = Some(std::time::Duration::from_secs(5));
    options.server_selection_timeout = Some(std::time::Duration::from_secs(5));

    let client = Client::with_options(options)
        .map_err(|e| format!("Failed to create MongoDB client: {}", e))?;

    let mut chosen_db = if db_name.is_empty() { "techdine_local" } else { db_name }.to_string();
    if chosen_db == "techdine_local" || chosen_db == "hafizsons" {
        if let Ok(dbs) = client.list_database_names(None, None).await {
            if dbs.contains(&"techdine_local".to_string()) {
                chosen_db = "techdine_local".to_string();
            } else if dbs.contains(&"hafizsons".to_string()) {
                chosen_db = "hafizsons".to_string();
            } else {
                chosen_db = "techdine_local".to_string();
            }
        }
    }

    let mut client_guard = state.client.lock().await;
    let mut db_guard = state.active_db.lock().await;

    *client_guard = Some(client);
    *db_guard = chosen_db;

    Ok(())
}

#[tauri::command]
pub async fn mongo_connect(
    state: State<'_, MongoState>,
    uri: Option<String>,
    database: Option<String>,
) -> Result<serde_json::Value, String> {
    let target_uri = uri.unwrap_or_else(|| "mongodb://127.0.0.1:27017".to_string());
    let target_db = database.unwrap_or_else(|| "techdine_local".to_string());

    internal_connect(&state, &target_uri, &target_db).await?;

    Ok(serde_json::json!({
        "success": true,
        "message": format!("Connected to MongoDB at {} ({})", target_uri, target_db)
    }))
}

#[tauri::command]
pub async fn mongo_find(
    state: State<'_, MongoState>,
    collection_name: String,
    filter_json: Option<String>,
    limit: Option<i64>,
) -> Result<Vec<serde_json::Value>, String> {
    let (client, db_name) = get_client_and_db(&state).await?;
    let db = client.database(&db_name);
    let collection = db.collection::<Document>(&collection_name);

    let filter_doc = if let Some(fj) = filter_json {
        if !fj.trim().is_empty() {
            serde_json::from_str::<Document>(&fj).unwrap_or_default()
        } else {
            Document::new()
        }
    } else {
        Document::new()
    };

    let find_options = FindOptions::builder().limit(limit).build();

    let mut cursor = collection
        .find(filter_doc, find_options)
        .await
        .map_err(|e| format!("MongoDB find error: {}", e))?;

    let mut results = Vec::new();
    while let Ok(true) = cursor.advance().await {
        if let Ok(doc) = cursor.deserialize_current() {
            results.push(bson_to_json(&doc));
        }
    }

    Ok(results)
}

#[tauri::command]
pub async fn mongo_insert_one(
    state: State<'_, MongoState>,
    collection_name: String,
    doc_json: String,
) -> Result<serde_json::Value, String> {
    let (client, db_name) = get_client_and_db(&state).await?;
    let db = client.database(&db_name);
    let collection = db.collection::<Document>(&collection_name);

    let doc: Document = serde_json::from_str(&doc_json)
        .map_err(|e| format!("Invalid JSON document: {}", e))?;

    let res = collection
        .insert_one(doc, None)
        .await
        .map_err(|e| format!("MongoDB insert error: {}", e))?;

    Ok(serde_json::json!({
        "success": true,
        "insertedId": format!("{:?}", res.inserted_id)
    }))
}

#[tauri::command]
pub async fn mongo_update_one(
    state: State<'_, MongoState>,
    collection_name: String,
    filter_json: String,
    update_json: String,
    upsert: Option<bool>,
) -> Result<serde_json::Value, String> {
    let (client, db_name) = get_client_and_db(&state).await?;
    let db = client.database(&db_name);
    let collection = db.collection::<Document>(&collection_name);

    let filter_doc: Document = serde_json::from_str(&filter_json)
        .map_err(|e| format!("Invalid filter JSON: {}", e))?;

    let mut update_doc: Document = serde_json::from_str(&update_json)
        .map_err(|e| format!("Invalid update JSON: {}", e))?;

    if !update_doc.keys().any(|k| k.starts_with('$')) {
        update_doc = doc! { "$set": update_doc };
    }

    let update_options = UpdateOptions::builder()
        .upsert(upsert)
        .build();

    let res = collection
        .update_one(filter_doc, update_doc, update_options)
        .await
        .map_err(|e| format!("MongoDB update error: {}", e))?;

    Ok(serde_json::json!({
        "success": true,
        "matchedCount": res.matched_count,
        "modifiedCount": res.modified_count,
        "upsertedId": res.upserted_id.map(|id| format!("{:?}", id))
    }))
}

#[tauri::command]
pub async fn mongo_delete_one(
    state: State<'_, MongoState>,
    collection_name: String,
    filter_json: String,
) -> Result<serde_json::Value, String> {
    let (client, db_name) = get_client_and_db(&state).await?;
    let db = client.database(&db_name);
    let collection = db.collection::<Document>(&collection_name);

    let filter_doc: Document = serde_json::from_str(&filter_json)
        .map_err(|e| format!("Invalid filter JSON: {}", e))?;

    let res = collection
        .delete_one(filter_doc, None)
        .await
        .map_err(|e| format!("MongoDB delete error: {}", e))?;

    Ok(serde_json::json!({
        "success": true,
        "deletedCount": res.deleted_count
    }))
}
