// src/handlers/websocket.rs
//! `/ws/game/{id}?token=JWT`. One room per game id, held in memory while any socket is
//! connected and rebuilt from the stored move list on the next connect. The server owns the
//! position: every move is validated with shakmaty before it is broadcast or persisted.
use actix::{Actor, ActorContext, AsyncContext, Handler, Message, Recipient, StreamHandler};
use actix_web::{get, web, Error, HttpRequest, HttpResponse};
use actix_web_actors::ws;
use log::{error, warn};
use serde::Deserialize;
use shakmaty::fen::Fen;
use shakmaty::uci::UciMove;
use shakmaty::{Chess, Color, EnPassantMode, Outcome, Position};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;

use crate::db::mongodb::DbConnection;
use crate::models::game_session::{GameSession, GameStatus};
use crate::models::protocol::{ClientMessage, ServerMessage};
use crate::models::user::decode_token;

static NEXT_SESSION_ID: AtomicU64 = AtomicU64::new(1);

#[derive(Message)]
#[rtype(result = "()")]
pub struct Outbound(String);

struct Seat {
    addr: Recipient<Outbound>,
    color: Option<Color>,
}

pub struct Room {
    position: Chess,
    moves: Vec<String>,
    status: GameStatus,
    result: Option<String>,
    sessions: HashMap<u64, Seat>,
}

#[derive(Default)]
pub struct Rooms(Mutex<HashMap<String, Room>>);

fn fen_of(position: &Chess) -> String {
    Fen::from_position(position, EnPassantMode::Legal).to_string()
}

fn result_of(position: &Chess) -> Option<String> {
    match position.outcome() {
        Outcome::Known(known) => Some(known.to_string()),
        Outcome::Unknown => None,
    }
}

fn color_name(color: Color) -> &'static str {
    match color {
        Color::White => "white",
        Color::Black => "black",
    }
}

impl Room {
    fn from_session(game: &GameSession) -> Self {
        let mut position = Chess::default();
        let mut moves = Vec::with_capacity(game.moves.len());
        for uci in &game.moves {
            let played = uci
                .parse::<UciMove>()
                .ok()
                .and_then(|m| m.to_move(&position).ok())
                .and_then(|m| position.clone().play(m).ok());
            match played {
                Some(next) => {
                    position = next;
                    moves.push(uci.clone());
                }
                None => {
                    warn!("Stored move {} is illegal; truncating history", uci);
                    break;
                }
            }
        }
        Self {
            position,
            moves,
            status: game.status,
            result: game.result.clone(),
            sessions: HashMap::new(),
        }
    }

    fn is_seated(&self, color: Color) -> bool {
        self.sessions.values().any(|seat| seat.color == Some(color))
    }

    fn state_for(&self, game_id: &str, color: Option<Color>) -> ServerMessage {
        ServerMessage::State {
            game_id: game_id.to_string(),
            fen: fen_of(&self.position),
            moves: self.moves.clone(),
            status: self.status,
            result: self.result.clone(),
            color: color.map(color_name),
            white_connected: self.is_seated(Color::White),
            black_connected: self.is_seated(Color::Black),
        }
    }

    fn broadcast_state(&self, game_id: &str) {
        for seat in self.sessions.values() {
            send(&seat.addr, &self.state_for(game_id, seat.color));
        }
    }

    fn broadcast(&self, message: &ServerMessage) {
        for seat in self.sessions.values() {
            send(&seat.addr, message);
        }
    }

    /// Validate and play `uci` for `color`. Returns the accepted move message.
    fn apply(&mut self, color: Option<Color>, uci: &str) -> Result<ServerMessage, String> {
        let Some(color) = color else {
            return Err("Spectators cannot move".into());
        };
        if self.status != GameStatus::InProgress {
            return Err(match self.status {
                GameStatus::Waiting => "Waiting for an opponent".into(),
                _ => "Game is over".into(),
            });
        }
        if self.position.turn() != color {
            return Err("Not your turn".into());
        }
        let parsed: UciMove = uci.parse().map_err(|_| format!("Invalid UCI: {}", uci))?;
        let chess_move = parsed
            .to_move(&self.position)
            .map_err(|_| format!("Illegal move: {}", uci))?;
        self.position = self
            .position
            .clone()
            .play(chess_move)
            .map_err(|_| format!("Illegal move: {}", uci))?;
        self.moves.push(uci.to_string());
        self.result = result_of(&self.position);
        if self.result.is_some() {
            self.status = GameStatus::Completed;
        }
        Ok(ServerMessage::Move {
            uci: uci.to_string(),
            fen: fen_of(&self.position),
            result: self.result.clone(),
        })
    }
}

