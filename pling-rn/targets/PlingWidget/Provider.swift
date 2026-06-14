import WidgetKit

struct PresenceEntry: TimelineEntry {
  let date: Date
  let presence: Presence
}

/// The app reloads timelines immediately on every presence change (lib/widget.ts), so this provider
/// mainly needs a sane fallback cadence + entries at the boundaries where friend cards recolor /
/// drop off as their timers run down.
struct Provider: TimelineProvider {
  func placeholder(in context: Context) -> PresenceEntry {
    PresenceEntry(date: Date(), presence: .sample)
  }

  func getSnapshot(in context: Context, completion: @escaping (PresenceEntry) -> Void) {
    let p = context.isPreview ? .sample : Presence.load()
    completion(PresenceEntry(date: Date(), presence: p))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<PresenceEntry>) -> Void) {
    let presence = Presence.load()
    let now = Date()

    // Re-render every 5 minutes so countdowns/urgency colors stay current even without an app write.
    var entries: [PresenceEntry] = []
    for i in 0..<6 {
      let date = Calendar.current.date(byAdding: .minute, value: i * 5, to: now) ?? now
      entries.append(PresenceEntry(date: date, presence: presence))
    }
    let refreshAt = Calendar.current.date(byAdding: .minute, value: 30, to: now) ?? now.addingTimeInterval(1800)
    completion(Timeline(entries: entries, policy: .after(refreshAt)))
  }
}
