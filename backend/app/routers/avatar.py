import io
import edge_tts
from fastapi import APIRouter, Form, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from ..config import settings

router = APIRouter(prefix="/api/livekit", tags=["avatar"])
tts_router = APIRouter(prefix="/api", tags=["tts"])


class TtsIn(BaseModel):
    text: str


@tts_router.post("/tts")
async def text_to_speech(payload: TtsIn):
    text = payload.text.strip()[:2000]
    if not text:
        raise HTTPException(400, "Text is required")
    buf = io.BytesIO()
    communicate = edge_tts.Communicate(text, "en-US-AndrewNeural")
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            buf.write(chunk["data"])
    buf.seek(0)
    return StreamingResponse(buf, media_type="audio/mpeg")


@router.post("/token")
def livekit_token(room_name: str = Form(...), participant_name: str = Form("candidate")):
    if not all([settings.livekit_url, settings.livekit_api_key, settings.livekit_api_secret]):
        raise HTTPException(503, "LiveKit is not configured. Add LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET.")
    try:
        from livekit import api as livekit_api
    except ImportError as exc:
        raise HTTPException(503, "LiveKit SDK is not installed; avatar streaming is unavailable.") from exc
    token = (
        livekit_api.AccessToken(settings.livekit_api_key, settings.livekit_api_secret)
        .with_identity(participant_name)
        .with_name(participant_name)
        .with_grants(livekit_api.VideoGrants(room_join=True, room=room_name, can_publish=True, can_subscribe=True))
        .to_jwt()
    )
    return {"server_url": settings.livekit_url, "participant_token": token, "room_name": room_name}
