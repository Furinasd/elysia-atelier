import AVFoundation
import CryptoKit
import Foundation

enum VoicePack {
    static let folder = "voices-v2"
    static let legacyFolder = "voices-v1"
    // One recording set (真我·人之律者). IDs remain stable for locally saved choices.
    // Timings are seconds in the decoded 44.1 kHz source, tilt is in dB.
    struct Clip {
        let id: String
        let source: Int
        let start, end, tilt: Double
    }
    static let clips = [
        Clip(id: "welcome", source: 107, start: 0.012, end: 1.66, tilt: 0),
        Clip(id: "finish", source: 42, start: 3.035, end: 4.74, tilt: 0),
        Clip(id: "short", source: 107, start: 0, end: 0.675, tilt: 0),
        Clip(id: "ok", source: 42, start: 0.015, end: 0.537, tilt: 0),
        Clip(id: "morning", source: 24, start: 0, end: 1.978, tilt: -2.5),
        Clip(id: "day", source: 110, start: 0, end: 1.826, tilt: -1),
        Clip(id: "here", source: 50, start: 2.738, end: 4.3, tilt: -2),
        Clip(id: "found", source: 113, start: 0, end: 1.54, tilt: 1.25),
        Clip(id: "hi", source: 51, start: 3.115, end: 3.966, tilt: -1.5),
        Clip(id: "mhm", source: 43, start: 0, end: 0.77, tilt: 0),
        Clip(id: "praise", source: 43, start: 3.885, end: 5.751, tilt: -0.5),
        Clip(id: "giggle", source: 25, start: 3.38, end: 3.96, tilt: -2),
        Clip(id: "rely", source: 111, start: 0, end: 1.394, tilt: 0.5),
        Clip(id: "rest", source: 41, start: 1.01, end: 2.16, tilt: -1.5),
        Clip(id: "ears", source: 122, start: 1.91, end: 3.26, tilt: -0.5),
        Clip(id: "miss", source: 109, start: 0, end: 1.577, tilt: 0.5),
    ]
    private static let recordings: [Int: (file: String, sha: String)] = [
        24: ("534ee702f982ff5dd09f24498ddaa939_1414654968800227658.mp3",
              "1692c420699c5d4bba10b0bb77f31bb8576361845450491b0d80007d1a1bf40d"),
        25: ("a077838af25f1c6ee60ca0c3328d95c8_5575113055189490564.mp3",
              "079dacf54934c2decf5166ad5943354cbd9415a500bced2bfffa3729f2518779"),
        41: ("956f92f1c81733891d17cdc1d0f05a7e_3230448489889435567.mp3",
              "10692c1a71385129db6c6c50612d2727e311e98e6714601bd7e91b92c919ca05"),
        42: ("634ded323ab9d6b97d7aadb93406d97d_7296224592737490983.mp3",
              "21cfdde5def33c174f4bfd2f9aa9d78504d9783287c974c63b0a332947cb4fd5"),
        43: ("31bc786d51bbcd72636242b691ebb0b4_9111371704866498709.mp3",
              "878ceadcc96ad4d49ca0459351141a02747139b64dd7fb743254cfb5c25e727e"),
        50: ("22b646997761f56ba619065a0d2f93ea_4042749001618318805.mp3",
              "141c56693c83132da3497656a18949a14b5c9271e93861a75622a50d53db8530"),
        51: ("2362b3379d98d7c372e60dee2ae8bc5f_7592805139191082121.mp3",
              "cb0a195517e11a3f91c9b8413cc423302eba5357f9cd2c5b98323d60e0c87542"),
        107: ("30bf398a0af4a8cdad181228a4397201_7647880488489144072.mp3",
              "c2a6246f97ceea3415cb98b5a2ebd89a1a39ebd9f44d539a6b0d911d5e37a91d"),
        109: ("74b1e1033e415bde4a520c3afe13c26c_2548824640429951008.mp3",
              "e76736fcd4145c75df605770532557eaf3209143f1713606ca0195f200f9d1f8"),
        110: ("abcf29109f3ad22c796760463e12749b_450426025620274983.mp3",
              "b7f8cd25ac72e7b2cf35164cc40431b5ac1ad956f057b3b747f755f769c6cea7"),
        111: ("81e2b3c2d25a1ecdad606872fe40b402_6783863564614021751.mp3",
              "435129b8fde5735b994f30f0ca803ae5937c9d986fa3fb95c3db88fff3bcc906"),
        113: ("0dcecac7518b4e725b712a6a3e1be574_7629152633378746595.mp3",
              "abe4abdc6cf9fa61194a83b6070448b33619df60a7bd66ca072d01b35ab08798"),
        122: ("32e07af2da8f759be43b028cf017088a_3229478391363807456.mp3",
              "2b2c41f98d70e4b1eb0e428f293a173237691196ef74ca925b23b85ddf0a0940"),
    ]
    static let ids = Set(clips.map(\.id))
    static let files = clips.map { filename($0.id) }
    static let effects: Set<String> = ["bloom", "paper", "wax", "star", "close", "mark", "hello", "done", "attention", "page", "pageLive", "pageSoft"]
    static func filename(_ id: String) -> String { id + ".wav" }
    static func legacyName(_ file: String) -> String { file == "welcome.wav" ? "welcome.mp3" : file }

