# app/notify.py
from typing import Dict, List
from fastapi import WebSocket
import asyncio
import json

class ConnectionManager:
    def __init__(self):
        # session_id -> list of websockets
        self.active_connections: Dict[str, List[WebSocket]] = {}
        # session_id -> user_id -> websocket
        self.session_users: Dict[str, Dict[int, WebSocket]] = {}
        # user_id -> websocket (for personal messages)
        self.user_connections: Dict[int, WebSocket] = {}

    async def connect(self, session_id: str, websocket: WebSocket, user_id: int):
        await websocket.accept()
        self.active_connections.setdefault(session_id, []).append(websocket)
        self.session_users.setdefault(session_id, {})[user_id] = websocket
        
        # Also track user's personal connection
        if user_id:
            self.user_connections[user_id] = websocket
        
        # Notify others about new user
        await self.broadcast(session_id, {"type": "user_joined", "user_id": user_id})

    def disconnect(self, session_id: str, websocket: WebSocket, user_id: int):
        conns = self.active_connections.get(session_id, [])
        if websocket in conns:
            conns.remove(websocket)
        users = self.session_users.get(session_id, {})
        if user_id in users:
            del users[user_id]
        
        # Remove from personal connections
        if user_id in self.user_connections:
            del self.user_connections[user_id]

    async def send_to_session(self, session_id: str, message: dict):
        """Send message to all users in a specific session"""
        conns = self.active_connections.get(session_id, [])
        if not conns:
            return
        data = json.dumps(message)
        for ws in list(conns):
            try:
                await ws.send_text(data)
            except Exception:
                try:
                    await ws.close()
                except:
                    pass
                # Remove the failed socket from session
                for uid, socket in list(self.session_users.get(session_id, {}).items()):
                    if socket == ws:
                        self.disconnect(session_id, ws, uid)

    async def send_personal_message(self, message: dict, user_id: int):
        """Send message to a specific user (for notifications)"""
        websocket = self.user_connections.get(user_id)
        if websocket:
            try:
                await websocket.send_text(json.dumps(message))
            except Exception as e:
                print(f"Failed to send personal message to user {user_id}: {e}")
                # Remove failed connection
                if user_id in self.user_connections:
                    del self.user_connections[user_id]
        else:
            print(f"User {user_id} not connected via WebSocket")

    async def broadcast(self, session_id: str, message: dict):
        """Broadcast a message to all participants in a session"""
        await self.send_to_session(session_id, message)

manager = ConnectionManager()