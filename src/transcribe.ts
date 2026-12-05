import {
  GetTranscriptionJobCommand,
  StartTranscriptionJobCommand,
  type TranscribeClient,
  type TranscriptionJob,
} from '@aws-sdk/client-transcribe';
import { config } from './config.ts';
import { mediaFormatOf } from './media.ts';
import { s3Uri, type S3Location } from './upload.ts';

export type StartOptions = {
  jobId: string;
  media: S3Location;
  // 화자 구분(목사님 · 아이들 발표 등). 켜면 결과에 speaker_labels가 붙는다.
  speakers?: number;
};

// ② Transcribe 작업을 건다. 결과 JSON은 우리 버킷의 transcripts/에 저장되게 지정한다.
// (지정하지 않으면 AWS 쪽 임시 공간에 저장되고, 받는 링크가 금방 만료된다 — 0단계에서 겪은 일)
export async function startTranscription(client: TranscribeClient, opts: StartOptions): Promise<string> {
  const outputKey = `${config.prefix.transcripts}${opts.jobId}.json`;
  await client.send(
    new StartTranscriptionJobCommand({
      TranscriptionJobName: opts.jobId,
      LanguageCode: config.languageCode,
      MediaFormat: mediaFormatOf(opts.media.key),
      Media: { MediaFileUri: s3Uri(opts.media) },
      OutputBucketName: config.bucket,
      OutputKey: outputKey,
      Settings: {
        ...(config.vocabularyName ? { VocabularyName: config.vocabularyName } : {}),
        ...(opts.speakers ? { ShowSpeakerLabels: true, MaxSpeakerLabels: opts.speakers } : {}),
      },
    }),
  );
  return outputKey;
}

// ③ 상태 확인. 로컬 스크립트는 몇 초마다 물어보지만(폴링),
// AWS로 옮기면 EventBridge의 "작업 끝남" 신호로 바뀐다 — 기다리는 동안 Lambda 비용이 들지 않게.
export async function getTranscriptionJob(client: TranscribeClient, jobId: string): Promise<TranscriptionJob> {
  const res = await client.send(new GetTranscriptionJobCommand({ TranscriptionJobName: jobId }));
  if (!res.TranscriptionJob) throw new Error(`작업을 찾지 못했어요: ${jobId}`);
  return res.TranscriptionJob;
}

export async function waitForTranscription(
  client: TranscribeClient,
  jobId: string,
  { intervalMs = 15_000, timeoutMs = 60 * 60_000 } = {},
): Promise<TranscriptionJob> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const job = await getTranscriptionJob(client, jobId);
    const status = job.TranscriptionJobStatus;
    const elapsed = Math.round((Date.now() - startedAt) / 1000);
    process.stdout.write(`\r  상태 ${status} · ${elapsed}초 경과   `);
    if (status === 'COMPLETED') {
      process.stdout.write('\n');
      return job;
    }
    if (status === 'FAILED') {
      process.stdout.write('\n');
      throw new Error(`Transcribe 실패: ${job.FailureReason ?? '이유 없음'}`);
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`${timeoutMs / 60_000}분 안에 끝나지 않았어요: ${jobId}`);
}
