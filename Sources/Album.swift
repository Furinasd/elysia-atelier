import SwiftUI
import WebKit
import UniformTypeIdentifiers

struct AlbumPreferences: Codable, Equatable {
    static let pictures: Set<String> = ["back", "letter", "morning", "reading", "heart", "moon", "cat"]
    static let images = pictures.union(["billet", "nocturne"])
    var autoLaunch = true
    var splash = true
    var splashSound = false
    var byTime = false
    var muted = false
    var fav: [String] = []
    var opened: [Int] = []
    var secret = false

    static func decode(_ data: Data) throws -> Self {
        let result = try JSONDecoder().decode(Self.self, from: data)
        guard Set(result.fav).isSubset(of: images), result.fav.count <= images.count,
              result.opened.count <= 7, result.opened.allSatisfy((0...6).contains)
        else { throw CocoaError(.fileReadCorruptFile) }
        return result
    }

    static func picture(at time: Date) -> String {
        let clock = Calendar.current
        switch clock.component(.hour, from: time)*60 + clock.component(.minute, from: time) {
        case 420..<570: return "morning"
        case 570..<810: return "letter"
        case 810..<960: return "reading"
        case 960..<1110: return "back"
        case 1110..<1320: return "heart"
        default: return "moon"
        }
    }
}

struct AtelierRoot: View {
    @EnvironmentObject var model: ThemeModel
    @Environment(\.scenePhase) var phase

    var body: some View {
        ZStack {
            AlbumView(model: model, visible: !model.showAdvanced && phase == .active)
                .ignoresSafeArea(.container, edges: .top)
                .opacity(model.showAdvanced ? 0 : 1)
                .allowsHitTesting(!model.showAdvanced)
                .accessibilityHidden(model.showAdvanced)
            if model.showAdvanced { ContentView() }
        }
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.didBecomeActiveNotification)) { _ in
            model.refreshOptions()
        }
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.didResignActiveNotification)) { _ in
            model.stopSound()
        }
        .onDisappear { model.stopSound() }
    }
}

struct AlbumSnapshot: Encodable, Equatable {
    let options: ElysiaOptions
    let album: AlbumPreferences
    let isElysia, dark, still, busy, needsInvitation: Bool
    let status: String
    let hasVoicePack, easterEggs: Bool
    let studioCaptions: [String: String]?
    let studioDurations: [String: Double]?

    @MainActor init(model: ThemeModel, dark: Bool, still: Bool) {
        self.options = model.options
        self.album = model.album
        self.isElysia = model.isElysia
        self.needsInvitation = model.isElysia && model.needsInvitation
        self.dark = dark
        self.still = still
        self.busy = model.isBusy
        self.status = model.status
        self.hasVoicePack = model.hasVoicePack
        self.studioCaptions = model.studioCaptions
        self.studioDurations = model.studioCaptions == nil ? nil :
            Dictionary(uniqueKeysWithValues: VoicePack.clips.map { ($0.id, $0.end - $0.start) })
        self.easterEggs = model.easterEggs
    }
}

// Only signed, bundled content can load in this web view. No custom browser
// scheme, network endpoint, cross-window state, or file paths from JavaScript.
struct AlbumView: NSViewRepresentable {
    @ObservedObject var model: ThemeModel
    @Environment(\.colorScheme) var scheme
    @Environment(\.accessibilityReduceMotion) var reduced
    let visible: Bool

    func makeCoordinator() -> Coordinator { Coordinator(model: model) }

