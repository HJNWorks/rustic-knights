use actix_web::{web, App, HttpResponse, HttpServer, middleware::Logger};
use actix_cors::Cors;
use std::env;
use log::info;

mod db;
mod models;
mod handlers;

use handlers::auth;
use handlers::game;
use handlers::middleware::JwtMiddleware;
use handlers::websocket::{self, Rooms};

async fn health() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({ "status": "ok" }))
}

async fn open_database() -> db::mongodb::DbConnection {
    match env::var("MONGODB_URI") {
        Ok(uri) if !uri.trim().is_empty() => match db::mongodb::connect().await {
            Ok(conn) => {
                info!("Connected to MongoDB");
                conn
            }
            Err(err) => {
                log::warn!("MongoDB connection failed ({}). Using in-memory store.", err);
                db::mongodb::create_in_memory_db()
            }
        },
        _ => {
            info!("MONGODB_URI unset. Using in-memory store.");
            db::mongodb::create_in_memory_db()
        }
    }
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    dotenv::dotenv().ok();
    env_logger::init_from_env(env_logger::Env::new().default_filter_or("info"));

    let host = env::var("HOST").unwrap_or_else(|_| "127.0.0.1".to_string());
    let port = env::var("PORT").unwrap_or_else(|_| "8080".to_string());
    let server_url = format!("{}:{}", host, port);
    let db_conn = web::Data::new(open_database().await);
    let rooms = web::Data::new(Rooms::default());

    info!("Starting server at: {}", server_url);

    HttpServer::new(move || {
        let cors = Cors::default()
            .allow_any_origin()
            .allow_any_method()
            .allow_any_header()
            .supports_credentials()
            .max_age(3600);

        App::new()
            .wrap(JwtMiddleware)
            .wrap(Logger::default())
            .wrap(cors)
            .app_data(db_conn.clone())
            .app_data(rooms.clone())
            .route("/health", web::get().to(health))
            .service(auth::login)
            .service(auth::register)
            .service(auth::guest_login)
            .service(game::create_game)
            .service(game::join_game)
            .service(websocket::game_ws)
    })
    .bind(server_url)?
    .run()
    .await
}
