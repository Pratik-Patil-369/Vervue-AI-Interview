import { request } from './http';
import type { CreateInterviewInput, InterviewReport, NextQuestionResponse } from '../types/interview';

export async function createInterview(input: CreateInterviewInput): Promise<{ id: number }> {
  const form = new FormData();
  form.append('candidate_name', input.candidateName);
  form.append('role', input.role);
  form.append('job_description', input.jobDescription);
  if (input.resume) form.append('resume', input.resume);
  return request('/api/interviews', { method: 'POST', body: form });
}

export function fetchNextQuestion(id: number): Promise<NextQuestionResponse> {
  return request(`/api/interviews/${id}/next-question`, { method: 'POST' });
}

export function submitInterviewAnswer(id: number, question: string, answer: string) {
  return request(`/api/interviews/${id}/answers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, answer }),
  });
}

export async function finishInterview(id: number): Promise<void> {
  await request(`/api/interviews/${id}/finish`, { method: 'POST' });
}

export function fetchInterviewReport(id: number): Promise<InterviewReport> {
  return request(`/api/interviews/${id}/report`);
}
