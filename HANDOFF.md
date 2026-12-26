# 인계 메모 (2026-12-26)

멀티이펙터용 MIDI 컨트롤러(QC mini / Fractal / ToneX) (Expo SDK 58 + 로컬 CoreMIDI 모듈, 아이폰/아이패드, USB-C).

## 된 것
- MIDI 송신(`src/midi`), 네이티브 모듈(`modules/qc-midi`, 송신+수신), 적응형 UI(`App.tsx`, `src/ui`)
- 코드 리뷰 반영: 바이트·채널 범위 검증, CC#47 명시 매핑, Swift 목적지 확인·실패 처리·메인 스레드 클라이언트
- Setlist 선택 상자(`src/ui/OptionSelect.tsx`). 실기기 확인: CC32 0 = Factory, 1 = My Presets
- 프리셋 표기 뱅크당 4개(1A~64D)
- 장비 템플릿(`src/devices`): QC mini, Fractal FM9·FM3·Axe-Fx III·AM4, ToneX Pedal·ONE+. 값은 공식 매뉴얼 기준
  - Fractal 씬·튜너·탭 CC 는 사용자 지정(CC 설정 화면). ToneX 블록 5개 켜고 끄기
  - 설정 저장(`src/settings/useStoredState.ts`, expo-sqlite kv-store): 장비, 채널, Fractal CC, 출력 장치 이름
- 공연 모드(곡 단위 세트리스트, `src/setlist`, `src/ui/ShowMode.tsx` 등. QC 서브 세션 작성). 헤더 SHOW 버튼
- 씬·스톰프 8개 한 화면 배치(페이지 버튼 없음). 표기는 QC mini 와 같은 A~D + I/II 유지(사용자 결정)
- 테스트 53건, 타입체크, 린트 통과. 아이패드 Release 빌드 설치(실사용 확인 전)

## 확인된 한계
- QC mini는 본체 변경(프리셋/씬/모드)을 MIDI로 내보내지 않는다. SysEx 포함 원본 수신으로 확인.
  발판·On Preset Load 에 직접 넣은 메시지만 들어온다 (예: 발판 C 에 CC43 값 2 → 앱이 씬 C 로 이동).
- 블록 파라미터 직접 제어 불가. EXP(CC#1/2 추정, 미확인)에 연결하는 우회만 가능.

## 남은 것
- 튜너: 앱에서 눌러도 QC 튜너가 안 뜬 적 있음. 진단 줄로 원인 확인 필요
- 진단 줄 2줄(App.tsx 하단)은 확인용. 정리 시 네이티브 onMidiRaw 도 함께 지울 것
- Fractal·ToneX 는 실기기 미확인 (ToneX 튜너·탭 "Toggle" 값, iOS USB 인식 등)
- 공연 모드: 프리셋 직후 씬 CC 가 QC 에서 무시되는지 확인. 필요하면 지연 전송
- 장비별 출력 설정(rig): 지금 sendBatch 는 현재 고른 장비 큐만 보냄. 장비→출력 장치+채널 설정 후 여러 장비 동시 전송
- BLE MIDI 페어링 화면(CABTMIDICentralViewController), 아이패드 가로 허용, 앱 이름 변경

## 빌드 메모
- 8081 은 다른 프로젝트가 사용 → 개발 서버는 8082. 직접 빌드 시 `RCT_METRO_PORT=8082` 필요
- 실기기 빌드: `xcodebuild ... -allowProvisioningUpdates -allowProvisioningDeviceRegistration DEVELOPMENT_TEAM=ZHQJ79W867`
- 아이패드는 현재 Release 빌드(맥 없이 실행). 개인 무료 계정이면 7일 뒤 재설치 필요

## 규칙
- Neural DSP 로고·아이콘·에셋은 복사하지 않는다. 배치와 색감만 참고.
- 사용자 요청: 역할별로 다른 모델을 배정해 작업.
