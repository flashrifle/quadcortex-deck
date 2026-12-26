import CoreMIDI
import ExpoModulesCore

public class QcMidiModule: Module {
  private var client = MIDIClientRef()
  private var port = MIDIPortRef()
  private var inputPort = MIDIPortRef()
  private var connectedSources = Set<MIDIEndpointRef>() // 메인 스레드에서만 읽고 쓴다
  private var isReady = false

  public func definition() -> ModuleDefinition {
    Name("QcMidi")
    Events("onDevicesChanged", "onMidiMessage", "onMidiRaw")

    OnCreate {
      // CoreMIDI 알림은 클라이언트를 만든 스레드의 run loop 로 온다. 핫플러그가 확실히 오도록 메인에서 만든다.
      if Thread.isMainThread {
        self.setUp()
      } else {
        DispatchQueue.main.sync { self.setUp() }
      }
    }

    OnDestroy {
      if self.client != 0 {
        MIDIClientDispose(self.client) // 포트도 함께 해제된다
        self.client = 0
        self.port = 0
        self.inputPort = 0
        self.connectedSources.removeAll()
        self.isReady = false
      }
    }

    Function("getDestinations") { () -> [[String: Any]] in
      (0..<MIDIGetNumberOfDestinations()).map { index in
        let endpoint = MIDIGetDestination(index)
        var name: Unmanaged<CFString>?
        MIDIObjectGetStringProperty(endpoint, kMIDIPropertyDisplayName, &name)
        var id: Int32 = 0
        MIDIObjectGetIntegerProperty(endpoint, kMIDIPropertyUniqueID, &id)
        return ["id": Int(id), "name": (name?.takeRetainedValue() as String?) ?? "MIDI \(index + 1)"]
      }
    }

    // 2~3바이트 채널 메시지 하나를 보낸다. 성공하면 true.
    Function("send") { (destinationId: Int, bytes: [Int]) -> Bool in
      guard self.isReady,
        let uniqueId = Int32(exactly: destinationId),
        let data = QcMidiModule.channelMessage(bytes)
      else { return false }

      var object = MIDIObjectRef()
      var type = MIDIObjectType.other
      guard MIDIObjectFindByUniqueID(uniqueId, &object, &type) == noErr,
        type == .destination || type == .externalDestination
      else { return false }

      var list = MIDIPacketList()
      return withUnsafeMutablePointer(to: &list) { listPtr -> Bool in
        let packet = MIDIPacketListInit(listPtr)
        // 3바이트 이하라 MIDIPacketList 한 개 크기 안에 항상 들어간다
        _ = MIDIPacketListAdd(listPtr, MemoryLayout<MIDIPacketList>.size, packet, 0, data.count, data)
        return MIDISend(self.port, object, listPtr) == noErr
      }
    }
  }

  private func setUp() {
    let clientStatus = MIDIClientCreateWithBlock("QcDeck" as CFString, &client) { [weak self] notification in
      if notification.pointee.messageID == .msgSetupChanged {
        self?.connectSources()
        self?.sendEvent("onDevicesChanged", [:])
      }
    }
    guard clientStatus == noErr else {
      NSLog("QcMidi: MIDIClientCreate failed (\(clientStatus))")
      return
    }
    let portStatus = MIDIOutputPortCreate(client, "QcDeckOut" as CFString, &port)
    guard portStatus == noErr else {
      NSLog("QcMidi: MIDIOutputPortCreate failed (\(portStatus))")
      return
    }
    isReady = true
    setUpInput()
  }

  /// QC 가 보내는 MIDI 를 받는다. 입력이 실패해도 출력은 그대로 쓴다.
  private func setUpInput() {
    let status = MIDIInputPortCreateWithProtocol(client, "QcDeckIn" as CFString, ._1_0, &inputPort) { [weak self] eventList, _ in
      // CoreMIDI 수신 스레드에서 불린다. sendEvent 는 JS 쪽으로 넘기기만 한다.
      for bytes in QcMidiModule.channelMessages(in: eventList) {
        self?.sendEvent("onMidiMessage", ["bytes": bytes])
      }
      // 진단용: 형식과 관계없이 받은 UMP 워드를 그대로 넘긴다 (SysEx 등 확인용)
      for hex in QcMidiModule.rawPackets(in: eventList) {
        self?.sendEvent("onMidiRaw", ["hex": hex])
      }
    }
    guard status == noErr else {
      NSLog("QcMidi: MIDIInputPortCreate failed (\(status))")
      return
    }
    connectSources()
  }

  /// 아직 연결하지 않은 소스를 모두 입력 포트에 연결한다. 사라진 소스는 목록에서 뺀다.
  private func connectSources() {
    guard inputPort != 0 else { return }
    let current = Set((0..<MIDIGetNumberOfSources()).map { MIDIGetSource($0) })
    for source in current.subtracting(connectedSources) where MIDIPortConnectSource(inputPort, source, nil) == noErr {
      connectedSources.insert(source)
    }
    connectedSources.formIntersection(current)
  }

  /// UMP(MIDI 1.0 프로토콜) 묶음에서 채널 보이스 메시지(타입 0x2)만 2~3바이트로 꺼낸다.
  static func channelMessages(in eventList: UnsafePointer<MIDIEventList>) -> [[Int]] {
    var messages: [[Int]] = []
    for packet in eventList.unsafeSequence() {
      let count = Int(packet.pointee.wordCount)
      withUnsafeBytes(of: packet.pointee.words) { raw in
        let words = raw.bindMemory(to: UInt32.self)
        for i in 0..<min(count, words.count) {
          let word = words[i]
          guard word >> 28 == 0x2 else { continue }
          let status = Int((word >> 16) & 0xFF)
          let data1 = Int((word >> 8) & 0x7F)
          let data2 = Int(word & 0x7F)
          // Program Change(0xC_)와 Channel Pressure(0xD_)는 데이터 바이트가 하나
          let isShort = (0xC0...0xDF).contains(status)
          messages.append(isShort ? [status, data1] : [status, data1, data2])
        }
      }
    }
    return messages
  }

  /// 패킷마다 UMP 워드를 16진수 문자열로 만든다
  /// 클럭(F8)과 Active Sensing(FE)은 계속 오므로 뺀다.
  static func rawPackets(in eventList: UnsafePointer<MIDIEventList>) -> [String] {
    eventList.unsafeSequence().compactMap { packet in
      let count = Int(packet.pointee.wordCount)
      return withUnsafeBytes(of: packet.pointee.words) { raw -> String? in
        let words = raw.bindMemory(to: UInt32.self)
        let used = (0..<min(count, words.count)).map { words[$0] }
        guard let first = used.first else { return nil }
        let isRealtimeNoise = first >> 28 == 0x1 && [0xF8, 0xFE].contains((first >> 16) & 0xFF)
        return isRealtimeNoise ? nil : used.map { String(format: "%08X", $0) }.joined(separator: " ")
      }
    }
  }

  /// 상태 바이트 0x80~0xEF + 데이터 바이트 0~127 로 된 2~3바이트 채널 메시지만 허용한다.
  static func channelMessage(_ bytes: [Int]) -> [UInt8]? {
    guard (2...3).contains(bytes.count),
      (0x80...0xEF).contains(bytes[0]),
      bytes.dropFirst().allSatisfy({ (0...0x7F).contains($0) })
    else { return nil }
    return bytes.map { UInt8($0) }
  }
}
