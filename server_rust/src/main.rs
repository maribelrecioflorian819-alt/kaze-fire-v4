use futures_util::{SinkExt, StreamExt};
use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::mpsc;
use tokio_tungstenite::tungstenite::Message;

type Tx = mpsc::UnboundedSender<Message>;
type PeerMap = Arc<Mutex<HashMap<SocketAddr, Tx>>>;

#[tokio::main]
async fn main() {
    let addr = std::env::var("BIND_ADDR").unwrap_or_else(|_| "0.0.0.0:8080".to_string());
    let listener = TcpListener::bind(&addr).await.expect("Failed to bind");
    println!("🔥 KAZE FIRE v6.0.0 Rust Multiplayer Server listening on ws://{addr}");

    let peers: PeerMap = Arc::new(Mutex::new(HashMap::new()));

    while let Ok((stream, peer_addr)) = listener.accept().await {
        tokio::spawn(handle_connection(peers.clone(), stream, peer_addr));
    }
}

async fn handle_connection(peers: PeerMap, raw_stream: TcpStream, addr: SocketAddr) {
    let ws_stream = match tokio_tungstenite::accept_async(raw_stream).await {
        Ok(ws) => ws,
        Err(e) => {
            eprintln!("WebSocket handshake error from {addr}: {e}");
            return;
        }
    };

    println!("Player connected: {addr}");
    let (mut outgoing, mut incoming) = ws_stream.split();
    let (tx, mut rx) = mpsc::unbounded_channel();

    peers.lock().unwrap().insert(addr, tx);

    let forward_task = tokio::spawn(async move {
        while let Some(msg) = rx.recv().await {
            if outgoing.send(msg).await.is_err() {
                break;
            }
        }
    });

    while let Some(Ok(msg)) = incoming.next().await {
        if msg.is_text() || msg.is_binary() {
            let guard = peers.lock().unwrap();
            for (&peer_addr, tx) in guard.iter() {
                if peer_addr != addr {
                    let _ = tx.send(msg.clone());
                }
            }
        }
    }

    peers.lock().unwrap().remove(&addr);
    forward_task.abort();
    println!("Player disconnected: {addr}");
}
