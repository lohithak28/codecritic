#app/notify.py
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

    async def connect(self, session_id: str, websocket: WebSocket, user_id: int):
        await websocket.accept()
        self.active_connections.setdefault(session_id, []).append(websocket)
        self.session_users.setdefault(session_id, {})[user_id] = websocket
        # Notify others about new user
        await self.broadcast(session_id, {"type": "user_joined", "user_id": user_id})

    def disconnect(self, session_id: str, websocket: WebSocket, user_id: int):
        conns = self.active_connections.get(session_id, [])
        if websocket in conns:
            conns.remove(websocket)
        users = self.session_users.get(session_id, {})
        if user_id in users:
            del users[user_id]

    async def send_to_session(self, session_id: str, message: dict):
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

    async def broadcast(self, session_id: str, message: dict):
        """Broadcast a message to all participants in a session"""
        await self.send_to_session(session_id, message)

manager = ConnectionManager()