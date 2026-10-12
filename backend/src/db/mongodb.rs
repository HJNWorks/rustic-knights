use mongodb::{
    bson::{doc, oid::ObjectId},
    options::{ClientOptions, IndexOptions},
    Client, Collection, Database, IndexModel,
};
use crate::models::user::User;
use crate::models::game_session::{GameSession, GameStatus};
use std::env;
use std::sync::{Arc, Mutex};
use log::info;
use bcrypt::DEFAULT_COST;
use std::collections::HashMap;
use std::fmt;

#[derive(Debug)]
pub struct AppDbError(pub String);

impl fmt::Display for AppDbError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.0)
    }
}

impl std::error::Error for AppDbError {}

fn custom_err(msg: impl Into<String>) -> mongodb::error::Error {
    mongodb::error::Error::custom(AppDbError(msg.into()))
}

struct InMemoryStorage {
    users: HashMap<String, User>,
    games: HashMap<String, GameSession>,
    user_counter: i64,
    game_counter: i64,
}

#[derive(Clone)]
pub struct DbConnection {
    db: Option<Database>,
    in_memory: Option<Arc<Mutex<InMemoryStorage>>>,
}

impl DbConnection {
    pub fn new(db: Database) -> Self {
        Self { 
            db: Some(db),
            in_memory: None
        }
    }

    pub fn new_in_memory() -> Self {
        Self {
            db: None,
            in_memory: Some(Arc::new(Mutex::new(InMemoryStorage {
                users: HashMap::new(),
                games: HashMap::new(),
                user_counter: 0,
                game_counter: 0,
            })))
        }
    }

    pub fn users_collection(&self) -> Collection<User> {
        self.db.as_ref().unwrap().collection("users")
    }

    pub fn games_collection(&self) -> Collection<GameSession> {
        self.db.as_ref().unwrap().collection("games")
    }

    // User methods
    pub async fn find_user(&self, username: &str) -> Result<User, mongodb::error::Error> {
        if let Some(db) = &self.db {
            let collection = db.collection("users");
            match collection.find_one(doc! { "username": username }, None).await? {
                Some(user) => Ok(user),
                None => Err(custom_err("User not found"))
            }
        } else if let Some(in_memory) = &self.in_memory {
            let storage = in_memory.lock().unwrap();
            match storage.users.get(username) {
                Some(user) => Ok(user.clone()),
                None => Err(custom_err("User not found"))
            }
        } else {
            Err(custom_err("No database connection available"))
        }
    }

    pub async fn find_user_by_id(&self, id: &ObjectId) -> Result<User, mongodb::error::Error> {
        if let Some(db) = &self.db {
            let collection = db.collection("users");
            match collection.find_one(doc! { "_id": id }, None).await? {
                Some(user) => Ok(user),
                None => Err(custom_err("User not found"))
            }
        } else if let Some(in_memory) = &self.in_memory {
            let storage = in_memory.lock().unwrap();
            match storage.users.values().find(|user| user.id.as_ref() == Some(id)) {
                Some(user) => Ok(user.clone()),
                None => Err(custom_err("User not found")),
            }
        } else {
            Err(custom_err("No database connection available"))
        }
    }

    pub async fn create_user(&self, mut user: User) -> Result<User, mongodb::error::Error> {
        if user.password_hash.is_empty() {
            return Err(custom_err("Empty password"));
        }

        if let Some(db) = &self.db {
            let collection: Collection<User> = db.collection("users");
            if collection
                .find_one(doc! { "username": &user.username }, None)
                .await?
                .is_some()
            {
                return Err(custom_err("Username already exists"));
            }

            let hashed_password = bcrypt::hash(&user.password_hash, DEFAULT_COST)
                .map_err(|e| custom_err(format!("Failed to hash password: {}", e)))?;
            user.password_hash = hashed_password;
            user.id = Some(ObjectId::new());
            collection.insert_one(&user, None).await?;
            Ok(user)
        } else if let Some(in_memory) = &self.in_memory {
            {
                let storage = in_memory.lock().unwrap();
                if storage.users.contains_key(&user.username) {
                    return Err(custom_err("Username already exists"));
                }
            }

            let hashed_password = bcrypt::hash(&user.password_hash, DEFAULT_COST)
                .map_err(|e| custom_err(format!("Failed to hash password: {}", e)))?;
            user.password_hash = hashed_password;

            let mut storage = in_memory.lock().unwrap();
            if storage.users.contains_key(&user.username) {
                return Err(custom_err("Username already exists"));
            }

            storage.user_counter += 1;
            let id = ObjectId::new();
            user.id = Some(id);

            storage.users.insert(user.username.clone(), user.clone());
            Ok(user)
        } else {
            Err(custom_err("No database connection available"))
        }
    }

    pub async fn create_guest_user(&self) -> Result<User, mongodb::error::Error> {
        let uuid = uuid::Uuid::new_v4().to_string();
        let guest_name = format!("guest_{}", uuid.split('-').next().unwrap_or("user"));

        let guest_user = User {
            id: None,
            username: guest_name,
            password_hash: "guest".to_string(),
            email: format!("{}@guest.rustic-knights.com", uuid),
            rating: 1000,
            is_guest: true,
        };

        self.create_user(guest_user).await
    }