    static func available(in root: URL, legacy: Bool) -> Bool {
        let dir = root.appendingPathComponent(legacy ? legacyFolder : folder)
        return files.allSatisfy { file in
            FileManager.default.fileExists(atPath: dir.appendingPathComponent(legacy ? legacyName(file) : file).path)
        }
    }

    private static func download(_ name: String, digest: String, to file: URL) async throws {
        let url = URL(string: "https://act-upload.mihoyo.com/bh3-wiki/2025/02/04/75216984/" + name)!
        let (data, response) = try await URLSession.shared.data(from: url)
        guard (response as? HTTPURLResponse)?.statusCode == 200,
              SHA256.hash(data: data).map({ String(format: "%02x", $0) }).joined() == digest
        else { throw URLError(.cannotDecodeContentData) }
        try data.write(to: file)
    }

    // K-weighting at 44.1 kHz. Prefix sums at 10 ms intervals support both
    // 400 ms gated loudness and shorter syllable windows during installation.
    private static func energy(_ x: [Double]) -> [Double] {
        func filter(_ input: [Double], _ b0: Double, _ b1: Double, _ b2: Double,
                    _ a1: Double, _ a2: Double) -> [Double] {
            var u = 0.0, v = 0.0
            return input.map { sample in
                let y = sample * b0 + u
                u = sample * b1 - y * a1 + v
                v = sample * b2 - y * a2
                return y
            }
        }
        let shelf = filter(x, 1.53084123005, -2.65097999515, 1.16907907992, -1.66365511326, 0.71259542807)
        let weighted = filter(shelf, 1, -2, 1, -1.98916967363, 0.98919903579)
        var total = 0.0, sums = [0.0]
        for (i, y) in weighted.enumerated() {
            total += y * y
            if (i + 1) % 441 == 0 { sums.append(total) }
        }
        return sums
    }

    private static func loudness(_ sums: [Double]) throws -> Double {
        let powers = stride(from: 40, to: sums.count, by: 10).map { (sums[$0] - sums[$0 - 40]) / 17640 }
        let audible = powers.filter { $0 > 1.1725e-7 }
        guard !audible.isEmpty else { throw CocoaError(.fileReadCorruptFile) }
        let gate = audible.reduce(0, +) / Double(audible.count) / 10
        let gated = audible.filter { $0 >= gate }
        return 10 * log10(gated.reduce(0, +) / Double(gated.count)) - 0.691
    }

