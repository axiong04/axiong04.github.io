import SwiftUI
import WidgetKit

// Deep links handled by the app (expo-router). Friend → that person; overflow → friends list.
private func friendURL(_ id: String) -> URL { URL(string: "pling://friend/\(id)")! }
private let friendsListURL = URL(string: "pling://friends")!
private let openAppURL = URL(string: "pling://")!

// MARK: - Shared pieces

private struct StatusHeader: View {
  let available: Bool
  var wordSize: CGFloat
  var eyebrowSize: CGFloat

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text("YOUR STATUS")
        .font(.system(size: eyebrowSize, weight: .semibold))
        .tracking(0.5)
        .foregroundColor(Theme.eyebrow(available: available))
      Text(available ? "Available" : "Busy")
        .font(.system(size: wordSize, weight: .heavy))
        .foregroundColor(.white)
    }
  }
}

private struct TogglePill: View {
  let available: Bool
  var stretch: Bool = false

  var body: some View {
    Button(intent: ToggleStatusIntent()) {
      HStack(spacing: 6) {
        Circle()
          .fill(Theme.toggleDot(available: available))
          .frame(width: 10, height: 10)
        Text(Theme.toggleLabel(available: available))
          .font(.system(size: 12, weight: .bold))
          .foregroundColor(Theme.toggleLabelColor(available: available))
      }
      .frame(maxWidth: stretch ? .infinity : nil)
      .padding(.horizontal, 14)
      .padding(.vertical, 8)
      .background(Capsule().fill(Color.white))
    }
    .buttonStyle(.plain)
  }
}

private struct FriendCard: View {
  let friend: WidgetFriend
  let now: Date

  var body: some View {
    let m = minutesLeft(friend, now: now)
    Link(destination: friendURL(friend.id)) {
      VStack(spacing: 4) {
        AvatarCircle(initials: friend.initials, colorA: friend.colorA, colorB: friend.colorB, size: 26)
        Text(friend.firstName)
          .font(.system(size: 10.5, weight: .semibold))
          .foregroundColor(Theme.friendName)
          .lineLimit(1)
        Text(timeLabel(m))
          .font(.system(size: 10, weight: .bold))
          .foregroundColor(timeColor(m))
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Color.white))
    }
  }
}

private struct OverflowCard: View {
  let count: Int
  let available: Bool

  var body: some View {
    Link(destination: friendsListURL) {
      VStack(spacing: 2) {
        Text("+\(count)")
          .font(.system(size: 12, weight: .bold))
          .foregroundColor(Theme.overflowText(available: available))
        Text("more")
          .font(.system(size: 10, weight: .semibold))
          .foregroundColor(Theme.overflowText(available: available))
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(RoundedRectangle(cornerRadius: 16, style: .continuous)
        .fill(Theme.overflowCardBackground(available: available)))
    }
  }
}

private struct AvatarStack: View {
  let friends: [WidgetFriend]
  let strokeColor: Color

  var body: some View {
    HStack(spacing: -8) {
      ForEach(friends.prefix(3)) { f in
        AvatarCircle(initials: f.initials, colorA: f.colorA, colorB: f.colorB,
                     size: 28, strokeColor: strokeColor, strokeWidth: 2)
      }
    }
  }
}

// MARK: - Medium

struct MediumWidgetView: View {
  let presence: Presence
  let now = Date()

  private var subtitle: String {
    let n = presence.friends.count
    let friendsPart = "\(n) friend\(n == 1 ? "" : "s") free"
    if presence.isAvailable {
      let mins = minutesLeftForMe()
      return mins != nil ? "\(mins!) min left · \(friendsPart)" : friendsPart
    }
    return "\(n) friend\(n == 1 ? "" : "s") free right now"
  }

  private func minutesLeftForMe() -> Int? {
    guard let e = presence.freeUntilEpoch else { return nil }
    return max(0, Int((e - now.timeIntervalSince1970) / 60))
  }

  var body: some View {
    let sorted = presence.sortedFriends(now: now)
    let shown = Array(sorted.prefix(3))
    let overflow = sorted.count - shown.count

    VStack(alignment: .leading, spacing: 12) {
      HStack(alignment: .top) {
        VStack(alignment: .leading, spacing: 3) {
          StatusHeader(available: presence.isAvailable, wordSize: 24, eyebrowSize: 11)
          Text(subtitle)
            .font(.system(size: 11))
            .foregroundColor(Theme.subtitle)
        }
        Spacer(minLength: 8)
        TogglePill(available: presence.isAvailable)
      }

      Spacer(minLength: 0)

      HStack(spacing: 8) {
        ForEach(shown) { f in FriendCard(friend: f, now: now) }
        if overflow > 0 {
          OverflowCard(count: overflow, available: presence.isAvailable)
        }
        // pad empty slots so cards keep their proportions when fewer than 4 are shown
        if shown.count + (overflow > 0 ? 1 : 0) < 4 {
          ForEach(0..<(4 - shown.count - (overflow > 0 ? 1 : 0)), id: \.self) { _ in
            Color.clear.frame(maxWidth: .infinity)
          }
        }
      }
      .frame(height: 74)
    }
    .padding(16)
    .containerBackground(for: .widget) { Theme.background(available: presence.isAvailable) }
  }
}

// MARK: - Small

struct SmallWidgetView: View {
  let presence: Presence
  let now = Date()

  var body: some View {
    let sorted = presence.sortedFriends(now: now)
    let strokeColor: Color = presence.isAvailable ? Color(hex: "#E0457E") : Color(hex: "#4536A8")

    VStack(alignment: .leading, spacing: 0) {
      StatusHeader(available: presence.isAvailable, wordSize: 20, eyebrowSize: 9)
      Spacer().frame(height: 10)
      TogglePill(available: presence.isAvailable, stretch: true)
      Spacer(minLength: 8)
      HStack(alignment: .center) {
        AvatarStack(friends: sorted, strokeColor: strokeColor)
        Spacer()
        Text("\(presence.friends.count) free")
          .font(.system(size: 13, weight: .heavy))
          .foregroundColor(.white)
      }
    }
    .padding(16)
    .containerBackground(for: .widget) { Theme.background(available: presence.isAvailable) }
    .widgetURL(openAppURL)
  }
}
