import Cocoa
import WebKit

// A small Mac window around the local Ad Launcher server.
// Opening the app starts the server; quitting the app stops it.

let port = 3211
let base = URL(string: "http://127.0.0.1:\(port)/")!

func page(_ title: String, _ body: String, spinner: Bool) -> String {
    """
    <html><head><meta charset="utf-8"><style>
    :root { color-scheme: light dark; }
    body { font: 15px -apple-system, system-ui; margin: 0; height: 100vh; display: grid; place-items: center;
           background: #f5f4f0; color: #1b1b18; }
    @media (prefers-color-scheme: dark) { body { background: #111210; color: #ecebe6; } }
    main { max-width: 620px; padding: 32px; text-align: center; }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p { margin: 0; opacity: .65; line-height: 1.5; }
    pre { text-align: left; font: 11px ui-monospace, Menlo; white-space: pre-wrap; opacity: .75;
          max-height: 300px; overflow: auto; margin-top: 20px; padding: 12px; border-radius: 8px;
          background: rgba(128,128,128,.14); }
    .spin { width: 22px; height: 22px; margin: 0 auto 18px; border-radius: 50%;
            border: 3px solid rgba(128,128,128,.3); border-top-color: #0f7b52; animation: r .8s linear infinite; }
    @keyframes r { to { transform: rotate(360deg); } }
    </style></head><body><main>\(spinner ? "<div class=\"spin\"></div>" : "")<h1>\(title)</h1>\(body)</main></body></html>
    """
}

