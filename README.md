# uspray-stt

유스프레이 설교 자료 자동 변환(AWS 서버리스).
교역자가 올린 설교 영상·음성 → Amazon Transcribe(ko-KR) → LLM 가공 → 유스프레이 묵상 형식으로 Supabase에 기록.

- 앱: `../uspray` (Expo). 업로드·초안 확인·게시 화면은 앱 저장소에 있다.
- 결과 형식 기준: `../uspray/docs/stt/uspray_content_template.json`
- 인수인계·결정 사항: `../uspray/docs/stt/STT-HANDOFF.md` (브랜치 `feat/stt-handoff`)
- DB 스키마·함수·RLS는 이 저장소에서 바꾸지 않는다. 필요한 변경은 요청서로 정리한다.
