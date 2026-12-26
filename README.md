# quadcortex-deck

아이폰·아이패드를 Quad Cortex mini의 MIDI 컨트롤러로 쓰는 개인용 앱. (Neural DSP와 무관한 비공식 앱)

## 실행 (맥 + Xcode 필요, Expo Go 불가)

    npm install
    npm run ios      # 아이폰/아이패드를 맥에 연결하고 선택

설치 후 기기와 QC mini를 USB-C로 연결합니다(라이트닝 기기는 USB 어댑터 필요). 앱의 CH 값은 QC의 MIDI 채널과 맞춰야 합니다.
맥에서 분리하면 개발 빌드는 Metro 서버가 필요하므로, 단독 실행은 `npm run ios -- --configuration Release`.

## QC 설정

Settings > Device > MIDI 에서 **MIDI Over USB** 를 켭니다. **Ignore Duplicate PC** 는 끄는 것을 권장합니다.

## 제한

- 모드 탭은 본체의 기본 모드 슬롯(Preset/Scene/Stomp) 기준입니다.

- 본체 상태를 읽지 않는 단방향 전송이라, 본체에서 직접 바꾸면 화면과 달라질 수 있습니다.
- 앱을 켠 직후의 프리셋(1A)/모드(Scene)는 본체와 다를 수 있습니다.