func escape(_ s: String) -> String {
    s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;")
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var server: Process?
    var timer: Timer?
    var ready = false
    var log = ""

    // The project folder: next to the app when it lives in <project>/dist, else where it was built.
    func projectDir() -> String? {
        let near = Bundle.main.bundleURL.deletingLastPathComponent().deletingLastPathComponent().path
        let built = Bundle.main.object(forInfoDictionaryKey: "ProjectPath") as? String ?? ""
        for dir in [near, built] where !dir.isEmpty {
            if FileManager.default.fileExists(atPath: dir + "/package.json"),
               FileManager.default.fileExists(atPath: dir + "/next.config.ts") {
                return dir
            }
        }
        return nil
    }

    func applicationDidFinishLaunching(_ note: Notification) {
        buildMenu()
        let config = WKWebViewConfiguration()
        web = WKWebView(frame: .zero, configuration: config)
        web.uiDelegate = self
        web.navigationDelegate = self

        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1320, height: 880),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered, defer: false)
        window.title = "Ad Launcher"
        window.contentView = web
        window.center()
        window.setFrameAutosaveName("AdLauncherMain")
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        show("Starting Ad Launcher", "<p>This takes a few seconds. The first start after an update takes about a minute.</p>", spinner: true)
        check { up in
            if up { self.open() } else { self.startServer() }
        }
    }

    func show(_ title: String, _ body: String, spinner: Bool) {
        web.loadHTMLString(page(title, body, spinner: spinner), baseURL: nil)
    }

    func check(_ done: @escaping (Bool) -> Void) {
        var req = URLRequest(url: base.appendingPathComponent("api/meta/status"))
        req.timeoutInterval = 1.5
        URLSession.shared.dataTask(with: req) { _, res, _ in
            let ok = (res as? HTTPURLResponse)?.statusCode == 200
            DispatchQueue.main.async { done(ok) }
        }.resume()
    }

    func open() {
        ready = true
        timer?.invalidate()
        web.load(URLRequest(url: base))
    }

    func startServer() {
        guard let dir = projectDir() else {
            show("Can’t find the Ad Launcher folder",
                 "<p>Keep this app inside the project’s <b>dist</b> folder, or rebuild it with <b>npm run mac-app</b>.</p>",
                 spinner: false)
            return
        }
        let quoted = "'" + dir.replacingOccurrences(of: "'", with: "'\\''") + "'"
        // Install and build only when needed, then serve on this machine only.
        let script = """
        cd \(quoted) || exit 1
        command -v node >/dev/null || { echo "Node.js is not installed. Get it from https://nodejs.org"; exit 127; }
        [ -d node_modules ] || npm install || exit 1
        if [ ! -f .next/BUILD_ID ] || [ -n "$(find app components lib package.json next.config.ts -newer .next/BUILD_ID -print -quit)" ]; then
          npm run build || exit 1
        fi
        exec npm run app
        """
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/bin/zsh")
        p.arguments = ["-ilc", script]
        let pipe = Pipe()
        p.standardOutput = pipe
        p.standardError = pipe
        pipe.fileHandleForReading.readabilityHandler = { [weak self] h in
            guard let text = String(data: h.availableData, encoding: .utf8), !text.isEmpty else { return }
            DispatchQueue.main.async {
                guard let self = self else { return }
                self.log = String((self.log + text).suffix(4000))
            }
        }
        p.terminationHandler = { [weak self] _ in
            DispatchQueue.main.async {
                guard let self = self, !self.ready else { return }
                self.timer?.invalidate()
                self.show("Ad Launcher couldn’t start", "<p>Here is what it reported:</p><pre>\(escape(self.log))</pre>", spinner: false)
            }
        }
        do { try p.run() } catch {
            show("Ad Launcher couldn’t start", "<p>\(escape(error.localizedDescription))</p>", spinner: false)
            return
        }
        server = p
        timer = Timer.scheduledTimer(withTimeInterval: 0.6, repeats: true) { [weak self] _ in
            self?.check { up in if up, self?.ready == false { self?.open() } }
        }
    }

    func stopServer() {
        timer?.invalidate()
        server?.terminationHandler = nil
        server?.terminate()
        // npm starts node as a child, so also stop whatever is still listening on our port.
        let kill = Process()
        kill.executableURL = URL(fileURLWithPath: "/bin/sh")
        kill.arguments = ["-c", "lsof -ti tcp:\(port) | xargs kill 2>/dev/null"]
        try? kill.run()
        kill.waitUntilExit()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ note: Notification) { stopServer() }

    // Links to other sites (Meta's developer pages) open in the normal browser.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, let scheme = url.scheme else { return decisionHandler(.allow) }
        if scheme == "about" || scheme == "blob" || scheme == "data" || url.host == base.host {
            return decisionHandler(.allow)
        }
        NSWorkspace.shared.open(url)
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { NSWorkspace.shared.open(url) }
        return nil
    }

    // The "browse" link in the upload area.
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = false
        panel.beginSheetModal(for: window) { result in
            completionHandler(result == .OK ? panel.urls : nil)
        }
    }

    @objc func reload() { if ready { web.reload() } }

    func buildMenu() {
        let main = NSMenu()
        func add(_ title: String, _ items: [NSMenuItem]) {
            let item = NSMenuItem()
            let menu = NSMenu(title: title)
            items.forEach { menu.addItem($0) }
            item.submenu = menu
            main.addItem(item)
        }
        func item(_ title: String, _ action: Selector?, _ key: String, _ mods: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let i = NSMenuItem(title: title, action: action, keyEquivalent: key)
            i.keyEquivalentModifierMask = mods
            return i
        }
        add("Ad Launcher", [
            item("Hide Ad Launcher", #selector(NSApplication.hide(_:)), "h"),
            .separator(),
            item("Quit Ad Launcher", #selector(NSApplication.terminate(_:)), "q"),
        ])
        add("Edit", [
            item("Undo", Selector(("undo:")), "z"),
            item("Redo", Selector(("redo:")), "z", [.command, .shift]),
            .separator(),
            item("Cut", #selector(NSText.cut(_:)), "x"),
            item("Copy", #selector(NSText.copy(_:)), "c"),
            item("Paste", #selector(NSText.paste(_:)), "v"),
            item("Select All", #selector(NSText.selectAll(_:)), "a"),
        ])
        add("View", [item("Reload", #selector(reload), "r")])
        add("Window", [
            item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"),
            item("Close", #selector(NSWindow.performClose(_:)), "w"),
        ])
        NSApp.mainMenu = main
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
