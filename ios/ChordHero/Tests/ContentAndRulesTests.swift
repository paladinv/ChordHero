import XCTest
import SwiftData
@testable import ChordHero

final class ContentAndRulesTests: XCTestCase {
    func testBundledContentInventoryAndReferences() throws {
        let bundle = Bundle(for: ContentAndRulesTests.self)
        let repository = BundleContentRepository(bundle: bundle)
        let content = try repository.load()
        XCTAssertFalse(content.chords.isEmpty)
        XCTAssertFalse(content.exercises.isEmpty)
        XCTAssertFalse(content.songs.isEmpty)
        XCTAssertTrue(content.tunings.contains { $0.id == "standard-7" && $0.strings.count == 7 && $0.semitoneOffsets.count == 7 })
        XCTAssertTrue(content.levels.flatMap(\.chordIds).allSatisfy { content.chordByID[$0] != nil })
    }

    func testSharedOfflinePackGoldenFixturePreservesOrderedSetlistDetails() throws {
        var repositoryRoot = URL(fileURLWithPath: #filePath)
        for _ in 0..<4 { repositoryRoot.deleteLastPathComponent() }
        let fixture = repositoryRoot.appendingPathComponent("shared/content/v1/song-library-pack-golden.json")
        let pack = try JSONDecoder().decode(OfflineRehearsalPack.self, from: Data(contentsOf: fixture))
        XCTAssertEqual(pack.setlist.targetDurationMinutes, 35)
        XCTAssertEqual(pack.setlist.entries.count, 3)
        XCTAssertEqual(pack.setlist.entries[0].songId, pack.setlist.entries[1].songId)
        XCTAssertEqual(pack.setlist.entries[0].performance?.tempo, 72)
        XCTAssertEqual(pack.setlist.entries[1].capo, 5)
        XCTAssertEqual(pack.sourceOnly.first?.rights?.status, "unknown")
        XCTAssertEqual(pack.setlist.entries[2].songId, "link-only-song")
    }

    func testAdvancedSharedPackDecodesPortableCoreAndIdentifiesOptionalExtensions() throws {
        var repositoryRoot = URL(fileURLWithPath: #filePath)
        for _ in 0..<4 { repositoryRoot.deleteLastPathComponent() }
        let fixture = repositoryRoot.appendingPathComponent("shared/content/v1/song-library-advanced-portability.json")
        let pack = try JSONDecoder().decode(OfflineRehearsalPack.self, from: Data(contentsOf: fixture))
        XCTAssertEqual(pack.songs.first?.title, "Portability Song")
        XCTAssertEqual(pack.songs.first?.key, "G")
        XCTAssertEqual(pack.songs.first?.chords, ["G", "C"])
        XCTAssertEqual(pack.setlist.entries.first?.variationId, "portability-easy")
        let reencoded = String(decoding: try JSONEncoder().encode(pack), as: UTF8.self)
        XCTAssertFalse(reencoded.contains("lyricSheets"))
        XCTAssertFalse(reencoded.contains("composition"))
    }

    func testBaseFretAndTransposition() {
        XCTAssertEqual(PracticeRules.baseFret(for: ChordDefinition(name: "C", frets: [-1, 3, 2, 0, 1, 0], barre: nil, fingers: [nil, 3, 2, nil, 1, nil])), 1)
        XCTAssertEqual(PracticeRules.baseFret(for: ChordDefinition(name: "C", frets: [-1, 3, 5, 5, 5, 3], barre: BarreDefinition(fret: 3, from: 1, to: 5), fingers: [nil, 1, 3, 4, 4, 1])), 3)
        XCTAssertEqual(PracticeRules.transpose("Cadd9", semitones: 2), "Dadd9")
        XCTAssertEqual(PracticeRules.transpose("Bb", semitones: 1), "B")
    }

    func testReviewIntervalsAndStrength() {
        let start = Date(timeIntervalSince1970: 1_000)
        XCTAssertEqual(PracticeRules.nextReview(after: start, rating: .again), start.addingTimeInterval(4 * 3_600))
        XCTAssertEqual(PracticeRules.nextReview(after: start, rating: .good), start.addingTimeInterval(24 * 3_600))
        XCTAssertEqual(PracticeRules.nextReview(after: start, rating: .easy), start.addingTimeInterval(72 * 3_600))
        XCTAssertEqual(PracticeRules.nextStrength(current: 1, rating: .again), 1)
        XCTAssertEqual(PracticeRules.nextStrength(current: 2, rating: .easy), 4)
    }

    func testTrainerCapsAtTen() {
        var state = TrainerState(status: .running)
        for index in 0..<12 { state.append(chordID: "chord-\(index)") }
        XCTAssertEqual(state.chordIDs.count, 10)
        XCTAssertEqual(state.status, .complete)
        state.reset()
        XCTAssertEqual(state, TrainerState())
    }

    func testSongCountInAndCompletion() {
        var state = SongPlaybackState(status: .countIn)
        for _ in 0..<4 { state.tick(chordCount: 2, beatsPerChord: 2) }
        XCTAssertEqual(state.status, .running)
        for _ in 0..<4 { state.tick(chordCount: 2, beatsPerChord: 2) }
        XCTAssertEqual(state.status, .complete)
        XCTAssertEqual(state.chordIndex, 1)
    }

    func testRightHandSubdivisionRates() {
        let make: (String) -> RightHandExercise = { subdivision in RightHandExercise(id: subdivision, technique: "strumming", difficulty: "beginner", title: "Test", focus: "Test", coaching: "Test", bpm: 60, subdivision: subdivision, pattern: ["D"]) }
        XCTAssertEqual(make("Quarter notes").subdivisionsPerBeat, 1)
        XCTAssertEqual(make("Eighth notes").subdivisionsPerBeat, 2)
        XCTAssertEqual(make("Triplets").subdivisionsPerBeat, 3)
        XCTAssertEqual(make("Sixteenth notes").subdivisionsPerBeat, 4)
    }

    @MainActor
    func testProfileIsolationAndPersistence() throws {
        let configuration = ModelConfiguration(isStoredInMemoryOnly: true)
        let container = try ModelContainer(for: StudentProfile.self, ChordProgress.self, CustomPracticePack.self, SongLibraryCollection.self, ImportedSongRecord.self, CustomSongRecord.self, configurations: configuration)
        let context = container.mainContext
        let first = StudentProfile(name: "First", isSelected: true)
        let second = StudentProfile(name: "Second")
        context.insert(first); context.insert(second)
        let firstProgress = try PersistenceCoordinator.progress(profileID: first.id, chordID: "c-major-open", in: context)
        firstProgress.isFavorite = true
        let secondProgress = try PersistenceCoordinator.progress(profileID: second.id, chordID: "c-major-open", in: context)
        XCTAssertFalse(secondProgress.isFavorite)
        XCTAssertNotEqual(firstProgress.compoundID, secondProgress.compoundID)
    }

    @MainActor
    func testCustomSongSheetPersistsAsOfflineJsonPerProfile() throws {
        let configuration = ModelConfiguration(isStoredInMemoryOnly: true)
        let container = try ModelContainer(for: StudentProfile.self, CustomSongRecord.self, configurations: configuration)
        let context = container.mainContext
        let profile = StudentProfile(name: "Local player")
        context.insert(profile)
        let fixtureSong = try BundleContentRepository(bundle: Bundle(for: ContentAndRulesTests.self)).load().songs[0]
        let data = try JSONEncoder().encode(fixtureSong)
        let record = CustomSongRecord(id: fixtureSong.id, profileID: profile.id, songJSON: String(decoding: data, as: UTF8.self))
        context.insert(record)
        try context.save()
        let fetched = try context.fetch(FetchDescriptor<CustomSongRecord>())
        XCTAssertEqual(fetched.count, 1)
        XCTAssertEqual(try JSONDecoder().decode(SongDefinition.self, from: Data(fetched[0].songJSON.utf8)), fixtureSong)
    }

    func testArrangementPartLanesRoundTripAndLegacySongsRemainReadable() throws {
        let fixtureSong = try BundleContentRepository(bundle: Bundle(for: ContentAndRulesTests.self)).load().songs[0]
        XCTAssertNil(fixtureSong.partLanes, "legacy bundled content without partLanes remains readable")
        let lane = SongArrangementPart(id: "lead", name: "Lead vocal", kind: "lead-vocal", instrument: "vocals", performer: "Alex", notes: "Hold the ending", sections: [SongArrangementPartSection(sectionId: fixtureSong.sections[0].id, content: "Enter after the pickup")])
        let withParts = SongDefinition(id: fixtureSong.id, title: fixtureSong.title, artist: fixtureSong.artist, source: fixtureSong.source, license: fixtureSong.license, rights: fixtureSong.rights, difficulty: fixtureSong.difficulty, bpm: fixtureSong.bpm, key: fixtureSong.key, timeSignature: fixtureSong.timeSignature, tags: fixtureSong.tags, sections: fixtureSong.sections, variations: fixtureSong.variations, origin: fixtureSong.origin, sourceUrl: fixtureSong.sourceUrl, notes: fixtureSong.notes, partLanes: [lane])
        let encoded = try JSONEncoder().encode(withParts)
        XCTAssertEqual(try JSONDecoder().decode(SongDefinition.self, from: encoded).partLanes, [lane])
    }
}
