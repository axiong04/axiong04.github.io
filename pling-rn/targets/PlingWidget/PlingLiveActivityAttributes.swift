import ActivityKit

/* Live Activity data contract for a hangout (Lock Screen + Dynamic Island).

   ⚠️ THIS FILE IS DUPLICATED, BYTE-FOR-BYTE, in modules/pling-widget/ios/PlingLiveActivityAttributes.swift
   The app target (native module) STARTS/UPDATES the activity; the widget extension RENDERS it.
   ActivityKit matches the app's request to the widget's ActivityConfiguration by the attribute
   TYPE NAME, so both targets must compile an identical `PlingLiveActivityAttributes`. Keep them in
   sync — edit both, or the activity will start but render blank. */

public struct PlingHangoutMember: Codable, Hashable {
  public var initial: String
  public var colorA: String        // avatar gradient start (hex)
  public var colorB: String        // avatar gradient end (hex)
  public var etaMinutes: Int?      // minutes away (on the way → ring + "N min"); nil = arrived

  public init(initial: String, colorA: String, colorB: String, etaMinutes: Int?) {
    self.initial = initial; self.colorA = colorA; self.colorB = colorB; self.etaMinutes = etaMinutes
  }
}

public struct PlingLiveActivityAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var hereCount: Int            // arrived ("N here")
    public var onTheWayCount: Int        // en route ("N on the way")
    public var members: [PlingHangoutMember] // the on-the-way people (with ETA), first ~3 shown w/ rings
    public var overflow: Int             // on-the-way people beyond those shown → "+N"

    public init(hereCount: Int, onTheWayCount: Int, members: [PlingHangoutMember], overflow: Int) {
      self.hereCount = hereCount; self.onTheWayCount = onTheWayCount; self.members = members; self.overflow = overflow
    }
  }

  public var title: String       // "Hangout at Adriatico's"
  public var hangoutId: String   // the hangout the I'm-here / Can't-make-it buttons act on

  public init(title: String, hangoutId: String) { self.title = title; self.hangoutId = hangoutId }
}
