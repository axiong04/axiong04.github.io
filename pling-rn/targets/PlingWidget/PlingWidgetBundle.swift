import WidgetKit
import SwiftUI

@main
struct PlingWidgetBundle: WidgetBundle {
  var body: some Widget {
    PlingStatusWidget()
    // Hangout Live Activity (Lock Screen + Dynamic Island). ActivityKit needs iOS 16.2+.
    if #available(iOS 16.2, *) { PlingHangoutActivity() }
  }
}

struct PlingStatusWidget: Widget {
  let kind = "PlingStatusWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: Provider()) { entry in
      PlingWidgetEntryView(entry: entry)
    }
    .configurationDisplayName("Pling")
    .description("See who's free and flip your status.")
    .supportedFamilies([.systemSmall, .systemMedium])
    .contentMarginsDisabled() // we control the internal padding to match the design
  }
}

struct PlingWidgetEntryView: View {
  var entry: PresenceEntry
  @Environment(\.widgetFamily) private var family

  var body: some View {
    switch family {
    case .systemSmall:
      SmallWidgetView(presence: entry.presence)
    default:
      MediumWidgetView(presence: entry.presence)
    }
  }
}

// MARK: - Xcode Canvas previews (fake data — no full app build/install)
// Open this file in Xcode (ios/Pling.xcworkspace) and press ⌥⌘↩ to show the canvas. Renders the real
// widget chrome at the right size; edits hot-reload. Presence.sample lives in Shared.swift.
#Preview("Widget · Small", as: .systemSmall) {
  PlingStatusWidget()
} timeline: {
  PresenceEntry(date: .now, presence: .sample)
}

#Preview("Widget · Medium", as: .systemMedium) {
  PlingStatusWidget()
} timeline: {
  PresenceEntry(date: .now, presence: .sample)
}
