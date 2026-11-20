import AppIntents

struct OpenSongLibraryShortcutIntent: AppIntent {
    static var title: LocalizedStringResource = "Open Song Library"
    static var description = IntentDescription("Browse songs and practice collections.")
    static var openAppWhenRun = true

    func perform() async throws -> some IntentResult {
        UserDefaults.standard.set("library", forKey: "chordHero.pendingLaunch")
        return .result()
    }
}

struct OpenSongCoachShortcutIntent: AppIntent {
    static var title: LocalizedStringResource = "Open Song Coach"
    static var description = IntentDescription("Continue to Song Coach.")
    static var openAppWhenRun = true

    func perform() async throws -> some IntentResult {
        UserDefaults.standard.set("coach", forKey: "chordHero.pendingLaunch")
        return .result()
    }
}

struct SongLibraryShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: OpenSongLibraryShortcutIntent(),
            phrases: ["Open \(.applicationName) Song Library"],
            shortTitle: "Song Library",
            systemImageName: "music.note.list"
        )
        AppShortcut(
            intent: OpenSongCoachShortcutIntent(),
            phrases: ["Open \(.applicationName) Song Coach"],
            shortTitle: "Song Coach",
            systemImageName: "play.rectangle"
        )
    }
}
