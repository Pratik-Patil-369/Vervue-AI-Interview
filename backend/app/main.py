from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .database import Base, engine
from .routers import avatar, interviews

Base.metadata.create_all(bind=engine)
app = FastAPI(title="Vervue — AI Video Interviewer API", version="1.0.0")
origins = [x.strip() for x in settings.cors_origins.split(",") if x.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok", "service": "ai-video-interviewer"}


app.include_router(interviews.router)
app.include_router(avatar.router)
app.include_router(avatar.tts_router)
