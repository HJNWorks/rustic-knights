use actix_web::{post, web, Error, HttpMessage, HttpRequest, HttpResponse, Result};
use serde::Serialize;
use crate::models::game_session::GameSession;
use crate::models::user::Claims;
use crate::db::mongodb::DbConnection;
use log::error;

#[derive(Serialize)]
pub struct GameResponse {
    game_id: String,
    white_player: String,
    black_player: Option<String>,
}

fn map_db_err(err: mongodb::error::Error) -> Error {
    error!("Database error: {}", err);
    actix_web::error::ErrorInternalServerError("Database error occurred")
}

fn player_id_from_claims(req: &HttpRequest) -> Result<String, Error> {
    req.extensions()
        .get::<Claims>()
        .map(|claims| claims.sub.clone())
        .ok_or_else(|| actix_web::error::ErrorUnauthorized("Missing claims"))
}

#[post("/game/create")]
pub async fn create_game(
    req: HttpRequest,
    db: web::Data<DbConnection>,
) -> Result<HttpResponse, Error> {
    let player_id = player_id_from_claims(&req)?;
    let game = GameSession::new(player_id.clone());
    let game_id = db.create_game(game).await.map_err(map_db_err)?;

    Ok(HttpResponse::Created().json(GameResponse {
        game_id,
        white_player: player_id,
        black_player: None,
    }))
}

#[post("/game/{game_id}/join")]
pub async fn join_game(
    req: HttpRequest,
    db: web::Data<DbConnection>,
    game_id: web::Path<String>,
) -> Result<HttpResponse, Error> {
    let player_id = player_id_from_claims(&req)?;
    let game = db.join_game(&game_id, player_id).await.map_err(map_db_err)?;
    Ok(HttpResponse::Ok().json(game))
}
