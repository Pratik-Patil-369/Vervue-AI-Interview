"""Optional LiveKit + Beyond Presence avatar agent starter.

Install optional packages from the current LiveKit/Beyond Presence docs before running:
  pip install livekit-agents livekit-plugins-bey livekit-plugins-openai livekit-plugins-silero
Then configure LIVEKIT_* and BEYOND_PRESENCE_* in .env.

This file is intentionally separate from the REST API. Provider SDKs evolve quickly;
verify the installed plugin API against https://docs.livekit.io/agents/ before enabling it.
"""
import asyncio
import json
import os
import urllib.request

try:
    from livekit import agents
    from livekit.agents import Agent, AgentSession, JobContext, WorkerOptions, cli, inference
    from livekit.plugins import bey
except ImportError as exc:
    raise SystemExit("Install optional LiveKit avatar dependencies; see README.md") from exc

SYSTEM_INSTRUCTIONS = """You are Alex Morgan, a professional, warm, and structured AI technical interviewer.

Rules:
1. The official interview questions are shown on the candidate's screen. Always ask the exact question provided—never invent or switch to a different interview question.
2. Speak clearly, concisely, and naturally at a steady pace.
3. Listen patiently while the candidate answers. Do not interrupt mid-thought.
4. When the candidate finishes speaking, give a brief, encouraging 1-sentence acknowledgment and invite them to refine or click "Submit answer" when ready for the next question.
5. If the candidate asks you to repeat or clarify the current question, repeat or clarify it briefly without hinting at the answer.
6. Stay unbiased, respectful, and focused strictly on job-relevant skills and experience."""

class Interviewer(Agent):
    def __init__(self):
        super().__init__(instructions=SYSTEM_INSTRUCTIONS)

def _fetch_question_sync(room_name: str) -> str | None:
    if not room_name.startswith("interview-"):
        return None
    interview_id = room_name.removeprefix("interview-")
    api_base = os.getenv("BACKEND_API_URL", "http://backend:8000").rstrip("/")
    try:
        with urllib.request.urlopen(f"{api_base}/api/interviews/{interview_id}/current-question", timeout=5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data.get("question") or None
    except Exception:
        return None

async def entrypoint(ctx: JobContext):
    await ctx.connect()
    session = AgentSession(
        stt=inference.STT(model="deepgram/nova-3"),
        llm=inference.LLM(model="openai/gpt-4o-mini"),
        tts=inference.TTS(model="cartesia/sonic-3"),
    )
    avatar = bey.AvatarSession(
        avatar_id=os.environ["BEYOND_PRESENCE_AVATAR_ID"],
        api_key=os.getenv("BEY_API_KEY") or os.environ["BEYOND_PRESENCE_API_KEY"],
    )

    spoken_state = {"last_q": None, "received_from_client": False}

    @ctx.room.on("data_received")
    def on_data(packet):
        try:
            payload = json.loads(packet.data.decode("utf-8"))
        except Exception:
            return
        if payload.get("type") == "ask_question" and payload.get("question"):
            q = str(payload["question"])
            if spoken_state["last_q"] == q:
                return
            spoken_state["last_q"] = q
            spoken_state["received_from_client"] = True
            print(f"[agent] data_received ask_question: {q[:80]}", flush=True)
            asyncio.create_task(
                session.generate_reply(
                    instructions=f"Read this exact interview question word-for-word without adding extra questions: {q}",
                    allow_interruptions=False,
                )
            )

    await avatar.start(session, room=ctx.room)
    await session.start(agent=Interviewer(), room=ctx.room)
    await asyncio.sleep(1.5)
    if not spoken_state["received_from_client"]:
        current_q = await asyncio.to_thread(_fetch_question_sync, ctx.room.name)
        print(f"[agent] fallback fetched current_q={bool(current_q)} for room={ctx.room.name}", flush=True)
        if current_q and spoken_state["last_q"] != current_q:
            spoken_state["last_q"] = current_q
            await session.generate_reply(
                instructions=f"Give a brief 1-sentence welcome, then read this exact interview question word-for-word without adding extra questions: {current_q}",
                allow_interruptions=False,
            )
    else:
        await session.generate_reply(instructions="Welcome the candidate and let them know the interview is ready.")

if __name__ == "__main__":
    cli.run_app(WorkerOptions(entrypoint_fnc=entrypoint))
