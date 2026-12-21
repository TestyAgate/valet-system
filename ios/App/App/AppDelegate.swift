import UIKit
import WebKit
import UserNotifications
import Capacitor
import FirebaseCore
import FirebaseMessaging

class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    private var pendingLaunchPayload: [String: String]?
    private var deliveryAttempts = 0

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
    ) -> Bool {
        let appCheckSel = NSSelectorFromString("installProviderFactory")
        if let appCheckClass = NSClassFromString("FirebaseAppCheckPlugin"),
           let appCheckMethod = class_getClassMethod(appCheckClass, appCheckSel) {
            typealias InstallFunc = @convention(c) (AnyClass, Selector) -> Void
            let install = unsafeBitCast(method_getImplementation(appCheckMethod), to: InstallFunc.self)
            install(appCheckClass, appCheckSel)
        }
        FirebaseApp.configure()
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([])
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let userInfo = response.notification.request.content.userInfo
        Messaging.messaging().appDidReceiveMessage(userInfo)

        var payload: [String: String] = [:]
        for (key, value) in userInfo {
            guard let k = key as? String else { continue }
            if let v = value as? String {
                payload[k] = v
            } else if let n = value as? NSNumber {
                payload[k] = n.stringValue
            }
        }
        if let nested = userInfo["data"] as? [AnyHashable: Any] {
            for (key, value) in nested {
                guard let k = key as? String else { continue }
                if let v = value as? String {
                    payload[k] = v
                } else if let n = value as? NSNumber {
                    payload[k] = n.stringValue
                }
            }
        }

        if !payload.isEmpty {
            DispatchQueue.main.async { [weak self] in
                self?.pendingLaunchPayload = payload
                self?.deliveryAttempts = 0
                self?.deliverPendingLaunchPayload()
            }
        }

        completionHandler()
    }

    private func findWebView(in view: UIView?) -> WKWebView? {
        guard let view = view else { return nil }
        if let webView = view as? WKWebView {
            return webView
        }
        for subview in view.subviews {
            if let found = findWebView(in: subview) {
                return found
            }
        }
        return nil
    }

    private func activeWebView() -> WKWebView? {
        for scene in UIApplication.shared.connectedScenes {
            guard let windowScene = scene as? UIWindowScene else { continue }
            for window in windowScene.windows {
                if let webView = findWebView(in: window) {
                    return webView
                }
            }
        }
        return nil
    }

    private func deliverPendingLaunchPayload() {
        guard let payload = pendingLaunchPayload else { return }
        deliveryAttempts += 1
        if deliveryAttempts > 60 {
            pendingLaunchPayload = nil
            return
        }

        guard
            let webView = activeWebView(),
            let jsonData = try? JSONSerialization.data(withJSONObject: payload),
            let jsonString = String(data: jsonData, encoding: .utf8)
        else {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [weak self] in
                self?.deliverPendingLaunchPayload()
            }
            return
        }

        let js = "typeof window.__tapbringReceiveNativeAction === 'function' ? window.__tapbringReceiveNativeAction(\(jsonString)) : false"
        webView.evaluateJavaScript(js) { [weak self] result, _ in
            if let handled = result as? Bool, handled {
                self?.pendingLaunchPayload = nil
            } else {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [weak self] in
                    self?.deliverPendingLaunchPayload()
                }
            }
        }
    }

    func application(
        _ application: UIApplication,
        didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data
    ) {
        Messaging.messaging().apnsToken = deviceToken
        NotificationCenter.default.post(
            name: .capacitorDidRegisterForRemoteNotifications,
            object: deviceToken
        )
    }

    func application(
        _ application: UIApplication,
        didFailToRegisterForRemoteNotificationsWithError error: Error
    ) {
        NotificationCenter.default.post(
            name: .capacitorDidFailToRegisterForRemoteNotifications,
            object: error
        )
    }

    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }

    func application(
        _ application: UIApplication,
        supportedInterfaceOrientationsFor window: UIWindow?
    ) -> UIInterfaceOrientationMask {
        ApplicationDelegateProxy.shared.application(application, supportedInterfaceOrientationsFor: window)
    }
}