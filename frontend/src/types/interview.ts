export type Page = 'home' | 'setup' | 'interview' | 'report';

export interface InterviewReport {
  interview_id: number;
  candidate_name: string;
  role: string;
  status: string;
  average_score: number;
  answers: InterviewAnswer[];
}

export interface InterviewAnswer {
  id: number;
  question: string;
  answer: string;
  feedback: string;
  score: number;
}

export interface CreateInterviewInput {
  candidateName: string;
  role: string;
  jobDescription: string;
  resume?: File | null;
}

export interface NextQuestionResponse {
  done: boolean;
  question?: string;
  index: number;
  total: number;
}
