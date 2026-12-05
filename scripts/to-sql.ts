// 가공 결과(content.json) → Supabase SQL Editor에 붙여 넣을 시험용 SQL
//   npm run to-sql -- samples/out/<작업ID>.content.json
// DB에 직접 쓰지 않는다(앱 저장소 규칙: DB 변경은 사람이 확인하고 적용).
// 3단계에서는 이 자리가 "Supabase RPC 호출"로 바뀐다.
import { readFileSync, writeFileSync } from 'node:fs';

type Content = {
  source: string;
  title: string;
  author_name: string | null;
  church_name: string | null;
  scripture_ref: string;
  scripture_refs: unknown[];
  meditation: string;
  prayer_points: string[];
};

const path = process.argv[2];
if (!path?.endsWith('.content.json')) {
  console.error('사용법: npm run to-sql -- samples/out/<작업ID>.content.json');
  process.exit(1);
}
const c = JSON.parse(readFileSync(path, 'utf8')) as Content;
if (!c.title) throw new Error('title이 비어 있어요(DB 필수 칸).');

// $q$ … $q$ 달러 인용: 본문의 따옴표 · 줄바꿈을 그대로 넣을 수 있다.
const q = (s: string) => {
  if (s.includes('$q$')) throw new Error('본문에 $q$가 있어 인용이 깨져요.');
  return `$q$${s}$q$`;
};
const TEST_TAG = '[STT 시험] ';
// 시험용 발행자 = 따로 만든 시험 계정. 내 계정을 쓸 수 없고(content_subscriptions_no_self),
// 가짜 id도 안 된다(트리거 contents_check_author · get_my_devotion_sources가 profiles에 있는 계정만 받음).
const TEST_AUTHOR = '여기에-시험계정-id';

const sql = `-- ${path}
-- 시험용: 발행자 = 시험 계정, 받아보는 사람 = 나 → 나한테만 묵상 고르기에 뜬다.
-- 맨 위 두 곳을 바꾸고 전체 실행: '여기에-내-id' = 내 계정 id, '여기에-시험계정-id' = 시험용으로 만든 다른 계정 id.

with me as (select '여기에-내-id'::uuid as id),
author as (select '${TEST_AUTHOR}'::uuid as id),
ins as (
  insert into public.contents
    (author_id, author_name, source, status, title, scripture_ref, scripture_refs, meditation, prayer_points, published_at)
  select
    author.id,
    ${q(c.author_name ?? 'STT 시험')},
    ${q(c.source)},
    'published',
    ${q(TEST_TAG + c.title)},
    ${q(c.scripture_ref)},
    ${q(JSON.stringify(c.scripture_refs))}::jsonb,
    ${q(c.meditation)},
    array[${c.prayer_points.map(q).join(', ')}]::text[],
    now()
  from author
  returning id
),
sub as (
  insert into public.content_subscriptions (user_id, author_id)
  select me.id, author.id from me, author
  on conflict do nothing
  returning id
)
select (select id from ins) as content_id, (select count(*) from sub) as new_subscription;

-- 정리할 때 (시험 글 + 받아보기 삭제)
-- delete from public.contents where author_id = '${TEST_AUTHOR}' and title like '${TEST_TAG}%';
-- delete from public.content_subscriptions where author_id = '${TEST_AUTHOR}';
`;

const out = path.replace(/\.content\.json$/, '.insert.sql');
writeFileSync(out, sql);
console.log(`만들었어요: ${out}`);
