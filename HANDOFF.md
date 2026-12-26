# 인계 메모 (2026-12-26)

Quad Cortex mini용 MIDI 컨트롤러 (Expo SDK 58 + 로컬 CoreMIDI 모듈, 아이폰/아이패드, USB-C).

## 된 것
- MIDI 송신(`src/midi`), 네이티브 모듈(`modules/qc-midi`, 송신+수신), 적응형 UI(`App.tsx`, `src/ui`)
- 코드 리뷰 반영: 바이트·채널 범위 검증, CC#47 명시 매핑, Swift 목적지 확인·실패 처리·메인 스레드 클라이언트
- Setlist 선택 상자(`src/ui/SetlistSelect.tsx`). 실기기 확인: CC32 0 = Factory, 1 = My Presets
- 프리셋 표기 뱅크당 4개(1A~64D)
- 실기기(iPhone 16 Pro, iPad Pro 11 1세대) 설치·동작 확인. 테스트 14건, 타입체크, 린트 통과

## 확인된 한계
- QC mini는 본체 변경(프리셋/씬/모드)을 MIDI로 내보내지 않는다. SysEx 포함 원본 수신으로 확인.
  발판·On Preset Load 에 직접 넣은 메시지만 들어온다 (예: 발판 C 에 CC43 값 2 → 앱이 씬 C 로 이동).
- 블록 파라미터 직접 제어 불가. EXP(CC#1/2 추정, 미확인)에 연결하는 우회만 가능.

## 남은 것
- 튜너: 앱에서 눌러도 QC 튜너가 안 뜬 적 있음. 진단 줄로 원인 확인 필요
- 진단 줄 2줄(App.tsx 하단)은 확인용. 정리 시 네이티브 onMidiRaw 도 함께 지울 것
- 다음 작업: 여러 장비 템플릿 구조(QC / Fractal / ToneX)로 확장, 이후 공연 세트리스트

## 빌드 메모
- 8081 은 다른 프로젝트가 사용 → 개발 서버는 8082. 직접 빌드 시 `RCT_METRO_PORT=8082` 필요
- 실기기 빌드: `xcodebuild ... -allowProvisioningUpdates -allowProvisioningDeviceRegistration DEVELOPMENT_TEAM=ZHQJ79W867`
- 아이패드는 현재 Release 빌드(맥 없이 실행). 개인 무료 계정이면 7일 뒤 재설치 필요

## 규칙
- Neural DSP 로고·아이콘·에셋은 복사하지 않는다. 배치와 색감만 참고.
- 사용자 요청: 역할별로 다른 모델을 배정해 작업.
