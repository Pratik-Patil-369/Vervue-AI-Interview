from pydantic import BaseModel
from datetime import datetime

class InterviewOut(BaseModel):
    id: int
    candidate_name: str
    role: str
    status: str
    created_at: datetime
    class Config: from_attributes = True

class QuestionOut(BaseModel):
    question: str
    index: int
    total: int

class AnswerIn(BaseModel):
    question: str
    answer: str

class AnswerOut(BaseModel):
    id: int
    question: str
    answer: str
    feedback: str
    score: float
    class Config: from_attributes = True