    // Bake the curve once. Never raise silence or run a compressor in the renderer.
    static func master(_ samples: [Double], tilt: Double) throws -> [Double] {
        guard samples.count >= 17640 else { throw CocoaError(.fileReadCorruptFile) }
        var low = 0.0
        let shelf = pow(10, tilt / 20) - 1
        var x = samples.map { value in
            low += 0.36 * (value - low)
            return value + (value - low) * shelf
        }
        for i in 0..<441 {
            let fade = 0.5 - 0.5 * cos(Double.pi * Double(i) / 440)
            x[i] *= fade
            x[x.count - 1 - i] *= fade
        }
        let sums = energy(x)
        let threshold = try loudness(sums) - 1
        let reduction = (6..<sums.count).map { i -> Double in
            let power = (sums[i] - sums[i - 6]) / 2646
            return min(6, max(0, (10 * log10(max(power, 1e-12)) - 0.691 - threshold) * 0.83))
        }
        // Smooth over 80 ms around the syllable, then interpolate between steps.
        let curve = reduction.indices.map { i -> Double in
            var sum = 0.0
            for j in (i - 4)...(i + 3) { sum += reduction[min(max(0, j), reduction.count - 1)] }
            return pow(10, -sum / 160)
        }
        for i in x.indices {
            let t = min(Double(curve.count - 1), max(0, Double(i) / 441 - 3.5))
            let j = Int(t)
            x[i] *= curve[j] + (curve[min(j + 1, curve.count - 1)] - curve[j]) * (t - Double(j))
        }
        let gain = pow(10, (-21.5 - (try loudness(energy(x)))) / 20)
        guard x.allSatisfy({ abs($0 * gain) < 0.56 }) else { throw CocoaError(.fileReadCorruptFile) }
        return x.map { $0 * gain }
    }

    static func render(_ clip: Clip, from file: URL, to url: URL) throws {
        let source = try AVAudioFile(forReading: file)
        let format = source.processingFormat
        let rate = format.sampleRate
        let start = Int((clip.start * rate).rounded()), end = Int((clip.end * rate).rounded())
        guard rate == 44100, format.channelCount == 1, end > start,
              let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(end - start))
        else { throw CocoaError(.fileReadCorruptFile) }
        source.framePosition = AVAudioFramePosition(start)
        try source.read(into: buffer)
        guard buffer.frameLength == buffer.frameCapacity, let samples = buffer.floatChannelData?[0]
        else { throw CocoaError(.fileReadCorruptFile) }
        let result = try master((0..<(end - start)).map { Double(samples[$0]) }, tilt: clip.tilt)
        for i in result.indices { samples[i] = Float(result[i]) }
        let output = try AVAudioFile(forWriting: url, settings: [
            AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: rate,
            AVNumberOfChannelsKey: 1, AVLinearPCMBitDepthKey: 16,
            AVLinearPCMIsFloatKey: false, AVLinearPCMIsBigEndianKey: false
        ])
        try output.write(from: buffer)
    }

    static func install(in root: URL) async throws {
        let fm = FileManager.default
        let staging = root.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try fm.createDirectory(at: staging, withIntermediateDirectories: true)
        defer { try? fm.removeItem(at: staging) }
        for (id, clips) in Dictionary(grouping: clips, by: \.source) {
            guard let recording = recordings[id] else { throw CocoaError(.fileReadCorruptFile) }
            let file = staging.appendingPathComponent(recording.file)
            try await download(recording.file, digest: recording.sha, to: file)
            for clip in clips {
                try render(clip, from: file, to: staging.appendingPathComponent(filename(clip.id)))
            }
            try fm.removeItem(at: file)
        }
        // Publish only a complete set. A failed upgrade leaves the v1 pack untouched.
        let destination = root.appendingPathComponent(folder, isDirectory: true)
        if fm.fileExists(atPath: destination.path) {
            _ = try fm.replaceItemAt(destination, withItemAt: staging, backupItemName: "voices-backup-" + UUID().uuidString,
                                     options: .withoutDeletingBackupItem)
        } else {
            try fm.moveItem(at: staging, to: destination)
        }
    }
}
