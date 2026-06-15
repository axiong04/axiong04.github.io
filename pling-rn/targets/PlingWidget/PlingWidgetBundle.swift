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
