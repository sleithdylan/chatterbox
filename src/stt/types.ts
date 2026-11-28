export interface SttTranscript {
  text: string;
}

export interface SttStream {
  sendAudio(chunk: Buffer): void;
  close(): void;
}

export interface SttAdapter {
  /** Opens one realtime stream for a single actively-speaking user. */
  openStream(speaker: string, onTranscript: (transcript: SttTranscript) => void): SttStream;
}
