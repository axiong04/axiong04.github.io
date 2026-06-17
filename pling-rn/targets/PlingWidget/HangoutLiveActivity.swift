import ActivityKit
import WidgetKit
import SwiftUI

// MARK: - Palette (matches the app)

private let PINK = Color(hex: "#E0457E")
private let GREEN = Color(hex: "#22B36B")   // here / arrived
private let AMBER = Color(hex: "#F2A93B")   // on the way (tapped)
private let GRAY_DOT = Color.white.opacity(0.35) // no reply / not set off
private let CARD_TEXT = Color(hex: "#1C1C1E")
private let CARD_DARK = Color(hex: "#171019")   // deep plum lock-screen surface (matches app gradient family)
private let HAIRLINE_DARK = Color.white.opacity(0.10)

/// Thin divider that actually reads on the dark card (SwiftUI's Divider is near-invisible on black).
private struct DarkRule: View {
  var body: some View { Rectangle().fill(HAIRLINE_DARK).frame(height: 0.5) }
}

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

/// "● 4 here   ● 8 on the way" status line (green / pink dots). Zero buckets are hidden so you never
/// see a lonely "0 here".
private struct CountsLine: View {
  let hereCount: Int
  let onTheWayCount: Int
  var stacked: Bool = false
  var compact: Bool = false

  private var parts: [(Color, String)] {
    var out: [(Color, String)] = []
    if hereCount > 0 { out.append((GREEN, "\(hereCount) here")) }
    if onTheWayCount > 0 { out.append((PINK, compact ? "\(onTheWayCount) coming" : "\(onTheWayCount) on the way")) }
    if out.isEmpty { out.append((PINK, "Waiting…")) }
    return out
  }
  private func item(_ color: Color, _ text: String) -> some View {
    HStack(spacing: 5) {
      Circle().fill(color).frame(width: 7, height: 7)
      Text(text).font(.system(size: compact ? 12 : 13, weight: .semibold)).foregroundColor(color)
    }
  }
  var body: some View {
    let p = parts
    if stacked {
      VStack(alignment: .leading, spacing: 3) { ForEach(p.indices, id: \.self) { item(p[$0].0, p[$0].1) } }
    } else {
      HStack(spacing: 14) { ForEach(p.indices, id: \.self) { item(p[$0].0, p[$0].1) } }
    }
  }
}

/// Overlapping avatar pile (the going crew) + a "+N" overflow chip. Each avatar gets a dark rim so the
/// overlap reads cleanly on the dark card.
private struct AvatarStack: View {
  let members: [PlingHangoutMember]
  let overflow: Int
  var size: CGFloat = 34
  var body: some View {
    HStack(spacing: -size * 0.34) {
      ForEach(Array(members.enumerated()), id: \.offset) { _, m in
        AvatarCircle(initials: m.initial, colorA: m.colorA, colorB: m.colorB, size: size)
          .overlay(Circle().stroke(CARD_DARK, lineWidth: 2.5))
      }
      if overflow > 0 {
        Circle().fill(Color.white.opacity(0.14)).frame(width: size, height: size)
          .overlay(Text("+\(overflow)").font(.system(size: size * 0.34, weight: .bold)).foregroundColor(.white.opacity(0.9)))
          .overlay(Circle().stroke(CARD_DARK, lineWidth: 2.5))
      }
    }
  }
}

/// Header row — title + the current time. No "Pling" label (the OS already shows the app name/icon).
private struct HangoutHeader: View {
  let title: String
  var body: some View {
    HStack(spacing: 8) {
      Text(title).font(.system(size: 15, weight: .bold)).foregroundColor(.white)
        .lineLimit(1).minimumScaleFactor(0.8).truncationMode(.tail)
      Spacer(minLength: 6)
      Text(Date.now, style: .time).font(.system(size: 13, weight: .semibold))
        .foregroundColor(.white.opacity(0.55)).monospacedDigit()
    }
  }
}

/// A "● N here" status count (colored dot + label).
private struct CountDot: View {
  let color: Color
  let text: String
  var body: some View {
    HStack(spacing: 6) {
      Circle().fill(color).frame(width: 7, height: 7)
      Text(text).font(.system(size: 13, weight: .semibold)).foregroundColor(color)
    }
  }
}

