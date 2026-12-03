import json
import httpx
from .config import settings

BASE_QUESTIONS = [
    "Could you briefly introduce yourself and explain why this role interests you?",
    "Tell me about a project that is most relevant to this role. What was your contribution?",
    "Describe a difficult technical problem you faced and how you solved it.",
    "How do you approach debugging an issue that you cannot reproduce consistently?",
    "Tell me about a time you received feedback and how you acted on it.",
]

INTERVIEWER_SYSTEM_PROMPT = (
    "You are an experienced, fair, and structured technical interviewer. "
    "Write concise, natural-sounding questions suitable for a spoken video interview (1-2 sentences each), "
    "and evaluate answers objectively based on clarity, technical depth, relevance, and concrete evidence. "
    "Never infer or consider protected personal traits. Return valid JSON only."
)

async def llm_json(prompt: str):
    if not settings.openai_api_key:
        return None
    url = settings.openai_base_url.rstrip("/") + "/chat/completions"
    headers = {"Authorization": f"Bearer {settings.openai_api_key}"}
    body = {"model": settings.openai_model, "temperature": 0.4,
            "messages": [{"role": "system", "content": INTERVIEWER_SYSTEM_PROMPT},
                         {"role": "user", "content": prompt}]}
    try:
        async with httpx.AsyncClient(timeout=45) as client:
            r = await client.post(url, headers=headers, json=body)
            r.raise_for_status()
            content = r.json()["choices"][0]["message"]["content"]
            content = content.strip().removeprefix("```json").removesuffix("```").strip()
            return json.loads(content)
    except Exception:
        return None

async def make_questions(role: str, jd: str, resume: str):
    result = await llm_json("Create 5 concise interview questions as plain strings tailored to the role, job description and resume. Include a mix of technical, project and behavioral questions. JSON: {\"questions\":[\"question 1\", ...]}\nROLE: " + role + "\nJOB: " + jd[:5000] + "\nRESUME: " + resume[:5000])
    if result and isinstance(result.get("questions"), list) and result["questions"]:
        cleaned = []
        for q in result["questions"][:8]:
            if isinstance(q, dict):
                text = q.get("question") or q.get("text") or q.get("prompt")
                cleaned.append(str(text) if text else str(q))
            else:
                cleaned.append(str(q))
        return cleaned
    return [f"{q} (Please relate your answer to the {role} role.)" if i == 1 else q for i, q in enumerate(BASE_QUESTIONS)]

async def evaluate(role: str, question: str, answer: str):
    result = await llm_json("Evaluate this interview answer fairly. Return JSON with score (0-10), feedback (2-3 sentences), strengths (array), improvement (string). Do not infer protected traits. Focus on relevance, clarity, reasoning and evidence.\nROLE: " + role + "\nQUESTION: " + question + "\nANSWER: " + answer[:6000])
    if result:
        return float(max(0, min(10, result.get("score", 0)))), str(result.get("feedback", "Evaluation generated."))
    words = len(answer.split())
    score = min(7.5, 3.0 + words / 45)
    feedback = "Local fallback evaluation: your answer was recorded. Add a specific example, explain your individual contribution, and describe the result. Configure OPENAI_API_KEY for semantic feedback."
    return round(score, 1), feedback
