import AppIntents
import WidgetKit

/// Flip the user between available and busy straight from the widget (iOS 17 interactive widgets).
/// Writes the new status to the shared container for instant widget feedback, and leaves a
/// `pendingToggle` the app drains on next foreground to push to Firestore (the extension itself
/// has no Firebase / auth — see lib/widget.ts + the app-side sync).
@available(iOS 17.0, *)
struct ToggleStatusIntent: AppIntent {
  static var title: LocalizedStringResource = "Toggle availability"
  static var description = IntentDescription("Switch between available and busy.")

  func perform() async throws -> some IntentResult {
    let defaults = UserDefaults(suiteName: APP_GROUP)
    var p = Presence.load()
    let now = Date().timeIntervalSince1970

    if p.isAvailable {
      p.status = "busy"
      p.freeUntilEpoch = nil
    } else {
      p.status = "available"
      p.freeUntilEpoch = now + 60 * 60 // default 1h window when flipped from the widget
    }

    if let data = try? JSONEncoder().encode(p), let json = String(data: data, encoding: .utf8) {
      defaults?.set(json, forKey: PRESENCE_KEY)
    }

    // Hand the change to the app to sync to the backend.
    let pending: [String: Any] = ["status": p.status, "atEpoch": now]
    if let pdata = try? JSONSerialization.data(withJSONObject: pending),
       let pjson = String(data: pdata, encoding: .utf8) {
      defaults?.set(pjson, forKey: PENDING_TOGGLE_KEY)
    }

    WidgetCenter.shared.reloadAllTimelines()
    return .result()
  }
}
