import UIKit
import Capacitor

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Record a crash if one happens, and send the last one we recorded.
        CrashRecorder.install()
        CrashRecorder.sendPending()
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        // Called when the app was launched with a url. Feel free to add additional processing here,
        // but if you want the App API to support tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        // Called when the app was launched with an activity, including Universal Links.
        // Feel free to add additional processing here, but if you want the App API to support
        // tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }

    // MARK: - Push notifications
    //
    // iOS hands the APNs device token to the app through these two callbacks and
    // nowhere else. Without them the token is simply dropped: PushNotifications
    // .register() succeeds, no 'registration' event ever fires, no
    // 'registrationError' either — the JS side just waits forever and
    // device_tokens stays empty with nothing to explain why. These forward to
    // the Capacitor plugin, which is what turns the callback into the event the
    // web layer listens for.

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }

}

// MARK: - Crash recorder
//
// A crash on a member's phone left nothing we could read: the process is
// named "App", TestFlight only shows crashes people choose to share, and the
// phone is rarely next to a Mac. This writes the reason and stack to a file
// the moment the app dies, and sends it to analytics_events (event
// client_error, context native_crash) on the next launch. Best effort by
// design — the handlers must never become a crash of their own, so every
// failure is ignored. RoutteSupabaseURL / RoutteSupabaseAnonKey in Info.plist
// are the public values the web bundle already ships.
//
// The signal handler runs on a corrupted process — Swift strings, Date,
// Bundle, UIDevice, Thread.callStackSymbols and Foundation file writes can all
// allocate or take locks and deadlock or re-crash there. So everything it
// needs is prepared in install(): the file is already open, the header is
// already bytes, and the handler only calls write(), backtrace(),
// backtrace_symbols_fd(), time() and raise(). An uncaught NSException runs
// first on a healthy-enough thread, writes its name and reason, then abort()
// raises SIGABRT — the signal handler appends to that report instead of
// replacing it.
enum CrashRecorder {
    private static var dir: URL {
        FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    }
    /// This session's report. Opened (and emptied) at install; non-empty at
    /// the next launch only if we crashed.
    private static var liveURL: URL { dir.appendingPathComponent("last-crash.txt") }
    /// Reports waiting to be uploaded. Each is deleted only after the server
    /// accepts it, so a crash before the upload finishes doesn't lose it.
    private static var pendingDir: URL { dir.appendingPathComponent("crash-reports", isDirectory: true) }
    private static let keepPending = 5

    // Set once in install(), read by the handlers. Plain values / raw memory:
    // nothing here allocates or locks when read from a signal handler.
    private static var fd: Int32 = -1
    private static var header: UnsafeMutablePointer<UInt8>? = nil
    private static var headerCount = 0
    private static var scratch: UnsafeMutablePointer<UInt8>? = nil       // digit formatting
    private static var frames: UnsafeMutablePointer<UnsafeMutableRawPointer?>? = nil
    private static let maxFrames: Int32 = 128
    private static var exceptionRecorded = false
    private static var handling = false

    static func install() {
        let fm = FileManager.default
        try? fm.createDirectory(at: pendingDir, withIntermediateDirectories: true)

        // Last session's report (if it crashed) moves to the queue before the
        // live file is truncated for this session.
        if let size = (try? fm.attributesOfItem(atPath: liveURL.path))?[.size] as? NSNumber, size.intValue > 0 {
            let name = "crash-\(Int(Date().timeIntervalSince1970))-\(UUID().uuidString.prefix(8)).txt"
            try? fm.moveItem(at: liveURL, to: pendingDir.appendingPathComponent(name))
        }
        prunePending()

        fd = open(liveURL.path, O_WRONLY | O_CREAT | O_TRUNC, 0o644)
        guard fd >= 0 else { return }

        let info = Bundle.main.infoDictionary ?? [:]
        let version = info["CFBundleShortVersionString"] as? String ?? "?"
        let build = info["CFBundleVersion"] as? String ?? "?"
        let text = "version=\(version) (\(build))\nios=\(UIDevice.current.systemVersion)\nlaunched=\(Date())\n"
        let bytes = Array(text.utf8)
        let buf = UnsafeMutablePointer<UInt8>.allocate(capacity: bytes.count)
        buf.initialize(from: bytes, count: bytes.count)
        header = buf
        headerCount = bytes.count
        scratch = UnsafeMutablePointer<UInt8>.allocate(capacity: 32)
        frames = UnsafeMutablePointer<UnsafeMutableRawPointer?>.allocate(capacity: Int(maxFrames))

        NSSetUncaughtExceptionHandler { exception in
            // Not a signal context yet — Foundation is fine here.
            let stack = exception.callStackSymbols.joined(separator: "\n")
            let text = "kind=exception\n" + CrashRecorder.headerString()
                + "time=\(Date())\nname=\(exception.name.rawValue)\nreason=\(exception.reason ?? "")\n\n" + stack + "\n"
            CrashRecorder.exceptionRecorded = true
            let bytes = Array(text.utf8)
            bytes.withUnsafeBufferPointer { CrashRecorder.put($0.baseAddress!, $0.count) }
        }

        // A stack-overflow SIGSEGV has no stack left to run the handler on;
        // give it its own. sigaltstack is per thread — this covers the main
        // thread, which is where the webview bridge recurses.
        let altSize = Int(SIGSTKSZ)
        var ss = stack_t()
        ss.ss_sp = UnsafeMutableRawPointer.allocate(byteCount: altSize, alignment: 16)
        ss.ss_size = altSize
        ss.ss_flags = 0
        sigaltstack(&ss, nil)

        for sig in [SIGABRT, SIGSEGV, SIGBUS, SIGILL, SIGTRAP, SIGFPE] {
            var action = sigaction()
            action.__sigaction_u.__sa_handler = { s in CrashRecorder.onSignal(s) }
            sigemptyset(&action.sa_mask)
            // SA_RESETHAND: the handler is one-shot, so the raise() at the end
            // (or a fault inside the handler) gets the default action.
            action.sa_flags = SA_ONSTACK | SA_RESETHAND
            sigaction(sig, &action, nil)
        }
    }

