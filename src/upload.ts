import { S3Client } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname } from 'node:path';
import { config } from './config.ts';

export type S3Location = { bucket: string; key: string };

// ① 설교 파일을 S3에 올린다.
// 수백 MB 영상도 있어서 lib-storage의 멀티파트 업로드를 쓴다(조각을 나눠 병렬로 올리고, 실패한 조각만 다시 보낸다).
// 키에는 원래 파일 이름을 쓰지 않는다 — 한글·공백이 섞이면 Transcribe 작업 이름 규칙과 어긋나기 쉽다.
export async function uploadMedia(s3: S3Client, filePath: string, jobId: string): Promise<S3Location> {
  const key = `${config.prefix.uploads}${jobId}${extname(filePath).toLowerCase()}`;
  const { size } = await stat(filePath);

  const upload = new Upload({
    client: s3,
    params: { Bucket: config.bucket, Key: key, Body: createReadStream(filePath) },
    partSize: 10 * 1024 * 1024, // 10MB 조각
    queueSize: 4, // 동시에 4조각
  });
  upload.on('httpUploadProgress', (p) => {
    if (p.loaded) process.stdout.write(`\r  업로드 ${Math.round((p.loaded / size) * 100)}%`);
  });
  await upload.done();
  process.stdout.write('\n');

  return { bucket: config.bucket, key };
}

export function s3Uri({ bucket, key }: S3Location): string {
  return `s3://${bucket}/${key}`;
}