fn send(addr: &Recipient<Outbound>, message: &ServerMessage) {
    match serde_json::to_string(message) {
        Ok(text) => addr.do_send(Outbound(text)),
        Err(err) => error!("Failed to encode server message: {}", err),
    }
}

pub struct GameWebSocket {
    session_id: u64,
    game_id: String,
    color: Option<Color>,
    game: GameSession,
    rooms: web::Data<Rooms>,
    db: web::Data<DbConnection>,
}

impl Actor for GameWebSocket {
    type Context = ws::WebsocketContext<Self>;

    fn started(&mut self, ctx: &mut Self::Context) {
        let mut rooms = self.rooms.0.lock().unwrap();
        let room = rooms
            .entry(self.game_id.clone())
            .or_insert_with(|| Room::from_session(&self.game));
        // A second seat filled since the room was built (REST join or WS auto-join).
        if room.status == GameStatus::Waiting && self.game.black_player.is_some() {
            room.status = GameStatus::InProgress;
        }
        room.sessions.insert(
            self.session_id,
            Seat {
                addr: ctx.address().recipient(),
                color: self.color,
            },
        );
        room.broadcast_state(&self.game_id);
    }

    fn stopped(&mut self, _ctx: &mut Self::Context) {
        let mut rooms = self.rooms.0.lock().unwrap();
        if let Some(room) = rooms.get_mut(&self.game_id) {
            room.sessions.remove(&self.session_id);
            if room.sessions.is_empty() {
                rooms.remove(&self.game_id);
            } else {
                room.broadcast_state(&self.game_id);
            }
        }
    }
}

impl Handler<Outbound> for GameWebSocket {
    type Result = ();

    fn handle(&mut self, msg: Outbound, ctx: &mut Self::Context) {
        ctx.text(msg.0);
    }
}

impl GameWebSocket {
    fn handle_client(&mut self, message: ClientMessage, ctx: &mut ws::WebsocketContext<Self>) {
        let ClientMessage::Move { uci } = message;
        let mut rooms = self.rooms.0.lock().unwrap();
        let Some(room) = rooms.get_mut(&self.game_id) else {
            return;
        };
        match room.apply(self.color, &uci) {
            Ok(accepted) => {
                room.broadcast(&accepted);
                let db = self.db.clone();
                let game_id = self.game_id.clone();
                let moves = room.moves.clone();
                let fen = fen_of(&room.position);
                let status = room.status;
                let result = room.result.clone();
                actix::spawn(async move {
                    if let Err(err) = db.record_move(&game_id, moves, fen, status, result).await {
                        error!("Failed to persist move for game {}: {}", game_id, err);
                    }
                });
            }
            Err(message) => {
                let reply = ServerMessage::Error {
                    message,
                    fen: fen_of(&room.position),
                };
                if let Ok(text) = serde_json::to_string(&reply) {
                    ctx.text(text);
                }
            }
        }
    }
}

impl StreamHandler<Result<ws::Message, ws::ProtocolError>> for GameWebSocket {
    fn handle(&mut self, msg: Result<ws::Message, ws::ProtocolError>, ctx: &mut Self::Context) {
        match msg {
            Ok(ws::Message::Text(text)) => match serde_json::from_str::<ClientMessage>(&text) {
                Ok(message) => self.handle_client(message, ctx),
                Err(err) => warn!("Ignoring malformed client message: {}", err),
            },
            Ok(ws::Message::Ping(msg)) => ctx.pong(&msg),
            Ok(ws::Message::Close(reason)) => {
                ctx.close(reason);
                ctx.stop();
            }
            Err(_) => ctx.stop(),
            _ => (),
        }
    }
}

#[derive(Deserialize)]
pub struct WsQuery {
    token: Option<String>,
}

