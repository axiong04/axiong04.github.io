import AppIntents
import ActivityKit

// Shared App Group keys for hangout Live Activity actions (mirror modules/pling-widget + lib/liveActivity).
let ACTIVE_HANGOUT_KEY = "activeHangoutId"        // the hangout the buttons act on (app writes on start)
let PENDING_HANGOUT_ACTION_KEY = "pendingHangoutAction" // {id, action, atEpoch} — app drains on foreground

/* "I'm here!" / "Can't make it" buttons on the Live Activity. The extension has no Firebase, so —
   exactly like ToggleStatusIntent — they leave a pending action in the shared container that the app
   drains on next foreground and pushes to Firestore (RSVP). "Can't make it" also ends the activity
   immediately for instant feedback. iOS 17+ (matches the widget extension's deployment target). */
@available(iOS 17.0, *)
struct HangoutHereIntent: AppIntent {
  static var title: LocalizedStringResource = "I'm here"
  func perform() async throws -> some IntentResult {
    writeHangoutAction("here")
    return .result()
  }
}

@available(iOS 17.0, *)
struct HangoutCantIntent: AppIntent {
  static var title: LocalizedStringResource = "Can't make it"
  func perform() async throws -> some IntentResult {
    let id = writeHangoutAction("cant")
    // End the activity right away so the card clears the moment they bail.
    for activity in Activity<PlingLiveActivityAttributes>.activities where activity.attributes.hangoutId == id {
      await activity.end(nil, dismissalPolicy: .immediate)
    }
    return .result()
  }
}

@available(iOS 17.0, *)
@discardableResult
private func writeHangoutAction(_ action: String) -> String {
  let defaults = UserDefaults(suiteName: APP_GROUP)
  let id = defaults?.string(forKey: ACTIVE_HANGOUT_KEY) ?? ""
  let payload: [String: Any] = ["id": id, "action": action, "atEpoch": Date().timeIntervalSince1970]
  if let data = try? JSONSerialization.data(withJSONObject: payload),
     let json = String(data: data, encoding: .utf8) {
    defaults?.set(json, forKey: PENDING_HANGOUT_ACTION_KEY)
  }
  return id
}
