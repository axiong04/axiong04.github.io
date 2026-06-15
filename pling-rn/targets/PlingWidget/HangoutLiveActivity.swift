import ActivityKit
import WidgetKit
import SwiftUI

// MARK: - Palette (matches the app)

private let PINK = Color(hex: "#E0457E")
private let GREEN = Color(hex: "#22B36B")
private let CARD_TEXT = Color(hex: "#1C1C1E")

private func openHangoutURL(_ id: String) -> URL { URL(string: "pling://hangout/\(id)")! }

// MARK: - Ring avatar (pink countdown ring around a gradient avatar)

/// On-the-way members get a pink ring that fills as their ETA shrinks (closer ⇒ fuller); arrived
/// members (etaMinutes == nil) get a full ring.
private struct RingAvatar: View {
  let member: PlingHangoutMember
  var size: CGFloat = 40
  var ringWidth: CGFloat = 3

  private var progress: Double {
    guard let eta = member.etaMinutes else { return 1 }
    return max(0.06, 1 - min(Double(eta), 30) / 30) // 30 min = empty, 0 = full
  }

  var body: some View {
    ZStack {
      Circle().stroke(PINK.opacity(0.18), lineWidth: ringWidth)
      Circle().trim(from: 0, to: progress)
        .stroke(PINK, style: StrokeStyle(lineWidth: ringWidth, lineCap: .round))
        .rotationEffect(.degrees(-90))
      AvatarCircle(initials: member.initial, colorA: member.colorA, colorB: member.colorB, size: size - ringWidth * 2 - 6)
    }
    .frame(width: size, height: size)
  }
}

/// Neutral "+N" overflow chip.
private struct OverflowChip: View {
  let n: Int
  var size: CGFloat = 40
  var dark: Bool
  var body: some View {
    Circle()
      .fill(dark ? Color.white.opacity(0.12) : Color(hex: "#ECECEF"))
      .frame(width: size, height: size)
      .overlay(Text("+\(n)").font(.system(size: size * 0.3, weight: .bold))
        .foregroundColor(dark ? .white.opacity(0.85) : Color(hex: "#7A7A80")))
  }
}

// MARK: - Shared sub-views

/// "● 4 here   ● 8 on the way" status line (green / pink dots).
private struct CountsLine: View {
  let hereCount: Int
  let onTheWayCount: Int
  var stacked: Bool = false
  var compact: Bool = false

  private func item(_ color: Color, _ text: String) -> some View {
    HStack(spacing: 5) {
      Circle().fill(color).frame(width: 7, height: 7)
      Text(text).font(.system(size: compact ? 12 : 13, weight: .semibold)).foregroundColor(color)
    }
  }
  var body: some View {
    let here = item(GREEN, "\(hereCount) here")
    let otw = item(PINK, compact ? "\(onTheWayCount) coming" : "\(onTheWayCount) on the way")
    if stacked { VStack(alignment: .leading, spacing: 3) { here; otw } }
    else { HStack(spacing: 14) { here; otw } }
  }
}

/// The on-the-way avatars (rings + optional name/min) followed by a "+N" overflow chip.
private struct MembersStrip: View {
  let members: [PlingHangoutMember]
  let overflow: Int
  var dark: Bool
  var showLabels: Bool = false
  var avatar: CGFloat = 40

  var body: some View {
    HStack(spacing: showLabels ? 14 : 8) {
      ForEach(Array(members.enumerated()), id: \.offset) { _, m in
        VStack(spacing: 4) {
          RingAvatar(member: m, size: avatar)
          if showLabels {
            Text(m.initial).font(.system(size: 11, weight: .semibold)).foregroundColor(dark ? .white : CARD_TEXT)
            if let eta = m.etaMinutes {
              Text("\(eta) min").font(.system(size: 10)).foregroundColor(dark ? .white.opacity(0.6) : Color(hex: "#9A9AA0"))
            }
          } else if let eta = m.etaMinutes {
            Text("\(eta) min").font(.system(size: 9)).foregroundColor(dark ? .white.opacity(0.6) : Color(hex: "#9A9AA0"))
          }
        }
      }
      if overflow > 0 {
        VStack(spacing: 4) {
          OverflowChip(n: overflow, size: avatar, dark: dark)
          if showLabels { Text(" ").font(.system(size: 11)) ; Text(" ").font(.system(size: 10)) }
        }
      }
    }
  }
}

