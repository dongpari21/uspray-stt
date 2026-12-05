// 2단계 로컬 스크립트: 설교 파일 → S3 → Transcribe → 결과 JSON
//   npm run stt -- samples/설교.mp3 [--speakers 3]
// ①~④를 차례로 부른다. 3단계에서는 같은 함수들이 Lambda 안에서 돈다.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';

if (existsSync('.env')) process.loadEnvFile('.env'); // 설정을 읽기 전에 .env부터

const { S3Client } = await import('@aws-sdk/client-s3');
const { TranscribeClient } = await import('@aws-sdk/client-transcribe');
const { config } = await import('../src/config.ts');
const { uploadMedia } = await import('../src/upload.ts');
const { startTranscription, waitForTranscription } = await import('../src/transcribe.ts');
const { fetchTranscript, summarize } = await import('../src/fetchResult.ts');

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { speakers: { type: 'string' } },
});
const filePath = positionals[0];
if (!filePath || !existsSync(filePath)) {
  console.error('사용법: npm run stt -- <설교 파일 경로> [--speakers 3]');
  process.exit(1);
}

const jobId = makeJobId();
const s3 = new S3Client({ region: config.region });
const transcribe = new TranscribeClient({ region: config.region });
const timings: Record<string, number> = {};
const time = async <T>(label: string, fn: () => Promise<T>): Promise<T> => {
  const t = Date.now();
  const result = await fn();
  timings[label] = Math.round((Date.now() - t) / 100) / 10;
  return result;
};

console.log(`작업 ${jobId} · ${basename(filePath)}`);

console.log('① S3에 올리는 중');
const media = await time('uploadSec', () => uploadMedia(s3, filePath, jobId));

console.log('② Transcribe 작업 시작');
const outputKey = await startTranscription(transcribe, {
  jobId,
  media,
  ...(values.speakers ? { speakers: Number(values.speakers) } : {}),
});

console.log('③ 변환 기다리는 중');
await time('transcribeSec', () => waitForTranscription(transcribe, jobId));

console.log('④ 결과 받는 중');
const output = await fetchTranscript(s3, outputKey);
const stats = summarize(output);

const outDir = 'samples/out';
await mkdir(outDir, { recursive: true });
await writeFile(`${outDir}/${jobId}.transcript.json`, JSON.stringify(output, null, 2));
await writeFile(`${outDir}/${jobId}.txt`, output.results.transcripts[0]?.transcript ?? '');
await writeFile(
  `${outDir}/${jobId}.stats.json`,
  JSON.stringify({ jobId, source: basename(filePath), media, outputKey, timings, stats }, null, 2),
);

console.log(`
완료
  길이        ${Math.floor(stats.durationSec / 60)}분 ${stats.durationSec % 60}초
  단어        ${stats.words}개 · 평균 신뢰도 ${stats.avgConfidence}
  신뢰도 낮음  ${stats.lowConfidence.count}개 (${Math.round(stats.lowConfidence.ratio * 1000) / 10}%, 기준 ${stats.lowConfidence.threshold} 미만)
  걸린 시간    업로드 ${timings.uploadSec}초 · 변환 ${timings.transcribeSec}초
  결과        ${outDir}/${jobId}.{transcript.json,txt,stats.json}`);

function makeJobId(): string {
  // Transcribe 작업 이름 규칙: 영문·숫자·. _ - 만
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `sermon-${stamp}-${Math.random().toString(36).slice(2, 6)}`;
}
