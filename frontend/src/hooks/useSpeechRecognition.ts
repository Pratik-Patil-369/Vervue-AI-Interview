import { useRef, useState } from 'react';

/** Browser speech-to-text adapter. Exposes live interim text while speaking and commits finalized segments. */
export function useSpeechRecognition(onTranscript: (text: string) => void, onError: (message: string) => void) {
  const [listening, setListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const recognition = useRef<any>(null);

  function toggle() {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      onError('Speech recognition is not supported in this browser. Try Chrome or type your answer.');
      return;
    }
    if (listening) {
      recognition.current?.stop();
      setListening(false);
      setInterimText('');
      return;
    }
    onError('');
    const instance = new SpeechRecognition();
    instance.lang = 'en-IN';
    instance.continuous = true;
    instance.interimResults = true;
    instance.onresult = (event: any) => {
      let finalText = '';
      let interim = '';
      for (let index = event.resultIndex; index < event.results.length; index++) {
        const piece = event.results[index][0].transcript;
        if (event.results[index].isFinal) {
          finalText += piece;
        } else {
          interim += piece;
        }
      }
      setInterimText(interim.trim());
      if (finalText.trim()) {
        onTranscript(finalText.trim());
      }
    };
    instance.onend = () => {
      setListening(false);
      setInterimText('');
    };
    instance.onerror = (event: any) => {
      if (event.error && event.error !== 'aborted' && event.error !== 'no-speech') {
        onError(`Microphone error: ${event.error}`);
      }
      setListening(false);
      setInterimText('');
    };
    recognition.current = instance;
    instance.start();
    setListening(true);
  }

  function stop() {
    recognition.current?.stop();
    setListening(false);
    setInterimText('');
  }

  return { listening, interimText, toggle, stop };
}
