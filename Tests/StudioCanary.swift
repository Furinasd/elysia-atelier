import AppKit
import SwiftUI
import WebKit
import AVFoundation

// Run through studio-canary.py. No production settings, startup scripts or sound.
@MainActor
@main enum StudioCanary {
    struct Failure: Error { let description: String; init(_ note: String) { description = note } }
    static let fm = FileManager.default
    static let dir = URL(fileURLWithPath: fm.currentDirectoryPath, isDirectory: true)
    static let out = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
    static func wait(_ ms: Int) async throws { try await Task.sleep(for: .milliseconds(ms)) }
    static func check(_ value: Bool, _ label: String) throws {
        if !value { throw Failure(label) }
        print("PASS", label)
    }
    static func count() throws -> Int {
        try String(contentsOf: dir.appendingPathComponent("launches"), encoding: .utf8).split(separator: "\n").count
    }
    static func make(_ name: String, legacy: Bool = false, splash: Bool = false) throws -> URL {
        let location = dir.appendingPathComponent(name)
        try fm.createDirectory(at: location, withIntermediateDirectories: false)
        var album = AlbumPreferences()
        album.autoLaunch = false
        album.splash = splash
        album.fav = ["letter","back","nocturne","moon"]
        try JSONEncoder().encode(album).write(to: location.appendingPathComponent("album.json"))
        if legacy {
            var prefs = ElysiaOptions()
            prefs.pic = "letter"; prefs.volume = 0.41; prefs.voice = true
            prefs.motion = 2; prefs.style = 1; prefs.finishClip = "ok"
            prefs.companionPaused = nil
            try JSONEncoder().encode(prefs).write(to: location.appendingPathComponent("elysia5.json"))
        }
        return location
    }
    static func main() {
        let app = NSApplication.shared
        let stage = CommandLine.arguments[2]
        app.setActivationPolicy(stage == "all" ? .accessory : .prohibited)
        app.finishLaunching()
        Task { @MainActor in
            do {
                try await models()
                if stage != "model" { try await studio(offscreen: stage == "offscreen") }
                print("Native atelier checks passed")
                exit(0)
            } catch {
                print("Native atelier failed", error); exit(1)
            }
        }
        app.run()
    }
    static func models() async throws {
        let blank = try make("blank")
        let build = ThemeModel(supportURL: blank)
        let local = Bundle.main.object(forInfoDictionaryKey: "AtelierInitialCompanion") as? String == "lively"
        try check(build.needsInvitation != local && build.options.companionship == (local ? "lively" : "daily"),
                  "bundle default \(local ? "local" : "public")")
        let disk = blank.appendingPathComponent("elysia5.json")
        let fresh = ThemeModel(supportURL: blank, firstStyle: nil)
        fresh.albumOpened()
        try check(fresh.needsInvitation && !LaunchThemedCodex.hasChoice(in: blank) && !fm.fileExists(atPath: disk.path),
                  "cold public preview leaves no choice")
        do { try fresh.chooseCompanion("invalid"); throw Failure("accepted invalid style") }
        catch is CocoaError {}
        try fresh.chooseCompanion("skip")
        try check(try ElysiaOptions.read(from: disk).companionship == "daily" && LaunchThemedCodex.hasChoice(in: blank),
                  "skip remembered by launcher")
        try check(ThemeModel(supportURL: blank, firstStyle: "lively").options.companionship == "daily",
                  "personal default never overrides choice")
        let old = try make("legacy", legacy: true)
        let oldFile = old.appendingPathComponent("elysia5.json")
        let original = try Data(contentsOf: oldFile)
        let model = ThemeModel(supportURL: old, firstStyle: nil)
        model.albumOpened()
        try check(try Data(contentsOf: oldFile) == original && model.needsInvitation && !LaunchThemedCodex.hasChoice(in: old),
                  "5.x upgrade stays read-only")
        model.options.motion = 0
        var other = try ElysiaOptions.read(from: oldFile)
        other.volume = 0.23; other.homePic = "moon"; other.companionPaused = true
        try JSONEncoder().encode(other).write(to: oldFile, options: .atomic)
        try model.chooseCompanion("gentle")
        other.companionship = "gentle"
        try check(try ElysiaOptions.read(from: oldFile) == other && model.options.motion == 0 && model.options.homePic == "moon",
                  "invitation writes only choice, preserves other window and unsaved draft")
        other.companionship = "lively"; other.finishClip = "giggle"
        try JSONEncoder().encode(other).write(to: oldFile, options: .atomic)
        try model.prepareElysiaV5()
        other.motion = 0
        try check(try ElysiaOptions.read(from: oldFile) == other, "apply merges latest disk changes")
        let personal = try make("local", legacy: true)
        let personalFile = personal.appendingPathComponent("elysia5.json")
        let beforeLocal = try Data(contentsOf: personalFile)
        let localModel = ThemeModel(supportURL: personal, firstStyle: "lively")
        try check(try !localModel.needsInvitation && Data(contentsOf: personalFile) == beforeLocal, "local upgrade defers writing")
        try localModel.prepareElysiaV5()
        var expected = try ElysiaOptions.decode(original)
        expected.companionship = "lively"
        try check(try ElysiaOptions.read(from: personalFile) == expected, "lively migration preserves 5.x settings")
        for file in ["album.json", "preferences.json", "elysia5.json"] {
            let root = try make("corrupt-" + file)
            let path = root.appendingPathComponent(file)
            let corrupt = Data("{".utf8)
            try corrupt.write(to: path)
            let bad = ThemeModel(supportURL: root, firstStyle: "lively")
            bad.requestSavedLaunch(); bad.albumOpened(); bad.applyTheme()
            do { try bad.prepareElysiaV5(); throw Failure("overwrote " + file) } catch is CocoaError {}
            try check(try Data(contentsOf: path) == corrupt && !bad.isBusy && count() == 0, "corrupt \(file) preserved, launch stopped")
        }
        for key in ["companionship", "companionPaused", "homePic", "dotPic", "greetClip", "finishClip"] {
            let root = try make("null-" + key, legacy: true)
            let path = root.appendingPathComponent("elysia5.json")
            var obj = try JSONSerialization.jsonObject(with: Data(contentsOf: path)) as! [String: Any]
            obj[key] = NSNull()
            let bytes = try JSONSerialization.data(withJSONObject: obj)
            try bytes.write(to: path)
            let bad = ThemeModel(supportURL: root, firstStyle: "lively")
            bad.requestSavedLaunch(); bad.albumOpened()
            do { try bad.prepareElysiaV5(); throw Failure("accepted null for " + key) } catch is CocoaError {}
            try check(try Data(contentsOf: path) == bytes && !bad.isBusy && count() == 0, "null \(key) stops launch without changing file")
        }
        let launched = try make("launch", legacy: true)
        let request = ThemeModel(supportURL: launched, firstStyle: nil)
        request.requestSavedLaunch(); request.albumOpened(); request.albumOpened()
        try check(try request.needsInvitation && count() == 0, "URL before opening waits for invitation")
        try request.chooseCompanion("lively")
        try await wait(300)
        request.requestSavedLaunch()
        try await wait(200)
        try check(try count() == 1 && !request.isBusy && LaunchThemedCodex.hasChoice(in: launched), "cold start launches once")
        let next = ThemeModel(supportURL: launched, firstStyle: nil)
        next.album.autoLaunch = true
        next.albumOpened(); next.requestSavedLaunch()
        try await wait(300)
        try check(try count() == 2 && !next.needsInvitation, "auto launch plus URL coalesces on return")
        let snapshots = try fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)
            .filter { $0.lastPathComponent.hasPrefix("snapshot-") }
        for folder in snapshots {
            let file = folder.appendingPathComponent("elysia5.json")
            let before = try Data(contentsOf: file)
            var expected = try ElysiaOptions.decode(before)
            let user = ThemeModel(supportURL: folder, firstStyle: nil)
            try check(try user.needsInvitation && Data(contentsOf: file) == before,
                      folder.lastPathComponent + " opens without a write")
            let personal = ThemeModel(supportURL: folder, firstStyle: "lively")
            try personal.prepareElysiaV5()
            expected.companionship = "lively"
            try check(try ElysiaOptions.read(from: file) == expected && LaunchThemedCodex.hasChoice(in: folder),
                      folder.lastPathComponent + " migrates without losing preferences")
            let publicAgain = ThemeModel(supportURL: folder, firstStyle: nil)
            try check(!publicAgain.needsInvitation && publicAgain.options == expected,
                      folder.lastPathComponent + " recognized after a second launch")
        }
        let sound = ThemeModel(supportURL: try make("audio"), firstStyle: "lively")
        try check(VoicePack.effects.count == 12, "twelve Moon Dew assets")
        for id in VoicePack.effects {
            let name = VoicePack.filename(id)
            let url = Bundle.main.resourceURL!.appendingPathComponent("Engine/assets/elysia-v5/" + name)
            let player = try AVAudioPlayer(contentsOf: url)
            try check(player.duration > 0.1 && player.numberOfChannels == 2 && sound.previewSound(name), "decode and start muted \(id)")
            sound.stopSound()
        }
        let originalOptions = sound.options
        let beforeMute = sound.previewed.count
        sound.toggleStudioMute()
        sound.auditionEffect("attention.wav")
        try check(!sound.previewSound("pageLive.wav") && sound.previewed.count == beforeMute &&
                  sound.album.muted && sound.options == originalOptions, "native mute blocks every cue and preserves Codex settings")
        sound.toggleStudioMute()
        try check(!sound.album.muted && sound.options == originalOptions && sound.previewSound("mark.wav"),
                  "studio unmute restores preview only")
        sound.stopSound()
        let start = sound.previewed.count
        sound.auditionEffect("attention.wav")
        sound.auditionEffect("attention.wav")
        try check(sound.previewed.count == start + 1, "second tap stops a bell")
        sound.auditionEffect("attention.wav")
        sound.auditionEffect("pageLive.wav")
        try check(Array(sound.previewed.suffix(2)) == ["attention.wav","pageLive.wav"] &&
                  sound.previewed.count == start + 3, "stopped or new effects can play")
        sound.stopSound()
        for name in [VoicePack.folder, VoicePack.legacyFolder] {
            guard fm.fileExists(atPath: dir.appendingPathComponent(name).path) else { print("SKIP", name); continue }
            let root = try make("pack-" + name)
            try fm.copyItem(at: dir.appendingPathComponent(name), to: root.appendingPathComponent(name))
            let pack = ThemeModel(supportURL: root, firstStyle: "lively")
            try check(pack.hasVoicePack && (pack.studioCaptions != nil) == (name == VoicePack.folder), "detect \(name)")
            for file in VoicePack.files {
                guard pack.previewSound(file) else { throw Failure("muted decode " + name + " " + file) }
                pack.stopSound()
            }
            try check(pack.previewed.count == VoicePack.files.count, "decode and start \(pack.previewed.count) muted voices \(name)")
            for _ in 1...2 {
                pack.audition("auto-greet") { pack.previewAutomaticVoice(greeting: true) }
            }
            try check(pack.previewed.count == VoicePack.files.count + 1, "same manual voice preview stops \(name)")
            pack.stopSound()
            pack.toggleStudioMute()
            try check(!pack.previewSound(VoicePack.filename("here")), "workshop mute covers voice \(name)")
            pack.toggleStudioMute()
            pack.options.companionship = "daily"
            if name == VoicePack.folder {
                for (hour, id) in [(5,"rest"), (6,"morning"), (11,"morning"), (12,"day"), (17,"day"), (18,"here"), (19,"here"), (20,"rest")] {
                    pack.previewAutomaticVoice(greeting:true, hour:hour)
                    try check(pack.previewed.last == VoicePack.filename(id), "daily sample \(hour)h → \(id)")
                    pack.stopSound()
                }
                pack.options.style = 1
                try check(!pack.usesTimedGreeting, "brief clips retain their rotation")
            } else {
                try check(!pack.usesTimedGreeting, "legacy voice pack retains its rotation")
            }
        }
    }

    static func studio(offscreen: Bool) async throws {
        let root = try make("web", legacy: true)
        let studioPack = dir.appendingPathComponent(VoicePack.folder)
        if fm.fileExists(atPath: studioPack.path) {
            try fm.copyItem(at: studioPack, to: root.appendingPathComponent(VoicePack.folder))
        }
        let settings = root.appendingPathComponent("elysia5.json")
        let saved = try Data(contentsOf: settings)
        let model = ThemeModel(supportURL: root, firstStyle: nil)
        model.options.mode = "day"
        model.options.style = 0
        model.options.voice = false
        let host = NSHostingView(rootView: AtelierRoot().environmentObject(model))
        let win = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1152, height: 762),
            styleMask: [.titled, .resizable, .closable, .fullSizeContentView], backing: .buffered, defer: false)
        win.titlebarAppearsTransparent = true; win.titleVisibility = .hidden
        win.title = "[Canary] 花笺工坊"
        win.contentView = host
        if offscreen {
            host.layoutSubtreeIfNeeded()
            try check(!win.isVisible && !NSApp.isActive, "no window shown or app activation")
        } else {
            win.center()
            win.makeKeyAndOrderFront(nil)
            NSApp.activate()
        }
        defer { model.stopSound(); win.orderOut(nil) }
        func webView(_ view: NSView) -> WKWebView? {
            if let web = view as? WKWebView { return web }
            return view.subviews.lazy.compactMap(webView).first
        }
        try await wait(offscreen ? 1_400 : 800)
        guard let web = webView(host) else { throw Failure("WKWebView") }
        func js(_ code: String) async throws -> String {
            let result = try await web.evaluateJavaScript("JSON.stringify(" + code + ")")
            return result as? String ?? ""
        }
        func click(_ query: String) async throws {
            let q = "document.querySelector('\(query)')"
            guard try await js("!!\(q) && !\(q).disabled") == "true" else { throw Failure("button " + query) }
            _ = try await js(q + ".click()")
            try await wait(145)
        }
        func shot(_ name: String) async throws {
            try await wait(460)
            let config = WKSnapshotConfiguration()
            config.snapshotWidth = NSNumber(value: Int(web.bounds.width))
            if offscreen {
                // WebKit may have deferred painting hidden images. The first
                // offscreen snapshot asks for a paint, not a visible display.
                _ = try await web.takeSnapshot(configuration: config)
                try await wait(360)
            }
            let image = try await web.takeSnapshot(configuration: config)
            guard let tiff = image.tiffRepresentation, let bitmap = NSBitmapImageRep(data: tiff),
                  let png = bitmap.representation(using: .png, properties: [:]) else { throw Failure("snapshot " + name) }
            try png.write(to: out.appendingPathComponent(name + ".png"))
        }
        let first = try await js("[document.querySelectorAll('#panel[open] .invitation').length,document.querySelectorAll('[data-companion]').length,document.querySelector('[data-act=chooseCompanion]').disabled]")
        try check(first == "[1,3,true]" && model.needsInvitation, "real WKWebView public first choice after skipped intro")
        try await shot("studio-first")
        let selected = offscreen ? "daily" : "lively"
        if offscreen {
            try check(try await js("document.hidden") == "true", "inactive WebKit document")
            try await click("[data-companion=lively]")
            _ = try await js("window.webkit.messageHandlers.atelier.postMessage({action:'play',id:'attention'})")
            try await wait(240)
            try check(try model.previewed.isEmpty && Data(contentsOf: settings) == saved,
                      "background preview request neither plays nor saves")
            win.setContentSize(NSSize(width: 820, height: 620))
            try await shot("studio-first-narrow")
            win.setContentSize(NSSize(width: 1152, height: 762))
            try await click("[data-act=skipChoice]")
        } else {
            for (style, cue, n) in [("daily","page.wav",1), ("lively","pageLive.wav",4), ("gentle","pageSoft.wav",1)] {
                try await click("[data-companion=\(style)]")
                let start = model.previewed.count
                try await click("[data-trial=\"3\"]")
                if style == "lively" { try await shot("studio-trial") }
                try await wait(1710)
                let seen = Array(model.previewed.dropFirst(start))
                print("preview", style, seen)
                try check(seen == Array(repeating: cue, count: n), "muted WK to native \(style) \(n) cues")
                try check(try Data(contentsOf: settings) == saved && model.needsInvitation, "preview \(style) makes no edits")
            }
            try await click("[data-companion=lively]")
            if model.hasVoicePack {
                let start = model.previewed.count
                try await click("[data-act=sampleLine]")
                try await click("[data-act=sampleLine]")
                try check(try Array(model.previewed.dropFirst(start)) == [VoicePack.filename("miss")] &&
                          !model.options.voice && Data(contentsOf: settings) == saved,
                          "one manual voice while automatic greeting is off, tap again stops")
            }
            try await click("[data-act=chooseCompanion]")
        }
        var expected = try ElysiaOptions.decode(saved)
        expected.companionship = selected
        try check(try ElysiaOptions.read(from: settings) == expected && !model.needsInvitation && count() == 2, "choose in WebKit, auto-launch off")
        try check(try await js("getComputedStyle(document.querySelector('#paint .plate')).overflow") == "\"visible\"",
                  "daytime letter painting preserves the crown and frame")
        try await shot("studio-day")
        try await click("[data-act=sounds]")
        let effectStart = model.previewed.count
        try await click("[data-sfx=attention]")
        try await click("[data-sfx=attention]")
        let effects = Array(model.previewed.dropFirst(effectStart))
        try check(effects == (offscreen ? [] : ["attention.wav"]), offscreen ? "no hidden effects" : "tap to stop in WebKit effects")
        try await shot("studio-sounds")
        try await click("#panel [data-act=close]")
        model.options.mode = "night"
        try await wait(180)
        try await shot("studio-night")
        try await click("[data-act=companion]")
        win.setContentSize(NSSize(width: 820, height: 620))
        try await shot("studio-compact")
        try await click("[data-companion=daily]")
        try await click("#panel [data-act=close]")
        try check(model.options.companionship == selected, "dismiss preview retains user choice")
        try await click("[data-act=companion]")
        try await click("[data-companion=gentle]")
        try await click("[data-pause-companion]")
        try await click("[data-act=chooseCompanion]")
        let draft = offscreen ? selected : "gentle"
        try check(try model.options.companionship == draft && model.options.companionPaused == true &&
                  ElysiaOptions.read(from: settings) == expected, "style and pause stay in draft until Apply")
        win.setContentSize(NSSize(width: 1152, height: 762))
        model.showAdvanced = true
        try await wait(600)
        for width in [1152, 820] {
            win.setContentSize(NSSize(width: width, height: width == 820 ? 620 : 762))
            try await wait(460)
            host.layoutSubtreeIfNeeded()
            guard let bitmap = host.bitmapImageRepForCachingDisplay(in: host.bounds) else { throw Failure("advanced bitmap") }
            host.cacheDisplay(in: host.bounds, to: bitmap)
            guard let png = bitmap.representation(using: .png, properties: [:]) else { throw Failure("advanced PNG") }
            try png.write(to: out.appendingPathComponent("studio-advanced-\(width).png"))
        }
        model.showAdvanced = false
        try await wait(180)
        if offscreen {
            try check(model.previewed.isEmpty && !win.isVisible && !NSApp.isActive, "no sound or visible activation")
            return
        }
        let prior = try make("prior", legacy: true)
        let beforeRestart = try Data(contentsOf: prior.appendingPathComponent("elysia5.json"))
        let upgrading = ThemeModel(supportURL: prior, firstStyle: nil)
        upgrading.hasClient = true
        upgrading.requestSavedLaunch(); upgrading.albumOpened()
        try upgrading.chooseCompanion("lively")
        try await wait(400)
        guard let sheet = win.attachedSheet else { throw Failure("restart sheet") }
        win.endSheet(sheet, returnCode: .alertFirstButtonReturn)
        try await wait(450)
        try check(try !upgrading.isBusy && upgrading.needsInvitation && count() == 2 &&
                  Data(contentsOf: prior.appendingPathComponent("elysia5.json")) == beforeRestart, "cancelled restart leaves 5.x intact")
    }
}
