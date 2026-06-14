import SwiftUI

extension Color {
  /// Parse "#RRGGBB" / "#AARRGGBB". Falls back to clear on bad input.
  init(hex: String) {
    let s = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
    var v: UInt64 = 0
    Scanner(string: s).scanHexInt64(&v)
    let a, r, g, b: UInt64
    switch s.count {
    case 8: (a, r, g, b) = (v >> 24 & 0xff, v >> 16 & 0xff, v >> 8 & 0xff, v & 0xff)
    default: (a, r, g, b) = (255, v >> 16 & 0xff, v >> 8 & 0xff, v & 0xff)
    }
    self.init(.sRGB, red: Double(r) / 255, green: Double(g) / 255, blue: Double(b) / 255, opacity: Double(a) / 255)
  }
}

enum Theme {
  // Available: #F97316 (top-left) → #E0457E (52%) → #A23FC8 (bottom-right)
  static let availableBackground = LinearGradient(
    stops: [
      .init(color: Color(hex: "#F97316"), location: 0.0),
      .init(color: Color(hex: "#E0457E"), location: 0.52),
      .init(color: Color(hex: "#A23FC8"), location: 1.0),
    ],
    startPoint: .topLeading, endPoint: .bottomTrailing
  )

  // Busy: #5B4BC4 → #3B2F8F
  static let busyBackground = LinearGradient(
    colors: [Color(hex: "#5B4BC4"), Color(hex: "#3B2F8F")],
    startPoint: .topLeading, endPoint: .bottomTrailing
  )

  static func background(available: Bool) -> LinearGradient {
    available ? availableBackground : busyBackground
  }

  // Eyebrow "YOUR STATUS" opacity differs slightly per state in the designs.
  static func eyebrow(available: Bool) -> Color {
    .white.opacity(available ? 0.7 : 0.6)
  }

  static let subtitle = Color.white.opacity(0.82)

  // Toggle pill dot + label per state.
  static func toggleDot(available: Bool) -> Color {
    available ? Color(hex: "#E24B4A") : Color(hex: "#2BA85C")
  }
  static func toggleLabelColor(available: Bool) -> Color {
    available ? Color(hex: "#D4537E") : Color(hex: "#1B873F")
  }
  static func toggleLabel(available: Bool) -> String {
    available ? "Be busy" : "Be free"
  }

  static let cardBackground = Color.white
  static let friendName = Color(hex: "#2A2A2A")

  // Overflow card neutrals differ subtly between available / busy backgrounds.
  static func overflowCardBackground(available: Bool) -> Color {
    Color.white.opacity(0.82)
  }
  static func overflowCircle(available: Bool) -> Color {
    available ? Color(hex: "#F0ECEF") : Color(hex: "#EAE6F2")
  }
  static func overflowText(available: Bool) -> Color {
    available ? Color(hex: "#8A6A78") : Color(hex: "#6B5E96")
  }
}

/// A gradient avatar circle with white initials (matches the app's avatars).
struct AvatarCircle: View {
  let initials: String
  let colorA: String
  let colorB: String
  var size: CGFloat = 26
  var strokeColor: Color? = nil
  var strokeWidth: CGFloat = 0

  var body: some View {
    Circle()
      .fill(LinearGradient(colors: [Color(hex: colorA), Color(hex: colorB)],
                           startPoint: .topLeading, endPoint: .bottomTrailing))
      .frame(width: size, height: size)
      .overlay(
        Text(initials)
          .font(.system(size: size * 0.36, weight: .bold))
          .foregroundColor(.white)
      )
      .overlay(
        strokeWidth > 0 ? Circle().stroke(strokeColor ?? .white, lineWidth: strokeWidth) : nil
      )
  }
}