/// "I'm here!" (pink) + "Can't make it" (neutral) action row.
private struct ActionButtons: View {
  var dark: Bool
  var body: some View {
    HStack(spacing: 10) {
      Button(intent: HangoutHereIntent()) {
        Text("I'm here!").font(.system(size: 15, weight: .bold)).foregroundColor(.white)
          .frame(maxWidth: .infinity).padding(.vertical, 11)
          .background(PINK).clipShape(Capsule())
      }
      Button(intent: HangoutCantIntent()) {
        Text("Can't make it").font(.system(size: 15, weight: .semibold))
          .foregroundColor(dark ? .white.opacity(0.85) : Color(hex: "#6B6B70"))
          .frame(maxWidth: .infinity).padding(.vertical, 11)
          .background(dark ? Color.white.opacity(0.12) : Color(hex: "#F0EEF0")).clipShape(Capsule())
      }
    }
    .buttonStyle(.plain)
  }
}

// MARK: - Lock Screen (white card)

private struct LockScreenHangoutView: View {
  let attributes: PlingLiveActivityAttributes
  let state: PlingLiveActivityAttributes.ContentState

  var body: some View {
    VStack(spacing: 12) {
      HStack {
        Text("Pling").font(.system(size: 11, weight: .bold)).foregroundColor(.white)
          .padding(.horizontal, 9).padding(.vertical, 3).background(PINK).clipShape(Capsule())
        Text(attributes.title).font(.system(size: 15, weight: .bold)).foregroundColor(CARD_TEXT).lineLimit(1)
        Spacer(minLength: 8)
        CountsLine(hereCount: state.hereCount, onTheWayCount: state.onTheWayCount, compact: true)
      }
      Divider()
      MembersStrip(members: state.members, overflow: state.overflow, dark: false, showLabels: true)
        .frame(maxWidth: .infinity, alignment: .leading)
      Divider()
      ActionButtons(dark: false)
    }
    .padding(14)
    .background(Color.white)
  }
}

// MARK: - Activity (Lock Screen + Dynamic Island)

struct PlingHangoutActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: PlingLiveActivityAttributes.self) { context in
      LockScreenHangoutView(attributes: context.attributes, state: context.state)
        .activityBackgroundTint(Color.white)
        .activitySystemActionForegroundColor(PINK)

    } dynamicIsland: { context in
      let s = context.state
      let oneOnOne = (s.hereCount + s.onTheWayCount) == 1 && s.members.count == 1

      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          VStack(alignment: .leading, spacing: 6) {
            Text(context.attributes.title).font(.system(size: 15, weight: .bold)).foregroundColor(.white).lineLimit(1)
            if oneOnOne, let eta = s.members.first?.etaMinutes {
              HStack(spacing: 5) {
                Circle().fill(PINK).frame(width: 7, height: 7)
                Text("\(eta) min away").font(.system(size: 13, weight: .semibold)).foregroundColor(PINK)
              }
            } else {
              CountsLine(hereCount: s.hereCount, onTheWayCount: s.onTheWayCount, stacked: true)
            }
          }
        }
        DynamicIslandExpandedRegion(.trailing) {
          if oneOnOne, let m = s.members.first {
            RingAvatar(member: m, size: 54, ringWidth: 4)
          } else {
            MembersStrip(members: s.members, overflow: s.overflow, dark: true, avatar: 42)
          }
        }
        DynamicIslandExpandedRegion(.bottom) {
          ActionButtons(dark: true).padding(.top, 2)
        }
      } compactLeading: {
        if let m = s.members.first { RingAvatar(member: m, size: 22, ringWidth: 2.5) }
        else { Circle().fill(GREEN).frame(width: 10, height: 10) }
      } compactTrailing: {
        Text("\(s.hereCount + s.onTheWayCount)").font(.system(size: 13, weight: .bold)).foregroundColor(.white)
      } minimal: {
        if let m = s.members.first { RingAvatar(member: m, size: 22, ringWidth: 2.5) }
        else { Circle().fill(PINK).frame(width: 10, height: 10) }
      }
      .widgetURL(openHangoutURL(context.attributes.hangoutId))
      .keylineTint(PINK)
    }
  }
}
