// Standalone offline check. No recordings or network connection required.
// xcrun swiftc Sources/VoicePack.swift Tests/VoiceMaster.swift -o /tmp/VoiceMaster && /tmp/VoiceMaster
import Foundation

@main enum VoiceMasterTest {
    static func main() throws {
        precondition(VoicePack.ids.count == 16 && VoicePack.files.count == VoicePack.ids.count)
        precondition(VoicePack.files.allSatisfy { $0.hasSuffix(".wav") })
        precondition(VoicePack.legacyName("welcome.wav") == "welcome.mp3")
        for x in [[0.1], [Double](repeating: 0, count: 44100)] {
            do {
                _ = try VoicePack.master(x, tilt: 0)
                preconditionFailure("Truncated or silent sample was accepted")
            } catch CocoaError.fileReadCorruptFile {}
        }
        // Two takes of the same phrase, with an emphatic syllable and a pause.
        let phrase = (0..<44100).map { i -> Double in
            let level = i < 17640 ? 0.18 : i < 22050 ? 0 : 0.48
            return level * sin(Double(i) * 2 * .pi * 520 / 44100)
        }
        let quiet = try VoicePack.master(phrase.map { $0 * 0.2 }, tilt: 0)
        let loud = try VoicePack.master(phrase, tilt: 0)
        precondition(zip(quiet, loud).allSatisfy { abs($0 - $1) < 0.00001 })
        precondition(loud.first == 0 && loud.last == 0 && loud[17640..<22050].allSatisfy { $0 == 0 })
        let first = loud[4410..<13230].map(abs).max()!
        let second = loud[26460..<35280].map(abs).max()!
        precondition(second > first && second / first < 2.2)
        precondition(loud.allSatisfy { abs($0) < 0.56 })
        print("Voice mastering passed: level, dynamics, peak, fades, silence and truncated input.")
    }
}
