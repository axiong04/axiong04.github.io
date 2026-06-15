import ExpoModulesCore
import WidgetKit
import ActivityKit

// Shared App Group + keys. MUST match the widget extension (targets/PlingWidget/Shared.swift +
// HangoutActionIntents.swift).
private let APP_GROUP = "group.com.pling.ios"
private let PRESENCE_KEY = "presence"
private let PENDING_TOGGLE_KEY = "pendingToggle"
private let ACTIVE_HANGOUT_KEY = "activeHangoutId"
private let PENDING_HANGOUT_ACTION_KEY = "pendingHangoutAction"

// Decodes the Live Activity payload RN sends (lib/liveActivity.ts). PlingHangoutMember comes from the
// shared PlingLiveActivityAttributes.swift compiled into this module.
private struct LivePayload: Decodable {
  var title: String
  var hangoutId: String
  var hereCount: Int
  var onTheWayCount: Int
  var members: [PlingHangoutMember]
  var overflow: Int
}

public class PlingWidgetModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PlingWidget")

    // ---- Home-screen widget (existing) ----
    Function("setPresence") { (json: String) in
      UserDefaults(suiteName: APP_GROUP)?.set(json, forKey: PRESENCE_KEY)
    }
    Function("reload") {
      if #available(iOS 14.0, *) { WidgetCenter.shared.reloadAllTimelines() }
    }
    Function("getPendingToggle") { () -> String? in
      UserDefaults(suiteName: APP_GROUP)?.string(forKey: PENDING_TOGGLE_KEY)
    }
    Function("clearPendingToggle") {
      UserDefaults(suiteName: APP_GROUP)?.removeObject(forKey: PENDING_TOGGLE_KEY)
    }

    // ---- Hangout Live Activity (ActivityKit, iOS 16.2+) ----

    /// Start (or restart) the Live Activity for a hangout. Returns the activity id, or nil if Live
    /// Activities are off / unsupported / the payload is bad.
    Function("startHangoutActivity") { (json: String) -> String? in
      guard #available(iOS 16.2, *) else { return nil }
      guard ActivityAuthorizationInfo().areActivitiesEnabled else { return nil }
      guard let data = json.data(using: .utf8),
            let p = try? JSONDecoder().decode(LivePayload.self, from: data) else { return nil }

      // Avoid duplicate cards: end any existing activity for this hangout first.
      for a in Activity<PlingLiveActivityAttributes>.activities where a.attributes.hangoutId == p.hangoutId {
        Task { await a.end(nil, dismissalPolicy: .immediate) }
      }

      let attrs = PlingLiveActivityAttributes(title: p.title, hangoutId: p.hangoutId)
      let state = PlingLiveActivityAttributes.ContentState(
        hereCount: p.hereCount, onTheWayCount: p.onTheWayCount, members: p.members, overflow: p.overflow)
      do {
        let activity = try Activity.request(
          attributes: attrs, content: ActivityContent(state: state, staleDate: nil), pushType: nil)
        // Tell the button intents which hangout this card acts on.
        UserDefaults(suiteName: APP_GROUP)?.set(p.hangoutId, forKey: ACTIVE_HANGOUT_KEY)
        return activity.id
      } catch {
        return nil
      }
    }

    /// Push new here/on-the-way counts + ETAs to a running activity.
    Function("updateHangoutActivity") { (json: String) in
      guard #available(iOS 16.2, *) else { return }
      guard let data = json.data(using: .utf8),
            let p = try? JSONDecoder().decode(LivePayload.self, from: data) else { return }
      let state = PlingLiveActivityAttributes.ContentState(
        hereCount: p.hereCount, onTheWayCount: p.onTheWayCount, members: p.members, overflow: p.overflow)
      Task {
        for a in Activity<PlingLiveActivityAttributes>.activities where a.attributes.hangoutId == p.hangoutId {
          await a.update(ActivityContent(state: state, staleDate: nil))
        }
      }
    }

    /// End the activity for a hangout (it finished / you bailed).
    Function("endHangoutActivity") { (hangoutId: String) in
      guard #available(iOS 16.2, *) else { return }
      Task {
        for a in Activity<PlingLiveActivityAttributes>.activities where a.attributes.hangoutId == hangoutId {
          await a.end(nil, dismissalPolicy: .immediate)
        }
        UserDefaults(suiteName: APP_GROUP)?.removeObject(forKey: ACTIVE_HANGOUT_KEY)
      }
    }

    /// Drain an "I'm here" / "Can't make it" the Live Activity buttons left while the app was closed.
    Function("getPendingHangoutAction") { () -> String? in
      UserDefaults(suiteName: APP_GROUP)?.string(forKey: PENDING_HANGOUT_ACTION_KEY)
    }
    Function("clearPendingHangoutAction") {
      UserDefaults(suiteName: APP_GROUP)?.removeObject(forKey: PENDING_HANGOUT_ACTION_KEY)
    }
  }
}
