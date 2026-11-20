import SwiftData
import SwiftUI

struct TodayWorkspaceView: View {
    let content: AppContent
    @Query private var profiles: [StudentProfile]
    @Query private var progress: [ChordProgress]

    private var profile: StudentProfile? { profiles.first(where: \.isSelected) ?? profiles.first }
    private var repetitions: Int { progress.filter { $0.profileID == profile?.id }.reduce(0) { $0 + $1.repetitions } }
    private var reviewsDue: Int {
        progress.filter { $0.profileID == profile?.id && ($0.nextReviewAt ?? .distantFuture) <= .now }.count
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                VStack(alignment: .leading, spacing: 5) {
                    Text("Today").font(.largeTitle.bold())
                    Text(profile.map { "Ready when you are, \($0.name)." } ?? "Choose a focused session and get started.")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }

                HStack(spacing: 0) {
                    TodayMetric(value: "\(reviewsDue)", title: "Reviews due", symbol: "arrow.clockwise")
                    Divider().frame(height: 42)
                    TodayMetric(value: "\(repetitions)", title: "Repetitions", symbol: "checkmark.circle")
                }
                .padding(.vertical, 14)
                .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 14, style: .continuous))

                VStack(spacing: 0) {
                    NavigationLink { TrainerView(content: content) } label: {
                        WorkspaceLinkRow(title: "Start Trainer", detail: "Practice chord changes", symbol: "timer", identifier: "Trainer")
                    }
                    Divider().padding(.leading, 58)
                    NavigationLink { SongCoachView(content: content) } label: {
                        WorkspaceLinkRow(title: "Song Coach", detail: "Continue with a song", symbol: "music.note.list")
                    }
                    Divider().padding(.leading, 58)
                    NavigationLink { LibraryView(content: content) } label: {
                        WorkspaceLinkRow(title: "Chord Library", detail: "Find a shape or review a chord", symbol: "books.vertical")
                    }
                }
                .background(.background, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            .padding(20)
        }
        .studioScreenBackground()
        .navigationTitle("Today")
        .navigationBarTitleDisplayMode(.inline)
    }
}

struct SongsWorkspaceView: View {
    let content: AppContent
    @AppStorage("chordHero.pendingLaunch") private var pendingLaunch = ""
    @State private var openLibraryShortcut = false
    @State private var openCoachShortcut = false

    var body: some View {
        ScrollView {
            WorkspaceList(title: "Songs", subtitle: "Browse your catalogue or work through a song.") {
                NavigationLink { SongLibraryView(content: content) } label: {
                    WorkspaceLinkRow(title: "Song Library", detail: "Browse songs and collections", symbol: "music.note.list")
                }
                Divider().padding(.leading, 58)
                NavigationLink { SongCoachView(content: content) } label: {
                    WorkspaceLinkRow(title: "Song Coach", detail: "Practice chord changes in context", symbol: "play.rectangle")
                }
            }
        }
        .navigationDestination(isPresented: $openLibraryShortcut) { SongLibraryView(content: content) }
        .navigationDestination(isPresented: $openCoachShortcut) { SongCoachView(content: content) }
        .onAppear {
            switch pendingLaunch {
            case "library": openLibraryShortcut = true
            case "coach": openCoachShortcut = true
            default: break
            }
            if !pendingLaunch.isEmpty { pendingLaunch = "" }
        }
        .studioScreenBackground()
        .navigationTitle("Songs")
        .navigationBarTitleDisplayMode(.inline)
    }
}

struct ChordsWorkspaceView: View {
    let content: AppContent

    var body: some View {
        ScrollView {
            WorkspaceList(title: "Chords", subtitle: "Explore voicings or open a printable reference.") {
                NavigationLink { LibraryView(content: content) } label: {
                    WorkspaceLinkRow(title: "Chord Library", detail: "Search, compare, and practice", symbol: "books.vertical")
                }
                Divider().padding(.leading, 58)
                NavigationLink { ChordChartView(content: content) } label: {
                    WorkspaceLinkRow(title: "Chord Chart", detail: "Browse and print chord diagrams", symbol: "rectangle.grid.3x2")
                }
            }
        }
        .studioScreenBackground()
        .navigationTitle("Chords")
        .navigationBarTitleDisplayMode(.inline)
    }
}

struct WorkspaceList<Content: View>: View {
    let title: String
    let subtitle: String
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            VStack(alignment: .leading, spacing: 5) {
                Text(title).font(.largeTitle.bold())
                Text(subtitle).font(.subheadline).foregroundStyle(.secondary)
            }
            VStack(spacing: 0) { content }
                .background(.background, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
        .padding(20)
    }
}

struct WorkspaceLinkRow: View {
    let title: String
    let detail: String
    let symbol: String
    var identifier: String? = nil

    var body: some View {
        HStack(spacing: 14) {
            Image(systemName: symbol)
                .font(.title3.weight(.semibold))
                .foregroundStyle(ChordHeroStyle.accent)
                .frame(width: 42, height: 42)
                .background(ChordHeroStyle.accent.opacity(0.11), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.headline).accessibilityIdentifier(identifier ?? title)
                Text(detail).font(.subheadline).foregroundStyle(.secondary)
            }
            Spacer(minLength: 8)
            Image(systemName: "chevron.right")
                .font(.caption.weight(.semibold))
                .foregroundStyle(.tertiary)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
        .contentShape(Rectangle())
        .foregroundStyle(.primary)
    }
}

private struct TodayMetric: View {
    let value: String
    let title: String
    let symbol: String

    var body: some View {
        HStack(spacing: 9) {
            Image(systemName: symbol).foregroundStyle(ChordHeroStyle.accent)
            VStack(alignment: .leading, spacing: 1) {
                Text(value).font(.headline.monospacedDigit())
                Text(title).font(.caption).foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
    }
}
