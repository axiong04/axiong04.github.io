import ExpoModulesCore
import WidgetKit
import ActivityKit
import MapKit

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
  var place: String?
  var hereCount: Int
  var onTheWayCount: Int
  var totalCount: Int?
  var members: [PlingHangoutMember]
  var overflow: Int
  var myState: String?
  var staleEpoch: Double?       // seconds since 1970 when the data goes stale (hangout end); nil = never
  var etaDeadlineEpoch: Double? // aggregate "everyone here by" deadline (longest outstanding ETA)

  /// The hangout's end as a Date — ActivityKit dims/flags the card as stale past this if the app dies.
  var staleDate: Date? { staleEpoch.map { Date(timeIntervalSince1970: $0) } }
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
    AsyncFunction("startHangoutActivity") { (json: String) async -> String? in
      guard #available(iOS 16.2, *) else { return nil }
      guard ActivityAuthorizationInfo().areActivitiesEnabled else { return nil }
      guard let data = json.data(using: .utf8),
            let p = try? JSONDecoder().decode(LivePayload.self, from: data) else { return nil }

      // Avoid duplicate cards: FULLY end any existing activity for this hangout before requesting a new
      // one (await — a fire-and-forget Task would let the new card start while the old is still up).
      for a in Activity<PlingLiveActivityAttributes>.activities where a.attributes.hangoutId == p.hangoutId {
        await a.end(nil, dismissalPolicy: .immediate)
      }

      let attrs = PlingLiveActivityAttributes(title: p.title, hangoutId: p.hangoutId, place: p.place ?? "")
      let state = PlingLiveActivityAttributes.ContentState(
        hereCount: p.hereCount, onTheWayCount: p.onTheWayCount, totalCount: p.totalCount ?? (p.hereCount + p.onTheWayCount),
        members: p.members, overflow: p.overflow, etaDeadlineEpoch: p.etaDeadlineEpoch, myState: p.myState ?? "idle")
      do {
        let activity = try Activity.request(
          attributes: attrs, content: ActivityContent(state: state, staleDate: p.staleDate), pushType: nil)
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
        hereCount: p.hereCount, onTheWayCount: p.onTheWayCount, totalCount: p.totalCount ?? (p.hereCount + p.onTheWayCount),
        members: p.members, overflow: p.overflow, etaDeadlineEpoch: p.etaDeadlineEpoch, myState: p.myState ?? "idle")
      Task {
        for a in Activity<PlingLiveActivityAttributes>.activities where a.attributes.hangoutId == p.hangoutId {
          await a.update(ActivityContent(state: state, staleDate: p.staleDate))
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

    // ---- One-shot route ETA (MapKit, free/native) ----
    // Walking ETA from `from` → the venue. If walking is > 35 min, recompute by car and use that.
    // ONE computation per call (RN reads location once at the "On my way" tap) — no continuous tracking.
    // Returns minutes (≥1), or nil if both modes fail (e.g. no route / offline). MKDirections.calculateETA
    // is the light call — travel time only, no route geometry.
    AsyncFunction("walkingEtaMinutes") { (fromLat: Double, fromLng: Double, toLat: Double, toLng: Double) async -> Int? in
      func eta(_ mode: MKDirectionsTransportType) async -> TimeInterval? {
        let req = MKDirections.Request()
        req.source = MKMapItem(placemark: MKPlacemark(coordinate: CLLocationCoordinate2D(latitude: fromLat, longitude: fromLng)))
        req.destination = MKMapItem(placemark: MKPlacemark(coordinate: CLLocationCoordinate2D(latitude: toLat, longitude: toLng)))
        req.transportType = mode
        return await withCheckedContinuation { (cont: CheckedContinuation<TimeInterval?, Never>) in
          MKDirections(request: req).calculateETA { resp, _ in cont.resume(returning: resp?.expectedTravelTime) }
        }
      }
      let toMin: (TimeInterval) -> Int = { max(1, Int(($0 / 60).rounded())) }
      guard let walk = await eta(.walking) else {
        if let drive = await eta(.automobile) { return toMin(drive) }
        return nil
      }
      let walkMin = toMin(walk)
      if walkMin > 35, let drive = await eta(.automobile) { return toMin(drive) } // too far to walk → drive
      return walkMin
    }
  }
}
