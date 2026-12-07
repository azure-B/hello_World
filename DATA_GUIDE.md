# 팀 프로젝트 자료 안내

- [프로젝트 제안서 원본 (HWP)](제안서.hwp)
- [음성 혼잡도 분류 기준·수식·경계·한계](AUDIO_LABELING.md)
- [보류 121개 파일별 사유와 추가 검사 결과](HOLD_REVIEW.md)
- [전체 269개 분류 결과 JSON](audio_classification.json)
- [보류 121개 상세 분석 JSON](hold_review_121.json)
- [재검토 집계 JSON](audio_summary.json)
- [최초 상대 분류 집계·모델 출처](relative_v1_summary.json)

현재 원본 파일 단위 임시 자동 분류는 **0: 48개 / 1: 62개 / 2: 38개 / 보류: 121개**다. 실제 인원수 또는 사람의 청취로 확정한 정답은 아니다. 보류 44개에 추가 분석을 했으나 분류를 해제할 근거가 충분하지 않아 결과를 유지했다.

제안서는 로컬 원본 `제안서.hwp`를 수정 없이 올렸다. 본 문서와 제안서는 서로 다른 작성 범위를 가지며, 제안서에 이번 임시 음성 기준이 이미 포함된 것으로 해석하지 않는다.

분류 WAV 복사본 269개를 [audio 폴더](audio/README.md)에 공유했다. 각 음원의 출처·제작자·라이선스는 [개별 표기](audio/ATTRIBUTION.md)에 있다. 로컬 원본은 보존했다. 대용량 모델·라이브러리·캐시는 저장소에 포함하지 않았다.

## 분석 소스

1. `prepare_audio_review.py`: 원본 검증·5초 구간·검토 목록 준비 (`audio_review_template.html` 필요)
2. `classify_audio_local.py`: YAMNet과 segmentation 모델 분석·원본 연결 정보·특징 캐시 생성
3. `classify_audio_relative.py`: 고정 참조 집합에서 상대 0/1/2·보류 분류
4. `recheck_audio_holds.py`: 보류 파일 추가 분석

입력 데이터와 공개 모델 가중치가 필요하다. 자세한 디렉터리 구성과 의존성은 분류 기준 문서에 적었다.
