import SwiftUI

// MARK: - Shared App Group contract (mirrors modules/pling-widget native module + lib/widget RN writer)

let APP_GROUP = "group.com.pling.ios"
let PRESENCE_KEY = "presence"
let PENDING_TOGGLE_KEY = "pendingToggle"

/// A free friend, as written by the app. Only currently-free friends are included.
struct WidgetFriend: Codable, Identifiable {
  var id: String
  var name: String
  var initials: String
  var colorA: String          // avatar gradient start (hex)
  var colorB: String          // avatar gradient end (hex)
  var freeUntilEpoch: Double? // seconds since 1970; nil = free with no timer

  /// First name only, for the compact friend cards.
  var firstName: String { name.split(separator: " ").first.map(String.init) ?? name }
}

/// Everything the widget renders, decoded from the shared App Group container.
struct Presence: Codable {
  var status: String            // "available" | "busy"
  var freeUntilEpoch: Double?   // my own free-until (seconds); nil when busy / no timer
  var friends: [WidgetFriend]

  var isAvailable: Bool { status == "available" }

  /// Free friends soonest-expiring first (the ones about to go offline matter most).
  func sortedFriends(now: Date) -> [WidgetFriend] {
    friends.sorted { minutesLeft($0, now: now) < minutesLeft($1, now: now) }
  }

  static func load() -> Presence {
    guard
      let raw = UserDefaults(suiteName: APP_GROUP)?.string(forKey: PRESENCE_KEY),
      let data = raw.data(using: .utf8),
      let p = try? JSONDecoder().decode(Presence.self, from: data)
    else {
      return Presence(status: "busy", freeUntilEpoch: nil, friends: [])
    }
    return p
  }

  /// Sample data for the widget gallery / previews.
  static var sample: Presence {
    let now = Date().timeIntervalSince1970
    return Presence(
      status: "available",
      freeUntilEpoch: now + 45 * 60,
      friends: [
        WidgetFriend(id: "1", name: "Ashley Turner", initials: "AT", colorA: "#ffb27a", colorB: "#ff7a9c", freeUntilEpoch: now + 15 * 60),
        WidgetFriend(id: "2", name: "Emily Chen", initials: "EC", colorA: "#ff8a5c", colorB: "#9a5cf0", freeUntilEpoch: now + 30 * 60),
        WidgetFriend(id: "3", name: "Jacob Miller", initials: "JM", colorA: "#ff8a5c", colorB: "#e1457e", freeUntilEpoch: now + 60 * 60),
        WidgetFriend(id: "4", name: "Dana Foster", initials: "DF", colorA: "#ffb27a", colorB: "#ff7a9c", freeUntilEpoch: now + 90 * 60),
        WidgetFriend(id: "5", name: "Sam Brooks", initials: "SB", colorA: "#ff8a5c", colorB: "#9a5cf0", freeUntilEpoch: now + 120 * 60),
        WidgetFriend(id: "6", name: "Nora White", initials: "NW", colorA: "#ff8a5c", colorB: "#e1457e", freeUntilEpoch: now + 150 * 60),
      ]
    )
  }
}

// MARK: - Time helpers

/// Minutes until a friend's free window ends (a large number when they have no timer → sorts last).
func minutesLeft(_ f: WidgetFriend, now: Date) -> Int {
  guard let e = f.freeUntilEpoch else { return 9999 }
  return max(0, Int((e - now.timeIntervalSince1970) / 60))
}

/// "15m" / "45m" / "1h". 0 (or no timer) = free indefinitely → just "free".
func timeLabel(_ minutes: Int) -> String {
  if minutes <= 0 || minutes >= 9999 { return "free" }
  if minutes >= 60 { return "\(minutes / 60)h" }
  return "\(minutes)m"
}

/// Urgency color: red under ~20m, amber ~20–45m, green above.
func timeColor(_ minutes: Int) -> Color {
  if minutes < 20 { return Color(hex: "#D32F2F") }
  if minutes <= 45 { return Color(hex: "#C2710C") }
  return Color(hex: "#1B873F")
}