/// Aggregate progress ring (group). Gray track = baseline (everyone); amber arc = on-the-way; green arc
/// = here, drawn last so it overlays from the top and GROWS as people arrive. Center = loose aggregate
/// ETA ("~6 min") → ✓ once everyone's here.
private struct StatusRing: View {
  let here: Int
  let onWay: Int
  let total: Int
  let deadline: Date?
  var size: CGFloat = 54
  private var denom: Double { Double(max(total, 1)) }
  private var amberEnd: Double { Double(here + onWay) / denom }
  private var greenEnd: Double { Double(here) / denom }
  private var allHere: Bool { total > 0 && here >= total && onWay == 0 }
  var body: some View {
    ZStack {
      Circle().stroke(Color.white.opacity(0.12), lineWidth: 5)
      Circle().trim(from: 0, to: amberEnd)
        .stroke(AMBER, style: StrokeStyle(lineWidth: 5, lineCap: .round)).rotationEffect(.degrees(-90))
      Circle().trim(from: 0, to: greenEnd)
        .stroke(GREEN, style: StrokeStyle(lineWidth: 5, lineCap: .round)).rotationEffect(.degrees(-90))
      if allHere {
        Image(systemName: "checkmark").font(.system(size: size * 0.3, weight: .bold)).foregroundColor(GREEN)
      } else if let d = deadline {
        (Text("~") + Text(d, style: .relative)).font(.system(size: size * 0.2, weight: .bold))
          .foregroundColor(.white).monospacedDigit().lineLimit(1).minimumScaleFactor(0.55).frame(width: size * 0.78)
      } else {
        Text("\(here)/\(total)").font(.system(size: size * 0.24, weight: .bold)).foregroundColor(.white.opacity(0.85))
      }
    }
    .frame(width: size, height: size)
  }
}

/// GROUP body — three zones L→R: overlapping avatars · stacked status counts · progress ring.
private struct GroupBody: View {
  let state: PlingLiveActivityAttributes.ContentState
  var body: some View {
    HStack(spacing: 12) {
      AvatarStack(members: state.members, overflow: state.overflow, size: 32)
      VStack(alignment: .leading, spacing: 5) {
        CountDot(color: GREEN, text: "\(state.hereCount) here")
        CountDot(color: AMBER, text: "\(state.onTheWayCount) on the way")
      }
      Spacer(minLength: 6)
      StatusRing(here: state.hereCount, onWay: state.onTheWayCount, total: state.totalCount, deadline: state.etaDeadline, size: 54)
    }
  }
}

/// 1-ON-1 body — their avatar with a status-color BORDER (not a progress arc) + their status line +
/// place subline, then a second row mirroring YOUR status (the mutual nudge).
private struct OneOnOneBody: View {
  let state: PlingLiveActivityAttributes.ContentState
  let place: String
  private var theyHere: Bool { state.hereCount == 1 }
  private var theirColor: Color { theyHere ? GREEN : AMBER }
  private var theirName: String { state.members.first?.name ?? "They" }
  @ViewBuilder private var theirStatus: some View {
    if theyHere { Text("\(theirName) · here") }
    else if let d = state.etaDeadline { Text("\(theirName) · ") + Text(d, style: .relative) + Text(" away") }
    else { Text("\(theirName) · on the way") }
  }
  var body: some View {
    VStack(alignment: .leading, spacing: 9) {
      HStack(spacing: 11) {
        if let m = state.members.first {
          AvatarCircle(initials: m.initial, colorA: m.colorA, colorB: m.colorB, size: 38)
            .overlay(Circle().stroke(theirColor, lineWidth: 2.5).padding(-3))
        }
        VStack(alignment: .leading, spacing: 2) {
          HStack(spacing: 6) {
            Circle().fill(theirColor).frame(width: 7, height: 7)
            theirStatus.font(.system(size: 14, weight: .bold)).foregroundColor(.white).monospacedDigit().lineLimit(1)
          }
          if !theyHere && !place.isEmpty {
            Text("heading to \(place)").font(.system(size: 11.5)).foregroundColor(.white.opacity(0.5)).lineLimit(1)
          }
        }
        Spacer(minLength: 0)
      }
      YourStatusRow(myState: state.myState)
    }
  }
}

