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
enum CrashRecorder {
    static var fileURL: URL {
        FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("last-crash.txt")
    }

    static func header(_ kind: String) -> String {
        let info = Bundle.main.infoDictionary ?? [:]
        let version = info["CFBundleShortVersionString"] as? String ?? "?"
        let build = info["CFBundleVersion"] as? String ?? "?"
        return "kind=\(kind)\nversion=\(version) (\(build))\nios=\(UIDevice.current.systemVersion)\ntime=\(Date())\n"
    }

    static func write(_ text: String) {
        try? text.write(to: fileURL, atomically: true, encoding: .utf8)
    }

    static func install() {
        NSSetUncaughtExceptionHandler { exception in
            let stack = exception.callStackSymbols.joined(separator: "\n")
            CrashRecorder.write(CrashRecorder.header("exception") + "name=\(exception.name.rawValue)\nreason=\(exception.reason ?? "")\n\n" + stack)
        }
        for sig in [SIGABRT, SIGSEGV, SIGBUS, SIGILL, SIGTRAP, SIGFPE] {
            signal(sig) { s in
                CrashRecorder.write(CrashRecorder.header("signal \(s)") + "\n" + Thread.callStackSymbols.joined(separator: "\n"))
                signal(s, SIG_DFL)
                raise(s)
            }
        }
    }

    /// Sends the previous launch's crash, if there was one, then forgets it.
    static func sendPending() {
        guard let text = try? String(contentsOf: fileURL, encoding: .utf8), !text.isEmpty else { return }
        try? FileManager.default.removeItem(at: fileURL)
        let info = Bundle.main.infoDictionary ?? [:]
        guard let base = info["RoutteSupabaseURL"] as? String,
              let key = info["RoutteSupabaseAnonKey"] as? String,
              let url = URL(string: base + "/rest/v1/analytics_events") else { return }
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
        URLSession.shared.dataTask(with: req).resume()
    }
}
