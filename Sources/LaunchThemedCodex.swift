import AppKit

@main
struct LaunchThemedCodex {
    static func hasChoice(in root: URL) -> Bool {
        guard let data = try? Data(contentsOf: root.appendingPathComponent("elysia5.json")),
              let options = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let style = options["companionship"] as? String else { return false }
        return ["daily", "lively", "gentle"].contains(style)
    }

    static func main() {
        let app = NSApplication.shared
        app.finishLaunching()

        let studio = Bundle.main.bundleURL.deletingLastPathComponent()
            .appendingPathComponent("花笺.app")
        // An up-to-date owner can show the panel. A version change goes through
        // the studio’s normal user-confirmed restart sheet.
        // Never point a command at an executable from a neighbouring bundle.
        let root = FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Library/Application Support/ElysiaAtelier")
        // A 5.x upgrade can already have an engine, but no 6.0 invitation receipt.
        let chosen = hasChoice(in: root)
        if chosen, let data = try? Data(contentsOf: root.appendingPathComponent("state.json")),
           let state = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           state["session"] as? String == "active",
           let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String,
           state["skinVersion"] as? String == version,
           let pid = state["codexPid"] as? Int32,
           let client = NSRunningApplication(processIdentifier: pid),
           client.bundleIdentifier == "com.openai.codex",
           let script = Bundle.main.url(forResource: "show-atelier", withExtension: "sh", subdirectory: "scripts") {
            client.activate()
            let request = Process()
            request.executableURL = URL(fileURLWithPath: "/bin/bash")
            request.arguments = [script.path]
            do {
                try request.run()
                request.waitUntilExit()
                if request.terminationStatus == 0 { return }
            } catch {
                showError(error.localizedDescription)
                return
            }
        }
        let launch = NSWorkspace.OpenConfiguration()
        // Show the short opening on a cold start. A warm launch stays in Codex.
        launch.activates = !chosen || NSRunningApplication.runningApplications(withBundleIdentifier: "com.openai.codex").isEmpty
        let action = URL(string: "elysia-atelier://open-saved-theme")!
        NSWorkspace.shared.open([action], withApplicationAt: studio, configuration: launch) { _, error in
            DispatchQueue.main.async {
                if let error { showError("无法打开配套工坊：\(error.localizedDescription)") }
                NSApp.terminate(nil)
            }
        }
        app.run()
    }

    private static func showError(_ message: String) {
        NSApp.activate()
        let alert = NSAlert()
        alert.messageText = "花笺 Codex"
        alert.informativeText = message
        alert.addButton(withTitle: "好")
        alert.runModal()
    }
}
