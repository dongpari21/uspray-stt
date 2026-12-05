import { GetObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import { config } from './config.ts';

// Transcribe 결과 JSON 중 우리가 쓰는 부분만.
export type TranscriptItem = {
  type: 'pronunciation' | 'punctuation';
  start_time?: string;
  end_time?: string;
  alternatives: { confidence: string; content: string }[];
  speaker_label?: string;
};

export type TranscribeOutput = {
  jobName: string;
  results: {
    transcripts: { transcript: string }[];
    items: TranscriptItem[];
  };
};

// ④ 결과 JSON을 받는다.
export async function fetchTranscript(s3: S3Client, outputKey: string): Promise<TranscribeOutput> {
  const res = await s3.send(new GetObjectCommand({ Bucket: config.bucket, Key: outputKey }));
  if (!res.Body) throw new Error(`결과 파일이 비어 있어요: ${outputKey}`);
  return JSON.parse(await res.Body.transformToString('utf-8')) as TranscribeOutput;
}

export type TranscriptStats = {
  durationSec: number;
  words: number;
  avgConfidence: number;
  lowConfidence: { threshold: number; count: number; ratio: number; samples: string[] };
};

// 품질 지표 — 0단계에서 본 것과 같은 기준(단어 수 · 평균 신뢰도 · 0.6 미만 비율).
// 신뢰도가 낮은 단어는 나중에 LLM 교정과 사용자 지정 어휘 후보로 쓴다.
export function summarize(output: TranscribeOutput, threshold = 0.6): TranscriptStats {
  const words = output.results.items.filter((i) => i.type === 'pronunciation');
  const confidences = words.map((w) => Number(w.alternatives[0]?.confidence ?? 0));
  const low = words.filter((_, i) => (confidences[i] ?? 0) < threshold);
  const last = words.at(-1);

  return {
    durationSec: Math.round(Number(last?.end_time ?? 0)),
    words: words.length,
    avgConfidence: round(confidences.reduce((a, b) => a + b, 0) / Math.max(words.length, 1)),
    lowConfidence: {
      threshold,
      count: low.length,
      ratio: round(low.length / Math.max(words.length, 1)),
      samples: [...new Set(low.map((w) => w.alternatives[0]?.content ?? ''))].slice(0, 30),
    },
  };
}

const round = (n: number) => Math.round(n * 1000) / 1000;
