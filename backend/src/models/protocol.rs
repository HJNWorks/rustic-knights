// src/models/protocol.rs
//! WebSocket messages for `/ws/game/{id}`. Mirrored in `frontend/src/types/protocol.ts`.
use serde::{Deserialize, Serialize};
use crate::models::game_session::GameStatus;

#[derive(Deserialize, Debug)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ClientMessage {
    Move { uci: String },
}

#[derive(Serialize, Debug, Clone)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ServerMessage {
    /// Full snapshot. Sent on connect and whenever someone joins or leaves.
    State {
        game_id: String,
        fen: String,
        moves: Vec<String>,
        status: GameStatus,
        result: Option<String>,
        /// Seat of the receiving socket; `None` for spectators.
        color: Option<&'static str>,
        white_connected: bool,
        black_connected: bool,
    },
    /// A move the server accepted. Broadcast to every socket in the room.
    Move {
        uci: String,
        fen: String,
        result: Option<String>,
    },
    /// The sender's move was rejected. `fen` is the authoritative position to resync to.
    Error { message: String, fen: String },
}
