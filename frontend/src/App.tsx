import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  FileText,
  Mic,
  MicOff,
  PhoneOff,
  Play,
  Sparkles,
  UploadCloud,
  UserRound,
  Volume2,
} from 'lucide-react';
import { Room, RoomEvent, Track } from 'livekit-client';
import { createLiveKitToken, synthesizeSpeech } from './api/avatar';
import {
  createInterview as createInterviewRequest,
  fetchInterviewReport,
  fetchNextQuestion,
  finishInterview,
  submitInterviewAnswer,
} from './api/interviews';
import { AppFooter } from './components/AppFooter';
import { AppHeader } from './components/AppHeader';
import { DEMO_INTERVIEW, createDemoResumeFile } from './data/demoInterview';
import { useSpeechRecognition } from './hooks/useSpeechRecognition';
import type { InterviewReport, Page } from './types/interview';

export default function App() {
  const [page, setPage] = useState<Page>('home');
  const [name, setName] = useState('');
  const [role, setRole] = useState('Software Engineer');
  const [jd, setJd] = useState('');
  const [resume, setResume] = useState<File | null>(null);
  const [interviewId, setInterviewId] = useState<number | null>(null);
  const [question, setQuestion] = useState('');
  const [questionIndex, setQuestionIndex] = useState(0);
  const [total, setTotal] = useState(5);
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState<InterviewReport | null>(null);
  const [avatarMode, setAvatarMode] = useState<'demo' | 'provider'>('demo');
  const [avatarStatus, setAvatarStatus] = useState('Demo avatar preview');
  const [voiceEnabled, setVoiceEnabled] = useState(true);

  const avatarVideo = useRef<HTMLVideoElement | null>(null);
  const avatarAudio = useRef<HTMLAudioElement | null>(null);
  const ttsAudio = useRef<HTMLAudioElement | null>(null);
  const ttsUrlRef = useRef<string | null>(null);
  const roomRef = useRef<Room | null>(null);
  const avatarTimeoutRef = useRef<number | null>(null);
  const questionRef = useRef('');
  questionRef.current = question;

  const speech = useSpeechRecognition(
    (text) => setAnswer((prev) => (prev ? `${prev.trimEnd()} ` : '') + text),
    setError,
  );

  async function startSession(candidateName: string, targetRole: string, jobDescription: string, resumeFile: File | null) {
    setBusy(true);
    setError('');
    try {
      const data = await createInterviewRequest({
        candidateName,
        role: targetRole,
        jobDescription,
        resume: resumeFile,
      });
      setInterviewId(data.id);
      setPage('interview');
      await nextQuestion(data.id);
    } catch (err: any) {
      setError(err.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  async function createInterview(e: React.FormEvent) {
    e.preventDefault();
    await startSession(name, role, jd, resume);
  }

  async function runDemoInterview() {
    const demoFile = createDemoResumeFile();
    setName(DEMO_INTERVIEW.candidateName);
    setRole(DEMO_INTERVIEW.role);
    setJd(DEMO_INTERVIEW.jobDescription);
    setResume(demoFile);
    await startSession(
      DEMO_INTERVIEW.candidateName,
      DEMO_INTERVIEW.role,
      DEMO_INTERVIEW.jobDescription,
      demoFile,
    );
  }

  function loadDemoForm() {
    setName(DEMO_INTERVIEW.candidateName);
    setRole(DEMO_INTERVIEW.role);
    setJd(DEMO_INTERVIEW.jobDescription);
    setResume(createDemoResumeFile());
    setError('');
  }

  function stopDemoSpeech() {
    if (ttsAudio.current) {
      ttsAudio.current.pause();
      ttsAudio.current.currentTime = 0;
    }
    if (ttsUrlRef.current) {
      URL.revokeObjectURL(ttsUrlRef.current);
      ttsUrlRef.current = null;
    }
  }

  async function speakDemoQuestion(text: string, manual = false) {
    if (!text || avatarMode !== 'demo' || (!manual && !voiceEnabled)) {
      return;
    }
    try {
      stopDemoSpeech();
      const blob = await synthesizeSpeech(text);
      const url = URL.createObjectURL(blob);
      ttsUrlRef.current = url;
      if (!ttsAudio.current) {
        ttsAudio.current = new Audio();
      }
      ttsAudio.current.src = url;
      await ttsAudio.current.play();
    } catch {
      if (manual) setError('Could not play question audio. Check browser audio permissions.');
    }
  }

  async function nextQuestion(id = interviewId) {
    if (!id) return;
    setBusy(true);
    setError('');
    try {
      const d = await fetchNextQuestion(id);
      if (d.done) {
        await finish(id);
        return;
      }
      setQuestion(d.question || '');
      setQuestionIndex(d.index);
      setTotal(d.total);
      setAnswer('');
      if (roomRef.current && roomRef.current.state === 'connected' && d.question) {
        const payload = new TextEncoder().encode(JSON.stringify({ type: 'ask_question', question: d.question }));
        roomRef.current.localParticipant.publishData(payload, { reliable: true }).catch(() => {});
      } else if (d.question) {
        speakDemoQuestion(d.question);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitAnswer() {
    if (!interviewId || !answer.trim()) return;
    setBusy(true);
    setError('');
    try {
      await submitInterviewAnswer(interviewId, question, answer);
      await nextQuestion();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function finish(id = interviewId) {
    if (!id) return;
    await finishInterview(id);
    const d = await fetchInterviewReport(id);
    setReport(d);
    setPage('report');
    setBusy(false);
  }

  function clearAvatarTimeout() {
    if (avatarTimeoutRef.current !== null) {
      window.clearTimeout(avatarTimeoutRef.current);
      avatarTimeoutRef.current = null;
    }
  }

  async function connectAvatar() {
    if (!interviewId) {
      setError('Create an interview first.');
      return;
    }
    setBusy(true);
    setError('');
    clearAvatarTimeout();
    setAvatarStatus('Connecting live avatar...');
    try {
      stopDemoSpeech();
      roomRef.current?.disconnect();
      const tokenData = await createLiveKitToken(`interview-${interviewId}`, name || 'candidate');
      const room = new Room();
      roomRef.current = room;
      let videoArrived = false;
      room.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Video && avatarVideo.current) {
          videoArrived = true;
          clearAvatarTimeout();
          track.attach(avatarVideo.current);
          setAvatarMode('provider');
          setAvatarStatus('Live avatar connected');
        }
        if (track.kind === Track.Kind.Audio && avatarAudio.current) {
          track.attach(avatarAudio.current);
          avatarAudio.current.play().catch(() => {});
        }
      });
      const sendCurrentQuestion = () => {
        const q = questionRef.current;
        if (q && room.state === 'connected') {
          const payload = new TextEncoder().encode(JSON.stringify({ type: 'ask_question', question: q }));
          room.localParticipant.publishData(payload, { reliable: true }).catch(() => {});
        }
      };
      room.on(RoomEvent.ParticipantConnected, sendCurrentQuestion);
      room.on(RoomEvent.Disconnected, () => {
        clearAvatarTimeout();
        setAvatarMode('demo');
        setAvatarStatus('Demo avatar preview');
      });
      await room.connect(tokenData.server_url, tokenData.participant_token);
      if (room.remoteParticipants.size > 0) {
        sendCurrentQuestion();
      }
      try {
        await room.localParticipant.setMicrophoneEnabled(true);
      } catch {
        setError('Connected to avatar, but microphone permission was denied.');
      }
      avatarTimeoutRef.current = window.setTimeout(() => {
        if (!videoArrived) {
          room.disconnect();
          setAvatarMode('demo');
          setAvatarStatus('Live avatar limit reached or offline · using demo voice');
          if (questionRef.current) {
            speakDemoQuestion(questionRef.current, true);
          }
        }
      }, 10000);
    } catch (err: any) {
      clearAvatarTimeout();
      setAvatarMode('demo');
      setAvatarStatus('Live avatar unavailable · using demo voice');
      if (questionRef.current) {
        speakDemoQuestion(questionRef.current, true);
      }
      setError((err.message || 'Live avatar unavailable') + ' — switched to demo voice.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(
    () => () => {
      clearAvatarTimeout();
      speech.stop();
      roomRef.current?.disconnect();
      stopDemoSpeech();
    },
    [],
  );

  return (
    <div className="app-shell">
      <AppHeader onNavigate={setPage} />

      {page === 'home' && (
        <main className="hero wrap">
          <div className="hero-copy">
            <div className="eyebrow">
              <Sparkles size={14} /> AI-POWERED MOCK INTERVIEWS
            </div>
            <h1>
              Practice like it's
              <br />
              <span>the real thing.</span>
            </h1>
            <p className="hero-sub">
              Meet your AI interviewer. Have a natural conversation, get thoughtful follow-up questions, and leave with
              feedback you can act on.
            </p>
            <div className="hero-ctas">
              <button className="primary" onClick={() => setPage('setup')} disabled={busy}>
                Start an interview <ArrowRight size={17} />
              </button>
              <button className="secondary-btn" onClick={runDemoInterview} disabled={busy}>
                <Play size={15} /> {busy ? 'Starting demo...' : 'Try demo interview'}
              </button>
              <span className="micro-note">
                <Clock3 size={14} /> About 10–15 minutes
              </span>
            </div>
            <div className="trust-row">
              <div className="avatar-stack">
                <i>J</i>
                <i>M</i>
                <i>A</i>
              </div>
              <span>Structured questions · Actionable feedback · Your pace</span>
            </div>
          </div>

          <div className="hero-visual">
            <div className="glow" />
            <div className="avatar-card">
              <div className="avatar-top">
                <span className="live-dot" /> AI INTERVIEWER <span className="hd">HD</span>
              </div>
              <div className="avatar-placeholder">
                <div className="halo">
                  <div className="person">
                    <div className="hair" />
                    <div className="face">
                      <div className="eyes">
                        <i />
                        <i />
                      </div>
                      <div className="nose" />
                      <div className="mouth" />
                    </div>
                    <div className="neck" />
                    <div className="shirt" />
                  </div>
                </div>
                <div className="avatar-caption">
                  <strong>Alex Morgan</strong>
                  <span>Technical interviewer</span>
                </div>
              </div>
              <div className="avatar-controls">
                <span>
                  <Volume2 size={15} /> Voice ready
                </span>
                <span className="control-bars">
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
              </div>
            </div>
            <div className="floating-card">
              <span className="float-icon">
                <CheckCircle2 size={17} />
              </span>
              <div>
                <strong>Personalized feedback</strong>
                <small>Built around your answers</small>
              </div>
            </div>
          </div>

          <div className="feature-strip">
            <div>
              <span className="feature-icon">
                <UserRound />
              </span>
              <b>Personalized</b>
              <small>Role-aware questions</small>
            </div>
            <div>
              <span className="feature-icon">
                <Mic />
              </span>
              <b>Conversational</b>
              <small>Speak naturally</small>
            </div>
            <div>
              <span className="feature-icon">
                <FileText />
              </span>
              <b>Actionable</b>
              <small>Clear feedback report</small>
            </div>
          </div>
        </main>
      )}

      {page === 'setup' && (
        <main className="form-page wrap">
          <button className="back-link" onClick={() => setPage('home')}>
            <ArrowLeft size={16} /> Back
          </button>
          <div className="page-heading">
            <div className="eyebrow">LET'S GET YOU READY</div>
            <h2>Set up your interview</h2>
            <p>A few details help us make this session relevant to your goals.</p>
          </div>
          <form className="setup-card" onSubmit={createInterview}>
            <div className="demo-banner">
              <span>Want to test quickly?</span>
              <button type="button" className="text-btn" onClick={loadDemoForm}>
                <Sparkles size={14} /> Load demo example
              </button>
            </div>
            <label>
              Your name
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Jordan Lee" />
            </label>
            <label>
              Role you're preparing for
              <input
                required
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Software Engineer"
              />
            </label>
            <label>
              Job description <span className="optional">OPTIONAL</span>
              <textarea
                value={jd}
                onChange={(e) => setJd(e.target.value)}
                rows={4}
                placeholder="Paste the job description to tailor the questions..."
              />
            </label>
            <label>
              Resume <span className="optional">OPTIONAL · PDF OR TXT</span>
              <div className="upload-box">
                <UploadCloud size={23} />
                <strong>{resume ? resume.name : 'Upload your resume'}</strong>
                <small>We'll use it to personalize interview questions.</small>
                <input
                  type="file"
                  accept=".pdf,.txt"
                  onChange={(e) => setResume(e.target.files?.[0] || null)}
                />
              </div>
            </label>
            {error && <p className="error">{error}</p>}
            <button className="primary full" disabled={busy}>
              {busy ? 'Preparing your interview...' : 'Continue to interview'} <ArrowRight size={17} />
            </button>
            <p className="consent">
              By continuing, you agree to use this AI-generated practice interview for preparation, not as a real hiring
              decision.
            </p>
          </form>
        </main>
      )}

      {page === 'interview' && (
        <main className="interview-page wrap">
          <div className="interview-head">
            <div>
              <div className="eyebrow">LIVE PRACTICE SESSION</div>
              <h2>Your interview room</h2>
              <p>
                {name} · {role}
              </p>
            </div>
            <div className="progress">
              <span>
                QUESTION {Math.min(questionIndex + 1, total)} OF {total}
              </span>
              <div className="progress-track">
                <i style={{ width: `${Math.min(100, (questionIndex / total) * 100)}%` }} />
              </div>
            </div>
          </div>

          <div className="interview-grid">
            <section className="video-panel">
              <div className="video-label">
                <span className="live-dot" /> AI INTERVIEWER <span className="hd">HD</span>
              </div>
              <div className="video-avatar">
                <video
                  ref={avatarVideo}
                  className={`live-avatar-video ${avatarMode === 'provider' ? 'visible' : ''}`}
                  autoPlay
                  playsInline
                />
                <audio ref={avatarAudio} autoPlay playsInline />
                <div className={`avatar-placeholder large ${avatarMode === 'provider' ? 'avatar-hidden' : ''}`}>
                  <div className="halo">
                    <div className="person">
                      <div className="hair" />
                      <div className="face">
                        <div className="eyes">
                          <i />
                          <i />
                        </div>
                        <div className="nose" />
                        <div className="mouth speaking" />
                      </div>
                      <div className="neck" />
                      <div className="shirt" />
                    </div>
                  </div>
                </div>
                <div className="video-name">
                  <b>Alex Morgan</b>
                  <small>AI Technical Interviewer</small>
                </div>
                <div className="video-bottom">
                  <span>
                    <Volume2 size={14} /> {avatarStatus}
                  </span>
                </div>
              </div>
              <div className="avatar-bar">
                <div className="avatar-bar-copy">
                  <strong>{avatarMode === 'provider' ? 'Live AI Avatar Active' : 'Live AI Video Avatar'}</strong>
                  <small>
                    {avatarMode === 'provider'
                      ? 'Streaming real-time video & voice'
                      : 'Click to connect real-time video (auto-falls back to demo voice if limit reached)'}
                  </small>
                </div>
                <button className="avatar-connect-btn" onClick={connectAvatar} disabled={busy}>
                  {busy ? 'Connecting...' : avatarMode === 'demo' ? 'Connect live avatar' : 'Reconnect avatar'}
                </button>
              </div>
            </section>

            <section className="question-panel">
              <div className="question-top">
                <span className="question-tag">YOUR QUESTION</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  {avatarMode === 'demo' && question && (
                    <button
                      type="button"
                      className="text-btn"
                      style={{ fontSize: 11 }}
                      onClick={() => {
                        setVoiceEnabled(true);
                        speakDemoQuestion(question, true);
                      }}
                    >
                      <Volume2 size={14} /> Read aloud
                    </button>
                  )}
                  <span className="timer">
                    <Clock3 size={14} /> Take your time
                  </span>
                </div>
              </div>
              <h3>{busy ? 'Preparing next question...' : question || 'Your interviewer is getting ready.'}</h3>
              <p className="hint">
                Speak your answer or type it below. Try to include a specific example and explain your own contribution.
              </p>
              <textarea
                className="answer-box"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="Type your answer here, or use the microphone..."
              />
              <div className="answer-actions">
                <button className={`mic-btn ${speech.listening ? 'recording' : ''}`} onClick={speech.toggle}>
                  {speech.listening ? <MicOff size={17} /> : <Mic size={17} />}{' '}
                  {speech.listening ? 'Stop recording' : 'Answer with voice'}
                </button>
                <span className="word-count">{answer.trim() ? answer.trim().split(/\s+/).length : 0} words</span>
              </div>
              {speech.listening && (
                <div className="voice-progress">
                  <span className="voice-dot" />
                  <span>{speech.interimText || 'Listening... speak your answer clearly'}</span>
                </div>
              )}
              {error && <p className="error">{error}</p>}
              <div className="question-footer">
                <button className="end-btn" onClick={() => finish()}>
                  <PhoneOff size={15} /> End interview
                </button>
                <button className="primary" disabled={busy || !answer.trim()} onClick={submitAnswer}>
                  Submit answer <ArrowRight size={16} />
                </button>
              </div>
            </section>
          </div>
          <p className="disclaimer">
            This is an AI-generated practice interview. Scores are coaching feedback, not a validated hiring assessment.
          </p>
        </main>
      )}

      {page === 'report' && report && (
        <main className="report-page wrap">
          <div className="report-top">
            <div className="eyebrow">
              <CheckCircle2 size={14} /> SESSION COMPLETE
            </div>
            <h2>Nice work, {report.candidate_name.split(' ')[0]}.</h2>
            <p>Here's a snapshot of how your practice interview went.</p>
          </div>
          <div className="score-card">
            <div>
              <span className="score-label">AVERAGE PRACTICE SCORE</span>
              <div className="score-number">
                {report.average_score}
                <small>/10</small>
              </div>
              <p>Use this as a coaching signal, not a hiring verdict.</p>
            </div>
            <div
              className="score-ring"
              style={{ background: `conic-gradient(#c8f169 ${report.average_score * 10}%,#292d43 0)` }}
            >
              <div>
                {Math.round(report.average_score * 10)}
                <small>%</small>
              </div>
            </div>
          </div>
          <h3 className="section-title">Your answer review</h3>
          <div className="review-list">
            {report.answers.map((a, i) => (
              <article className="review-card" key={a.id}>
                <div className="review-meta">
                  <span>QUESTION {i + 1}</span>
                  <b>{a.score}/10</b>
                </div>
                <h4>{a.question}</h4>
                <p className="your-answer">{a.answer}</p>
                <div className="feedback">
                  <Sparkles size={16} />
                  <p>{a.feedback}</p>
                </div>
              </article>
            ))}
          </div>
          <button
            className="primary"
            onClick={() => {
              setReport(null);
              setPage('setup');
            }}
          >
            Start another interview <ArrowRight size={16} />
          </button>
        </main>
      )}

      <AppFooter />
    </div>
  );
}
