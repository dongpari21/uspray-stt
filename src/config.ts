// 설정값은 전부 여기 한곳에서 읽는다. 로컬은 .env, Lambda로 옮기면 환경변수.
export const config = {
  region: process.env.AWS_REGION ?? 'ap-northeast-2',
  bucket: requireEnv('STT_BUCKET'),
  languageCode: 'ko-KR' as const,
  // 사용자 지정 어휘(Transcribe에 미리 등록한 이름). 없으면 쓰지 않는다.
  vocabularyName: process.env.STT_VOCABULARY_NAME || undefined,
  prefix: {
    uploads: 'uploads/',
    transcripts: 'transcripts/',
  },
};

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`환경변수 ${name}가 비어 있어요. .env.example을 참고해 .env를 만들어 주세요.`);
  return value;
}