/// Your own status line for the 1-on-1 — the "they're moving, are you?" nudge.
private struct YourStatusRow: View {
  let myState: String
  private var color: Color { myState == "here" ? GREEN : myState == "onway" ? AMBER : GRAY_DOT }
  private var text: String {
    myState == "here" ? "You're here" : myState == "onway" ? "You're on your way" : "You haven't set off yet"
  }
  var body: some View {
    HStack(spacing: 6) {
      Circle().fill(color).frame(width: 7, height: 7)
      Text(text).font(.system(size: 12.5, weight: .semibold)).foregroundColor(myState == "idle" ? .white.opacity(0.55) : color)
    }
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

/// Primary pill — gradient, icon + label. Drives MY status.
private struct PrimaryPill: View {
  let icon: String
  let label: String
  var body: some View {
    HStack(spacing: 6) {
      Image(systemName: icon).font(.system(size: 13, weight: .bold))
      Text(label).font(.system(size: 14, weight: .bold))
    }
    .foregroundColor(.white)
    .frame(maxWidth: .infinity, minHeight: 38)
    .background(LinearGradient(colors: [Color(hex: "#F0568E"), Color(hex: "#D6356F")], startPoint: .top, endPoint: .bottom))
    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
  }
}

/// Buttons reflect MY status:
///  idle  → primary "On my way" (walk) + secondary "Can't make it"
///  onway → primary "I'm here" (location pin) + secondary "Can't make it"
///  here  → a confirmed "You're here" pill (Can't hidden)
private struct ActionButtons: View {
  let myState: String
  var body: some View {
    if myState == "here" {
      HStack(spacing: 6) {
        Image(systemName: "mappin.circle.fill").font(.system(size: 14, weight: .bold))
        Text("You're here").font(.system(size: 14, weight: .bold))
      }
      .foregroundColor(GREEN)
      .frame(maxWidth: .infinity, minHeight: 38)
      .background(GREEN.opacity(0.14))
      .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
    } else {
      HStack(spacing: 8) {
        if myState == "onway" {
          Button(intent: HangoutHereIntent()) { PrimaryPill(icon: "mappin.circle.fill", label: "I'm here") }
        } else {
          Button(intent: HangoutOnMyWayIntent()) { PrimaryPill(icon: "figure.walk", label: "On my way") }
        }
        // Secondary — lighter + smaller. Hidden once arrived (handled by the `here` branch above).
        Button(intent: HangoutCantIntent()) {
          Text("Can't make it").font(.system(size: 13, weight: .semibold))
            .foregroundColor(.white.opacity(0.8)).lineLimit(1)
            .frame(maxWidth: 118, minHeight: 38).padding(.horizontal, 8)
            .background(Color.white.opacity(0.10))
            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        }
      }
      .buttonStyle(.plain)
    }
  }
}

// MARK: - Lock Screen (white card)

private struct LockScreenHangoutView: View {
  let attributes: PlingLiveActivityAttributes
  let state: PlingLiveActivityAttributes.ContentState

  private var oneOnOne: Bool { state.totalCount == 1 }
  private var responded: Int { state.hereCount + state.onTheWayCount }

  var body: some View {
    // No inner .background — `.activityBackgroundTint` paints the rounded card.
    VStack(alignment: .leading, spacing: 11) {
      HangoutHeader(title: attributes.title)

      if oneOnOne {
        OneOnOneBody(state: state, place: attributes.place)
      } else if responded == 0 {
        // Collapsed — nobody's responded yet. Just the ring + a waiting line; expands to GroupBody
        // (avatars + counts) as people tap On my way / I'm here.
        HStack(spacing: 11) {
          StatusRing(here: 0, onWay: 0, total: state.totalCount, deadline: nil, size: 44)
          Text("Waiting for the crew…").font(.system(size: 13, weight: .semibold)).foregroundColor(.white.opacity(0.6))
          Spacer(minLength: 0)
        }
      } else {
        GroupBody(state: state)
      }

      ActionButtons(myState: state.myState)
    }
    .padding(.horizontal, 16).padding(.vertical, 12)
  }
}

// MARK: - Activity (Lock Screen + Dynamic Island)

struct PlingHangoutActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: PlingLiveActivityAttributes.self) { context in
      LockScreenHangoutView(attributes: context.attributes, state: context.state)
        .activityBackgroundTint(CARD_DARK)
        .activitySystemActionForegroundColor(.white)

    } dynamicIsland: { context in
      let s = context.state
      let oneOnOne = (s.hereCount + s.onTheWayCount) == 1 && s.members.count == 1

      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          VStack(alignment: .leading, spacing: 6) {
            Text(context.attributes.title).font(.system(size: 15, weight: .bold)).foregroundColor(.white).lineLimit(1)
            if oneOnOne {
              let c = s.hereCount == 1 ? GREEN : PINK
              HStack(spacing: 5) {
                Circle().fill(c).frame(width: 7, height: 7)
                Group {
                  if s.hereCount == 1 { Text("Here now") }
                  else if let d = s.etaDeadline { Text("~") + Text(d, style: .relative) }
                  else { Text("On the way") }
                }.font(.system(size: 13, weight: .semibold)).foregroundColor(c).monospacedDigit()
              }
            } else {
              CountsLine(hereCount: s.hereCount, onTheWayCount: s.onTheWayCount, stacked: true)
              if s.onTheWayCount > 0, let d = s.etaDeadline {
                (Text("~") + Text(d, style: .relative)).font(.system(size: 12, weight: .bold))
                  .foregroundColor(.white.opacity(0.85)).monospacedDigit()
              }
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
          ActionButtons(myState: s.myState).padding(.top, 2)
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

// MARK: - Xcode Canvas previews (fake data — no full app build/install)
// Lock Screen + Dynamic Island render straight in the canvas. The picker above the canvas swaps
// between the content states below; both forms hot-reload as you edit the views.

extension PlingLiveActivityAttributes {
  static var preview: PlingLiveActivityAttributes {
    PlingLiveActivityAttributes(title: "Hangout at Adriatico's", hangoutId: "demo", place: "Berry Café")
  }
}

extension PlingLiveActivityAttributes.ContentState {
  /// A crew on the way — rings + ETAs + overflow pill (the multi-person layout).
  static var crew: PlingLiveActivityAttributes.ContentState {
    .init(hereCount: 2, onTheWayCount: 3, totalCount: 6, members: [
      PlingHangoutMember(initial: "J", colorA: "#ff8a5c", colorB: "#9a5cf0", etaMinutes: 4),
      PlingHangoutMember(initial: "S", colorA: "#5cc8ff", colorB: "#5c6cf0", etaMinutes: 9),
      PlingHangoutMember(initial: "A", colorA: "#ffb27a", colorB: "#ff7a9c", etaMinutes: 14),
    ], overflow: 1, etaDeadlineEpoch: Date().addingTimeInterval(14 * 60).timeIntervalSince1970, myState: "idle")
  }
  /// One friend en route — the 1-on-1 mutual layout (status-border avatar + your-status row).
  static var solo: PlingLiveActivityAttributes.ContentState {
    .init(hereCount: 0, onTheWayCount: 1, totalCount: 1, members: [
      PlingHangoutMember(initial: "E", name: "Emily", colorA: "#ff8a5c", colorB: "#9a5cf0", etaMinutes: 6),
    ], overflow: 0, etaDeadlineEpoch: Date().addingTimeInterval(6 * 60).timeIntervalSince1970, myState: "onway")
  }
}

#Preview("Live Activity · Lock Screen", as: .content, using: PlingLiveActivityAttributes.preview) {
  PlingHangoutActivity()
} contentStates: {
  PlingLiveActivityAttributes.ContentState.crew
  PlingLiveActivityAttributes.ContentState.solo
}

#Preview("Live Activity · Dynamic Island", as: .dynamicIsland(.expanded), using: PlingLiveActivityAttributes.preview) {
  PlingHangoutActivity()
} contentStates: {
  PlingLiveActivityAttributes.ContentState.crew
  PlingLiveActivityAttributes.ContentState.solo
}
