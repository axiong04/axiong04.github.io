import ActivityKit

/* Live Activity data contract for a hangout (Lock Screen + Dynamic Island).

   ⚠️ THIS FILE IS DUPLICATED, BYTE-FOR-BYTE, in modules/pling-widget/ios/PlingLiveActivityAttributes.swift
   The app target (native module) STARTS/UPDATES the activity; the widget extension RENDERS it.
   ActivityKit matches the app's request to the widget's ActivityConfiguration by the attribute
   TYPE NAME, so both targets must compile an identical `PlingLiveActivityAttributes`. Keep them in
   sync — edit both, or the activity will start but render blank. */

public struct PlingHangoutMember: Codable, Hashable {
  public var initial: String
  public var name: String?         // first name — used in the 1-on-1 status line ("Emily · 6 min away")
  public var colorA: String        // avatar gradient start (hex)
  public var colorB: String        // avatar gradient end (hex)
  public var etaMinutes: Int?      // minutes away (on the way → "N min"); nil = arrived

  public init(initial: String, name: String? = nil, colorA: String, colorB: String, etaMinutes: Int?) {
    self.initial = initial; self.name = name; self.colorA = colorA; self.colorB = colorB; self.etaMinutes = etaMinutes
  }
}

public struct PlingLiveActivityAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var hereCount: Int            // arrived (green)
    public var onTheWayCount: Int        // tapped "On my way" (amber)
    public var totalCount: Int           // ring baseline = here + on-the-way + no-reply remainder
    public var members: [PlingHangoutMember] // the OTHER members' avatars (1-on-1 → the one person)
    public var overflow: Int             // members beyond those shown → "+N"
    public var etaDeadlineEpoch: Double? // aggregate "everyone here by" deadline (longest amber ETA)
    public var myState: String           // "idle" | "onway" | "here" — drives the buttons + your-status row

    public init(hereCount: Int, onTheWayCount: Int, totalCount: Int = 0, members: [PlingHangoutMember], overflow: Int, etaDeadlineEpoch: Double? = nil, myState: String = "idle") {
      self.hereCount = hereCount; self.onTheWayCount = onTheWayCount; self.totalCount = totalCount
      self.members = members; self.overflow = overflow; self.etaDeadlineEpoch = etaDeadlineEpoch; self.myState = myState
    }

    /// Aggregate ETA deadline as a Date — SwiftUI counts down loosely from this locally, no recompute.
    public var etaDeadline: Date? { etaDeadlineEpoch.map { Date(timeIntervalSince1970: $0) } }
  }

  public var title: String       // "Hangout at Adriatico's"
  public var hangoutId: String   // the hangout the buttons act on
  public var place: String       // venue short name — 1-on-1 subline "heading to {place}"

  public init(title: String, hangoutId: String, place: String = "") {
    self.title = title; self.hangoutId = hangoutId; self.place = place
  }
}
