import { config } from '../config/env';
import { request } from './http';

export async function createLiveKitToken(roomName: string, participantName: string) {
  const form = new FormData();
  form.append('room_name', roomName);
  form.append('participant_name', participantName);
  return request<{ server_url: string; participant_token: string; room_name: string }>(
    '/api/livekit/token',
    { method: 'POST', body: form },
  );
}

export async function synthesizeSpeech(text: string): Promise<Blob> {
  const response = await fetch(`${config.apiBaseUrl}/api/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!response.ok) {
    throw new Error('Could not generate speech audio');
  }
  return response.blob();
}