    private static func headerString() -> String {
        guard let header = header else { return "" }
        return String(decoding: UnsafeBufferPointer(start: header, count: headerCount), as: UTF8.self)
    }

    // MARK: async-signal-safe section — write(), backtrace*, time(), raise() only.

    private static func onSignal(_ s: Int32) {
        if !handling, fd >= 0 {
            handling = true
            if exceptionRecorded {
                putStatic("\n--- then signal ")
            } else {
                putStatic("kind=signal\n")
                if let header = header { put(header, headerCount) }
                putStatic("signal ")
            }
            putNumber(Int(s))
            putStatic("\ncrashed_epoch=")
            putNumber(Int(time(nil)))
            putStatic("\n\n")
            if let frames = frames {
                let n = backtrace(frames, maxFrames)
                backtrace_symbols_fd(frames, n, fd)
            }
        }
        signal(s, SIG_DFL)
        raise(s)
    }

    private static func put(_ p: UnsafePointer<UInt8>, _ count: Int) {
        var off = 0
        while off < count {
            let w = write(fd, p + off, count - off)
            if w <= 0 { return }
            off += w
        }
    }

    private static func putStatic(_ s: StaticString) {
        put(s.utf8Start, s.utf8CodeUnitCount)
    }

    private static func putNumber(_ value: Int) {
        guard let buf = scratch else { return }
        var v = value < 0 ? -value : value
        var i = 31
        repeat {
            buf[i] = UInt8(48 + v % 10)
            v /= 10
            i -= 1
        } while v > 0 && i > 0
        if value < 0 { buf[i] = 45; i -= 1 } // "-"
        put(buf + i + 1, 31 - i)
    }

    // MARK: upload

    private static func prunePending() {
        let fm = FileManager.default
        guard let files = try? fm.contentsOfDirectory(at: pendingDir, includingPropertiesForKeys: nil) else { return }
        let sorted = files.filter { $0.pathExtension == "txt" }.sorted { $0.lastPathComponent > $1.lastPathComponent }
        for old in sorted.dropFirst(keepPending) { try? fm.removeItem(at: old) }
    }

    /// Sends every queued crash report. Each file is deleted only once the
    /// server answers 2xx — a failed or interrupted upload is retried next launch.
    static func sendPending() {
        let info = Bundle.main.infoDictionary ?? [:]
        guard let base = info["RoutteSupabaseURL"] as? String,
              let key = info["RoutteSupabaseAnonKey"] as? String,
              let url = URL(string: base + "/rest/v1/analytics_events"),
              let files = try? FileManager.default.contentsOfDirectory(at: pendingDir, includingPropertiesForKeys: nil)
        else { return }
        for file in files where file.pathExtension == "txt" {
            guard let text = try? String(contentsOf: file, encoding: .utf8), !text.isEmpty else {
                try? FileManager.default.removeItem(at: file)
                continue
            }
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.setValue(key, forHTTPHeaderField: "apikey")
            req.setValue("Bearer " + key, forHTTPHeaderField: "Authorization")
            let payload: [String: Any] = [
                "event": "client_error",
                "session_id": "native",
                "props": ["context": "native_crash", "message": String(text.prefix(12000))],
            ]
            req.httpBody = try? JSONSerialization.data(withJSONObject: payload)
            URLSession.shared.dataTask(with: req) { _, response, error in
                guard error == nil, let http = response as? HTTPURLResponse,
                      (200..<300).contains(http.statusCode) else { return }
                try? FileManager.default.removeItem(at: file)
            }.resume()
        }
    }
}
