import json
import fitz
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Answer, Interview
from ..schemas import AnswerIn, AnswerOut, InterviewOut
from ..services import evaluate, make_questions

router = APIRouter(prefix="/api/interviews", tags=["interviews"])


@router.post("", response_model=InterviewOut)
async def create_interview(
    candidate_name: str = Form(...),
    role: str = Form(...),
    job_description: str = Form(""),
    resume: UploadFile | None = File(None),
    db: Session = Depends(get_db),
):
    if not candidate_name.strip() or not role.strip():
        raise HTTPException(400, "Candidate name and role are required")
    resume_text = ""
    if resume:
        data = await resume.read()
        if len(data) > 8 * 1024 * 1024:
            raise HTTPException(413, "Resume must be smaller than 8 MB")
        if resume.filename and resume.filename.lower().endswith(".pdf"):
            try:
                with fitz.open(stream=data, filetype="pdf") as document:
                    resume_text = "\n".join(page.get_text() for page in document)[:20000]
            except Exception as exc:
                raise HTTPException(400, "Could not read the PDF resume") from exc
        else:
            resume_text = data.decode("utf-8", errors="ignore")[:20000]
    item = Interview(
        candidate_name=candidate_name.strip(),
        role=role.strip(),
        job_description=job_description,
        resume_text=resume_text,
        status="ready",
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.get("/{interview_id}")
def get_interview(interview_id: int, db: Session = Depends(get_db)):
    item = db.get(Interview, interview_id)
    if not item:
        raise HTTPException(404, "Interview not found")
    return {
        "id": item.id,
        "candidate_name": item.candidate_name,
        "role": item.role,
        "status": item.status,
        "questions": item.questions_json,
    }


@router.post("/{interview_id}/next-question")
async def next_question(interview_id: int, db: Session = Depends(get_db)):
    item = db.get(Interview, interview_id)
    if not item:
        raise HTTPException(404, "Interview not found")
    if not item.questions_json:
        item.questions_json = json.dumps(await make_questions(item.role, item.job_description, item.resume_text))
        db.commit()
    questions = json.loads(item.questions_json)
    answered = len(item.answers)
    if answered >= len(questions):
        return {"done": True, "index": answered, "total": len(questions)}
    item.status = "in_progress"
    db.commit()
    return {"done": False, "question": questions[answered], "index": answered, "total": len(questions)}


@router.get("/{interview_id}/current-question")
def current_question(interview_id: int, db: Session = Depends(get_db)):
    item = db.get(Interview, interview_id)
    if not item:
        raise HTTPException(404, "Interview not found")
    if not item.questions_json:
        return {"done": False, "question": None, "index": 0, "total": 0}
    questions = json.loads(item.questions_json)
    answered = len(item.answers)
    if answered >= len(questions):
        return {"done": True, "question": None, "index": answered, "total": len(questions)}
    return {"done": False, "question": questions[answered], "index": answered, "total": len(questions)}


@router.post("/{interview_id}/answers", response_model=AnswerOut)
async def submit_answer(interview_id: int, payload: AnswerIn, db: Session = Depends(get_db)):
    item = db.get(Interview, interview_id)
    if not item:
        raise HTTPException(404, "Interview not found")
    if not payload.answer.strip():
        raise HTTPException(400, "Answer cannot be empty")
    score, feedback = await evaluate(item.role, payload.question, payload.answer)
    row = Answer(
        interview_id=interview_id,
        question=payload.question,
        answer=payload.answer,
        feedback=feedback,
        score=score,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.post("/{interview_id}/finish")
def finish_interview(interview_id: int, db: Session = Depends(get_db)):
    item = db.get(Interview, interview_id)
    if not item:
        raise HTTPException(404, "Interview not found")
    item.status = "completed"
    db.commit()
    return {"status": "completed", "report_url": f"/api/interviews/{interview_id}/report"}


@router.get("/{interview_id}/report")
def interview_report(interview_id: int, db: Session = Depends(get_db)):
    item = db.get(Interview, interview_id)
    if not item:
        raise HTTPException(404, "Interview not found")
    answers = list(db.scalars(select(Answer).where(Answer.interview_id == interview_id).order_by(Answer.id)))
    average = round(sum(answer.score for answer in answers) / len(answers), 1) if answers else 0
    return {
        "interview_id": item.id,
        "candidate_name": item.candidate_name,
        "role": item.role,
        "status": item.status,
        "average_score": average,
        "answers": [AnswerOut.model_validate(answer).model_dump() for answer in answers],
    }
