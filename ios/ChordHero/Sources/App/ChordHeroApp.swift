import SwiftData
import SwiftUI

@main
struct ChordHeroApp: App {
    @StateObject private var contentStore = ContentStore()
    @StateObject private var audio = SynthAudioService()
    @StateObject private var recorder = SongRecorderService()
    @StateObject private var midi = MIDIService()
    private let container: ModelContainer

    init() {
        do {
            let support = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
                .appendingPathComponent("ChordHero", isDirectory: true)
            try FileManager.default.createDirectory(at: support, withIntermediateDirectories: true)
            let configuration = ModelConfiguration(url: support.appendingPathComponent("ChordHero.store"))
            container = try ModelContainer(for: StudentProfile.self, ChordProgress.self, CustomPracticePack.self, SongLibraryCollection.self, ImportedSongRecord.self, CustomSongRecord.self, SongPracticeRecord.self, SongQueueHistory.self, WeeklyPracticeGoal.self, SongRecordingRecord.self, configurations: configuration)
        } catch {
            let fallback = ModelConfiguration(isStoredInMemoryOnly: true)
            container = try! ModelContainer(for: StudentProfile.self, ChordProgress.self, CustomPracticePack.self, SongLibraryCollection.self, ImportedSongRecord.self, CustomSongRecord.self, SongPracticeRecord.self, SongQueueHistory.self, WeeklyPracticeGoal.self, SongRecordingRecord.self, configurations: fallback)
        }
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(contentStore)
                .environmentObject(audio)
                .environmentObject(recorder)
                .environmentObject(midi)
        }
        .modelContainer(container)
    }
}

private enum AppSection: Hashable { case today, practice, songs, chords, tools }

struct RootView: View {
    @AppStorage("chordHero.displayLanguage") private var displayLanguage = "auto"
    @AppStorage("chordHero.appearance") private var appearance = "system"
    @EnvironmentObject private var store: ContentStore
    @Environment(\.modelContext) private var context
    @Environment(\.scenePhase) private var scenePhase
    @EnvironmentObject private var audio: SynthAudioService
    @State private var selection: AppSection = .today
    @AppStorage("chordHero.pendingLaunch") private var pendingLaunch = ""

    var body: some View {
        Group {
            if let content = store.content {
                TabView(selection: $selection) {
                    NavigationStack { TodayWorkspaceView(content: content) }
                        .tabItem { Label("Today", systemImage: "sun.max") }
                        .tag(AppSection.today)
                    NavigationStack { PracticeDashboard(content: content) }
                        .tabItem { Label("Practice", systemImage: "guitars") }
                        .tag(AppSection.practice)
                    NavigationStack { SongsWorkspaceView(content: content) }
                        .tabItem { Label("Songs", systemImage: "music.note.list") }
                        .tag(AppSection.songs)
                    NavigationStack { ChordsWorkspaceView(content: content) }
                        .tabItem { Label("Chords", systemImage: "music.note") }
                        .tag(AppSection.chords)
                    NavigationStack { ToolsView(content: content) }
                        .tabItem { Label("Tools", systemImage: "wrench.and.screwdriver") }
                        .tag(AppSection.tools)
                }
                .tint(ChordHeroStyle.accent)
                .toolbarBackground(.ultraThinMaterial, for: .tabBar)
                .toolbarBackground(.visible, for: .tabBar)
                .task { _ = try? PersistenceCoordinator.selectedProfile(in: context) }
            } else if let message = store.errorMessage {
                ContentUnavailableView("Content unavailable", systemImage: "exclamationmark.triangle", description: Text(message))
            } else { ProgressView("Loading Chord Hero…") }
        }
        .fontDesign(.rounded)
        .environment(\.locale, resolvedLocale)
        .environment(\.layoutDirection, ["ar", "he", "ur"].contains(resolvedLocale.language.languageCode?.identifier ?? "") ? .rightToLeft : .leftToRight)
        .preferredColorScheme(preferredColorScheme)
        .onAppear { if !pendingLaunch.isEmpty { selection = .songs } }
        .onChange(of: pendingLaunch) { _, value in if !value.isEmpty { selection = .songs } }
        .onChange(of: scenePhase) { _, phase in if phase != .active { audio.stop() } }
    }

    private var preferredColorScheme: ColorScheme? {
        switch appearance {
        case "light": .light
        case "dark": .dark
        default: nil
        }
    }

    private var resolvedLocale: Locale {
        guard displayLanguage != "auto" else { return .autoupdatingCurrent }
        return Locale(identifier: displayLanguage.replacingOccurrences(of: "-", with: "_"))
    }
}
