// src/models/game_session.rs
use serde::{Deserialize, Serialize};
use mongodb::bson::oid::ObjectId;

pub const START_FEN: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

fn start_fen() -> String {
    START_FEN.to_string()
}

#[derive(Serialize, Deserialize, Clone)]
pub struct GameSession {
    #[serde(rename = "_id", skip_serializing_if = "Option::is_none")]
    pub id: Option<ObjectId>,
    pub white_player: String,
    pub black_player: Option<String>,
    /// UCI moves in play order. Authoritative history; `fen` is derived from it.
    pub moves: Vec<String>,
    #[serde(default = "start_fen")]
    pub fen: String,
    #[serde(default)]
    pub result: Option<String>,
    pub status: GameStatus,
}

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
pub enum GameStatus {
    Waiting,
    InProgress,
    Completed,
}

impl GameSession {
    pub fn new(player_id: String) -> Self {
        Self {
            id: None,
            white_player: player_id,
            black_player: None,
            moves: Vec::new(),
            fen: start_fen(),
            result: None,
            status: GameStatus::Waiting,
        }
    }
}