#[get("/ws/game/{game_id}")]
pub async fn game_ws(
    req: HttpRequest,
    stream: web::Payload,
    path: web::Path<String>,
    query: web::Query<WsQuery>,
    rooms: web::Data<Rooms>,
    db: web::Data<DbConnection>,
) -> Result<HttpResponse, Error> {
    let claims = query
        .token
        .as_deref()
        .and_then(decode_token)
        .ok_or_else(|| actix_web::error::ErrorUnauthorized("Invalid token"))?;
    let player_id = claims.sub;
    let game_id = path.into_inner();

    let mut game = db
        .find_game(&game_id)
        .await
        .map_err(|_| actix_web::error::ErrorNotFound("Game not found"))?;

    // Anyone opening the link of a waiting game takes the black seat.
    if game.black_player.is_none() && game.white_player != player_id {
        game = db
            .join_game(&game_id, player_id.clone())
            .await
            .map_err(|_| actix_web::error::ErrorConflict("Could not join game"))?;
    }

    let color = if game.white_player == player_id {
        Some(Color::White)
    } else if game.black_player.as_deref() == Some(player_id.as_str()) {
        Some(Color::Black)
    } else {
        None
    };

    let actor = GameWebSocket {
        session_id: NEXT_SESSION_ID.fetch_add(1, Ordering::Relaxed),
        game_id,
        color,
        game,
        rooms,
        db,
    };
    ws::start(actor, &req, stream)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn room(status: GameStatus) -> Room {
        let mut game = GameSession::new("white".into());
        game.status = status;
        Room::from_session(&game)
    }

    #[test]
    fn accepts_legal_move_and_updates_fen() {
        let mut room = room(GameStatus::InProgress);
        let msg = room.apply(Some(Color::White), "e2e4").unwrap();
        match msg {
            ServerMessage::Move { fen, result, .. } => {
                assert_eq!(fen, "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1");
                assert!(result.is_none());
            }
            _ => panic!("expected move"),
        }
        assert_eq!(room.moves, vec!["e2e4"]);
    }

    #[test]
    fn rejects_wrong_turn_illegal_and_spectator() {
        let mut room = room(GameStatus::InProgress);
        assert!(room.apply(Some(Color::Black), "e7e5").is_err());
        assert!(room.apply(Some(Color::White), "e2e5").is_err());
        assert!(room.apply(None, "e2e4").is_err());
        assert!(room.apply(Some(Color::White), "garbage").is_err());
        assert!(room.moves.is_empty());
    }

    #[test]
    fn rejects_moves_while_waiting() {
        let mut room = room(GameStatus::Waiting);
        assert!(room.apply(Some(Color::White), "e2e4").is_err());
    }

    #[test]
    fn detects_mate_and_completes() {
        let mut room = room(GameStatus::InProgress);
        for (color, uci) in [
            (Color::White, "f2f3"),
            (Color::Black, "e7e5"),
            (Color::White, "g2g4"),
        ] {
            room.apply(Some(color), uci).unwrap();
        }
        let msg = room.apply(Some(Color::Black), "d8h4").unwrap();
        match msg {
            ServerMessage::Move { result, .. } => assert_eq!(result.as_deref(), Some("0-1")),
            _ => panic!("expected move"),
        }
        assert_eq!(room.status, GameStatus::Completed);
        assert!(room.apply(Some(Color::White), "a2a3").is_err());
    }

    #[test]
    fn replays_stored_history_and_truncates_illegal_tail() {
        let mut game = GameSession::new("white".into());
        game.moves = vec!["e2e4".into(), "e7e5".into(), "e4e5".into()];
        let room = Room::from_session(&game);
        assert_eq!(room.moves, vec!["e2e4", "e7e5"]);
        assert_eq!(room.position.turn(), Color::White);
    }

    #[test]
    fn promotion_uci_round_trips() {
        let mut game = GameSession::new("white".into());
        game.status = GameStatus::InProgress;
        let mut room = Room::from_session(&game);
        room.position = "8/P6k/8/8/8/8/8/K7 w - - 0 1"
            .parse::<Fen>()
            .unwrap()
            .into_position(shakmaty::CastlingMode::Standard)
            .unwrap();
        room.apply(Some(Color::White), "a7a8q").unwrap();
        assert!(fen_of(&room.position).starts_with("Q7/7k/"));
    }
}
