import type { MediaFormat } from '@aws-sdk/client-transcribe';
import { extname } from 'node:path';

// Transcribe가 직접 받는 형식. 영상(mp4·webm)도 소리만 읽는다.
const SUPPORTED: Record<string, MediaFormat> = {
  '.mp3': 'mp3',
  '.mp4': 'mp4',
  '.m4a': 'm4a',
  '.wav': 'wav',
  '.flac': 'flac',
  '.ogg': 'ogg',
  '.webm': 'webm',
  '.amr': 'amr',
};

export function mediaFormatOf(fileName: string): MediaFormat {
  const ext = extname(fileName).toLowerCase();
  const format = SUPPORTED[ext];
  if (format) return format;
  if (ext === '.mov') {
    // 아이폰 기본 녹화 형식. Transcribe가 받지 않아 변환 단계가 필요하다(3단계에서 처리).
    throw new Error('.mov는 Transcribe가 바로 읽지 못해요. mp4나 m4a로 바꿔서 올려 주세요.');
  }
  throw new Error(`지원하지 않는 파일 형식이에요: ${ext || '(확장자 없음)'}`);
}