    func makeNSView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.userContentController.add(context.coordinator, name: "atelier")
        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = context.coordinator
        web.allowsMagnification = false
        web.loadFileURL(context.coordinator.page, allowingReadAccessTo: context.coordinator.assets)
        return web
    }

    func updateNSView(_ web: WKWebView, context: Context) {
        let observer = context.coordinator
        if observer.visible && !visible && observer.ready {
            web.evaluateJavaScript("window.stopAtelier?.()")
        }
        observer.visible = visible
        observer.snapshot = AlbumSnapshot(model: model, dark: scheme == .dark, still: reduced)
        observer.render(web)
    }

    static func dismantleNSView(_ web: WKWebView, coordinator: Coordinator) {
        web.configuration.userContentController.removeScriptMessageHandler(forName: "atelier")
        web.navigationDelegate = nil
        web.stopLoading()
    }

    @MainActor final class Coordinator: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
        let model: ThemeModel
        let assets = Bundle.main.resourceURL!.appendingPathComponent("Engine/assets", isDirectory: true)
        var page: URL { assets.appendingPathComponent("album/index.html") }
        var snapshot: AlbumSnapshot?
        private var sent: AlbumSnapshot?
        var visible = false
        var ready = false

        init(model: ThemeModel) { self.model = model }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            let trusted = action.targetFrame?.isMainFrame == true && action.request.url?.standardizedFileURL == page.standardizedFileURL
            decisionHandler(trusted ? .allow : .cancel)
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            fallback(error.localizedDescription)
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            ready = false
            sent = nil
            model.stopSound()
            webView.reload()
        }

        private func fallback(_ message: String) {
            ready = false
            model.status = "画集未能载入，仍可使用工坊设置。\(message)"
            model.showAdvanced = true
        }

        func render(_ web: WKWebView) {
            guard ready, let snapshot, snapshot != sent else { return }
            do {
                // Use the argument channel so a status string can never become a script.
                let object = try JSONSerialization.jsonObject(with: JSONEncoder().encode(snapshot))
                sent = snapshot
                web.callAsyncJavaScript("window.receiveAtelier(state)", arguments: ["state": object],
                                        in: nil, in: .page) { [weak self] result in
                    if case .failure(let error) = result { self?.fallback(error.localizedDescription) }
                }
            } catch { fallback(error.localizedDescription) }
        }

        private func merging<T: Encodable>(_ fields: Any?, into value: T) throws -> Data {
            guard let patch = fields as? [String: Any], !patch.isEmpty,
                  var old = try JSONSerialization.jsonObject(with: JSONEncoder().encode(value)) as? [String: Any],
                  patch.keys.allSatisfy({ old.keys.contains($0) })
            else { throw CocoaError(.fileReadCorruptFile) }
            old.merge(patch) { _, fresh in fresh }
            return try JSONSerialization.data(withJSONObject: old)
        }

        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let web = message.webView, message.frameInfo.isMainFrame,
                  message.frameInfo.request.url?.standardizedFileURL == page.standardizedFileURL,
                  let body = message.body as? [String: Any],
                  let action = body["action"] as? String else { return }
            let id = body["id"] as? String ?? ""
            do {
                switch action {
                case "ready":
                    sent = nil
                    ready = true
                    render(web)
                case "opened":
                    model.albumOpened()
                case "chooseCompanion": try model.chooseCompanion(id)
                case "options":
                    let updated = try ElysiaOptions.decode(merging(body["value"], into: model.options))
                    if model.options.effects && !updated.effects { model.stopSound() }
                    model.options = updated
                    model.setPreviewVolume()
                case "album":
                    let updated = try AlbumPreferences.decode(merging(body["value"], into: model.album))
                    try model.saveAlbum(updated)
                case "play":
                    guard !model.album.muted, !model.showAdvanced, NSApp.isActive,
                          VoicePack.ids.contains(id) || (VoicePack.effects.contains(id) && model.options.effects)
                    else { return }
                    model.previewSound(VoicePack.filename(id))
                case "stop": model.stopSound(fade: body["fade"] as? Bool == true)
                case "advanced":
                    model.stopSound()
                    model.showAdvanced = true
                case "apply": model.applyTheme()
                case "pause": model.pauseTheme()
                case "voices": model.fetchVoices()
                case "elysia": model.selectPreset(ThemeModel.builtInPresets[0])
                case "save":
                    guard AlbumPreferences.images.contains(id), let window = web.window else { return }
                    let url = assets.appendingPathComponent("theme-art/elysia-v5-\(id).png")
                    let save = NSSavePanel()
                    save.allowedContentTypes = [.png]
                    save.nameFieldStringValue = "花笺-\(id).png"
                    save.beginSheetModal(for: window) { [weak self] result in
                        guard result == .OK, let target = save.url else { return }
                        do { try Data(contentsOf: url).write(to: target, options: .atomic) }
                        catch { self?.model.status = "导出失败。\(error.localizedDescription)" }
                    }
                default: return
                }
            } catch {
                sent = nil
                model.status = "未能保存画集选项。\(error.localizedDescription)"
                render(web)
            }
        }
    }
}