    // Game methods
    pub async fn create_game(&self, game: GameSession) -> Result<String, mongodb::error::Error> {
        if let Some(db) = &self.db {
            let collection: Collection<GameSession> = db.collection("games");
            let result = collection.insert_one(&game, None).await?;
            
            // Get the _id from the result and convert to string
            let id = result.inserted_id.as_object_id()
                .ok_or_else(|| custom_err("Failed to get ObjectId from insert result"))?;
                
            Ok(id.to_hex())
        } else if let Some(in_memory) = &self.in_memory {
            let mut storage = in_memory.lock().unwrap();
            
            storage.game_counter += 1;
            let mut game_mut = game;
            let id = ObjectId::new();
            game_mut.id = Some(id.clone());
            let id_str = id.to_hex();
            
            storage.games.insert(id_str.clone(), game_mut);
            Ok(id_str)
        } else {
            Err(custom_err("No database connection available"))
        }
    }

    pub async fn find_game(&self, game_id: &str) -> Result<GameSession, mongodb::error::Error> {
        if let Some(db) = &self.db {
            let object_id = ObjectId::parse_str(game_id)
                .map_err(|e| custom_err(format!("Invalid game ID: {}", e)))?;
            let collection: Collection<GameSession> = db.collection("games");
            match collection.find_one(doc! { "_id": object_id }, None).await? {
                Some(game) => Ok(game),
                None => Err(custom_err("Game not found")),
            }
        } else if let Some(in_memory) = &self.in_memory {
            let storage = in_memory.lock().unwrap();
            match storage.games.get(game_id) {
                Some(game) => Ok(game.clone()),
                None => Err(custom_err("Game not found")),
            }
        } else {
            Err(custom_err("No database connection available"))
        }
    }

    /// Persist the move list, derived FEN, status and result after the server accepted a move.
    pub async fn record_move(
        &self,
        game_id: &str,
        moves: Vec<String>,
        fen: String,
        status: GameStatus,
        result: Option<String>,
    ) -> Result<(), mongodb::error::Error> {
        if let Some(db) = &self.db {
            let object_id = ObjectId::parse_str(game_id)
                .map_err(|e| custom_err(format!("Invalid game ID: {}", e)))?;
            let collection: Collection<GameSession> = db.collection("games");
            let status = mongodb::bson::to_bson(&status)
                .map_err(|e| custom_err(format!("Failed to encode status: {}", e)))?;
            collection
                .update_one(
                    doc! { "_id": object_id },
                    doc! { "$set": { "moves": moves, "fen": fen, "status": status, "result": result } },
                    None,
                )
                .await?;
            Ok(())
        } else if let Some(in_memory) = &self.in_memory {
            let mut storage = in_memory.lock().unwrap();
            let game = storage
                .games
                .get_mut(game_id)
                .ok_or_else(|| custom_err("Game not found"))?;
            game.moves = moves;
            game.fen = fen;
            game.status = status;
            game.result = result;
            Ok(())
        } else {
            Err(custom_err("No database connection available"))
        }
    }

    pub async fn join_game(&self, game_id: &str, player_id: String) -> Result<GameSession, mongodb::error::Error> {
        if let Some(db) = &self.db {
            // Convert string id to ObjectId
            let object_id = ObjectId::parse_str(game_id)
                .map_err(|e| custom_err(format!("Invalid game ID: {}", e)))?;
            
            // Find the game
            let collection: Collection<GameSession> = db.collection("games");
            let mut game: GameSession = match collection.find_one(doc! { "_id": object_id }, None).await? {
                Some(game) => game,
                None => return Err(custom_err("Game not found"))
            };
            
            // Update the game with the new player
            if game.black_player.is_none() {
                game.black_player = Some(player_id);
                game.status = GameStatus::InProgress;
                
                // Update in database - use strings for status to make it serializable
                let status_str = match game.status {
                    GameStatus::Waiting => "Waiting",
                    GameStatus::InProgress => "InProgress",
                    GameStatus::Completed => "Completed",
                };
                
                collection.update_one(
                    doc! { "_id": object_id },
                    doc! { "$set": { "black_player": &game.black_player, "status": status_str } },
                    None
                ).await?;
                
                Ok(game)
            } else {
                Err(custom_err("Game is already full"))
            }
        } else if let Some(in_memory) = &self.in_memory {
            let mut storage = in_memory.lock().unwrap();
            
            // Find the game
            let game = match storage.games.get_mut(game_id) {
                Some(game) => game,
                None => return Err(custom_err("Game not found"))
            };
            
            // Update the game with the new player
            if game.black_player.is_none() {
                game.black_player = Some(player_id);
                game.status = GameStatus::InProgress;
                Ok(game.clone())
            } else {
                Err(custom_err("Game is already full"))
            }
        } else {
            Err(custom_err("No database connection available"))
        }
    }
}

pub async fn connect() -> Result<DbConnection, mongodb::error::Error> {
    // Load environment variables from .env file
    dotenv::dotenv().ok();
    
    let mongodb_uri = env::var("MONGODB_URI").unwrap_or_else(|_| "mongodb://localhost:27017".to_string());
    let database_name = env::var("DATABASE_NAME").unwrap_or_else(|_| "rustic_knights".to_string());
    
    info!("Connecting to MongoDB at: {}", mongodb_uri);
    
    let client_options = ClientOptions::parse(&mongodb_uri).await?;
    let client = Client::with_options(client_options)?;
    let db = client.database(&database_name);
    
    client.list_database_names(None, None).await?;
    info!("Successfully connected to MongoDB");

    let index_options = IndexOptions::builder().unique(true).build();
    let username_index = IndexModel::builder()
        .keys(doc! { "username": 1 })
        .options(index_options)
        .build();
    db.collection::<User>("users")
        .create_index(username_index, None)
        .await?;

    Ok(DbConnection::new(db))
}

pub fn create_in_memory_db() -> DbConnection {
    info!("Creating in-memory database");
    DbConnection::new_in_memory()
}
