import ExpoModulesCore
import WidgetKit

// Shared App Group + keys. MUST match the widget extension (targets/PlingWidget/Shared.swift).
private let APP_GROUP = "group.com.pling.ios"
private let PRESENCE_KEY = "presence"
private let PENDING_TOGGLE_KEY = "pendingToggle"

public class PlingWidgetModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PlingWidget")

    // Store the presence JSON the widget decodes, then refresh the widget.
    Function("setPresence") { (json: String) in
      UserDefaults(suiteName: APP_GROUP)?.set(json, forKey: PRESENCE_KEY)
    }

    Function("reload") {
      if #available(iOS 14.0, *) {
        WidgetCenter.shared.reloadAllTimelines()
      }
    }

    // Drain a status flip the widget's App Intent left while the app was closed.
    Function("getPendingToggle") { () -> String? in
      return UserDefaults(suiteName: APP_GROUP)?.string(forKey: PENDING_TOGGLE_KEY)
    }

    Function("clearPendingToggle") {
      UserDefaults(suiteName: APP_GROUP)?.removeObject(forKey: PENDING_TOGGLE_KEY)
    }
  }
}
