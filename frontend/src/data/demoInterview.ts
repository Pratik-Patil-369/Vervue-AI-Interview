export const DEMO_INTERVIEW = {
  candidateName: 'Jordan Lee',
  role: 'Senior Full-Stack & AI Engineer',
  jobDescription:
    'We are looking for a Full-Stack & AI Engineer to build production React + FastAPI applications, design RAG pipelines, and optimize LLM latency and reliability.',
  resumeText: [
    'Jordan Lee — Senior Software Engineer (4+ years)',
    'Skills: Python, FastAPI, TypeScript, React, PostgreSQL, Docker, RAG, LiveKit',
    'Experience:',
    '- Built a document Q&A RAG pipeline with semantic chunking and hybrid search, reducing hallucination rates by 35%.',
    '- Designed a real-time FastAPI + React collaboration platform serving 20k+ monthly active users.',
  ].join('\n'),
};

export function createDemoResumeFile(): File {
  return new File([DEMO_INTERVIEW.resumeText], 'jordan-lee-demo-resume.txt', { type: 'text/plain' });
}
