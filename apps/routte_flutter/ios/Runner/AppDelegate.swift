import Flutter
import UIKit
import UserNotifications

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  // Dart callers waiting for APNs to hand back the device token.
  private var waiting: [FlutterResult] = []

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    UNUserNotificationCenter.current().delegate = self
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
    let channel = FlutterMethodChannel(
      name: "to.routte.app/push",
      binaryMessenger: engineBridge.applicationRegistrar.messenger())
    channel.setMethodCallHandler { [weak self] call, result in
      switch call.method {
      case "status": self?.pushStatus(result)
      case "register":
        let prompt = (call.arguments as? [String: Any])?["prompt"] as? Bool ?? false
        self?.pushRegister(prompt: prompt, result)
      default: result(FlutterMethodNotImplemented)
      }
    }
  }

  private func pushStatus(_ result: @escaping FlutterResult) {
    UNUserNotificationCenter.current().getNotificationSettings { settings in
      let value: String
      switch settings.authorizationStatus {
      case .authorized, .provisional, .ephemeral: value = "authorized"
      case .notDetermined: value = "notDetermined"
      default: value = "denied"
      }
      DispatchQueue.main.async { result(value) }
    }
  }

  private func pushRegister(prompt: Bool, _ result: @escaping FlutterResult) {
    let register = { (granted: Bool) in
      DispatchQueue.main.async {
        guard granted else { return result(nil) }
        self.waiting.append(result)
        UIApplication.shared.registerForRemoteNotifications()
      }
    }
    let center = UNUserNotificationCenter.current()
    if prompt {
      center.requestAuthorization(options: [.alert, .badge, .sound]) { granted, _ in register(granted) }
    } else {
      center.getNotificationSettings { register($0.authorizationStatus == .authorized) }
    }
  }

  private func answer(_ token: String?) {
    let callers = waiting
    waiting = []
    callers.forEach { $0(token) }
  }

  override func application(
    _ application: UIApplication,
    didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data
  ) {
    answer(deviceToken.map { String(format: "%02x", $0) }.joined())
    super.application(application, didRegisterForRemoteNotificationsWithDeviceToken: deviceToken)
  }

  override func application(
    _ application: UIApplication,
    didFailToRegisterForRemoteNotificationsWithError error: Error
  ) {
    NSLog("push registration failed: \(error.localizedDescription)")
    answer(nil)
    super.application(application, didFailToRegisterForRemoteNotificationsWithError: error)
  }

  // Show a push that arrives while the app is open.
  override func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    willPresent notification: UNNotification,
    withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
  ) {
    completionHandler([.banner, .list, .sound])
  }
}
