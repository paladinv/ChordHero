import SwiftData
import SwiftUI
import UniformTypeIdentifiers

private func songSearchTerms(_ value: String) -> [String] {
    guard let expression = try? NSRegularExpression(pattern: "[a-z0-9#b]+(?:/[a-z0-9#b]+)?") else { return [] }
    let range = NSRange(value.startIndex..<value.endIndex, in: value)
    return expression.matches(in: value, range: range).compactMap { match in
        guard let range = Range(match.range, in: value) else { return nil }
        return String(value[range])
    }
}

private extension Array where Element == SongDefinition {
    func uniquedByID() -> [SongDefinition] {
        var seen = Set<String>()
        return filter { seen.insert($0.id).inserted }
    }
}

private struct SongLibrarySearchIndex {
    private struct Document {
        let song: SongDefinition
        let title: String
        let artist: String
        let tags: [String]
        let content: String
        let terms: Set<String>
        let chords: Set<String>
    }
    private let documents: [Document]

    private static func fold(_ value: String) -> String {
        value.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: .current).lowercased()
    }

    init(songs: [SongDefinition]) {
        let indexedDocuments: [Document] = songs.map { song in
            let title = Self.fold(song.title)
            let artist = Self.fold(song.artist)
            let tags = song.tags.map { Self.fold($0) }
            let metadata = [song.title, song.artist, song.source, song.license, song.rights?.status ?? "", song.rights?.evidence ?? "", song.sourceUrl ?? "", song.key, song.timeSignature] + song.tags
            let sectionText: [String] = song.sections.flatMap { section in
                let blockText: [String] = section.blocks.flatMap { block in
                    (block.text.map { [$0] } ?? []) + (block.chords ?? []) + (block.lines ?? [])
                }
                return [section.title] + blockText
            }
            let content = Self.fold((metadata + sectionText).joined(separator: " "))
            let termText = [title, artist, tags.joined(separator: " "), content].joined(separator: " ")
            let allTerms = Set(songSearchTerms(termText))
            let chords: Set<String> = Set(song.chords.map { chord in Self.fold(chord).filter { !$0.isWhitespace } })
            return Document(song: song, title: title, artist: artist, tags: tags, content: content, terms: allTerms, chords: chords)
        }
        documents = indexedDocuments
    }

    func rank(_ rawQuery: String) -> [(SongDefinition, Int)] {
        let query = Self.fold(rawQuery.trimmingCharacters(in: .whitespacesAndNewlines))
        guard !query.isEmpty else { return documents.map { ($0.song, 0) } }
        let terms = Array(Set(songSearchTerms(query)))
        guard !terms.isEmpty else { return [] }
        let chordPattern = #"^[a-g](?:#|b)?(?:m|maj|min|dim|aug|sus|add)?\d*(?:/[a-g](?:#|b)?)?$"#
        let queryChords: Set<String> = Set(terms.filter { term in
            term.range(of: chordPattern, options: String.CompareOptions.regularExpression) != nil
        })
        let ranked: [(SongDefinition, Int)] = documents.compactMap { entry -> (SongDefinition, Int)? in
            var score = entry.title == query ? 140 : entry.title.hasPrefix(query) ? 100 : entry.title.contains(query) ? 78 : 0
            for term in terms {
                if entry.title.contains(term) { score += 28 }
                else if entry.artist.contains(term) { score += 20 }
                else if entry.tags.contains(where: { $0.contains(term) }) { score += 16 }
                else if entry.chords.contains(term) { score += 36 }
                else if entry.content.contains(term) { score += 8 }
                else if term.count >= 4 && entry.terms.contains(where: { $0.hasPrefix(term) }) { score += 5 }
                else if term.count >= 5 && entry.terms.contains(where: { $0.count >= 4 && editDistanceAtMostOne(term, $0) }) { score += 3 }
                else { return nil }
            }
            if !queryChords.isEmpty {
                let matches = queryChords.filter { entry.chords.contains($0) }.count
                score += matches == queryChords.count ? 50 + matches * 10 : -(queryChords.count - matches) * 14
            }
            return score > 0 ? (entry.song, score) : nil
        }
        return ranked.sorted { $0.1 == $1.1 ? $0.0.title.localizedStandardCompare($1.0.title) == .orderedAscending : $0.1 > $1.1 }
    }
}

private func editDistanceAtMostOne(_ left: String, _ right: String) -> Bool {
    let a = Array(left); let b = Array(right)
    guard abs(a.count - b.count) <= 1 else { return false }
    var i = 0; var j = 0; var edits = 0
    while i < a.count && j < b.count {
        if a[i] == b[j] { i += 1; j += 1; continue }
        edits += 1; if edits > 1 { return false }
        if a.count > b.count { i += 1 } else if b.count > a.count { j += 1 } else { i += 1; j += 1 }
    }
    return edits + ((i < a.count || j < b.count) ? 1 : 0) <= 1
}

struct OfflineSongPerformance: Codable { let notes: String?; let capo: Int?; let tuningId: String?; let tempo: Int?; let simplifiedFallback: Bool? }
struct OfflineSetlistEntry: Codable {
    let songId: String
    let variationId: String?
    let capo: Int?
    let tuningId: String?
    let performance: OfflineSongPerformance?
    let changeNotes: String?
    let breakAfterSeconds: Int?
    init(songId: String, variationId: String? = nil, capo: Int? = nil, tuningId: String? = nil, performance: OfflineSongPerformance? = nil, changeNotes: String? = nil, breakAfterSeconds: Int? = nil) {
        self.songId = songId; self.variationId = variationId; self.capo = capo; self.tuningId = tuningId; self.performance = performance; self.changeNotes = changeNotes; self.breakAfterSeconds = breakAfterSeconds
    }
}
struct OfflineSetlist: Codable {
    let id: String
    let name: String
    let targetDurationMinutes: Int
    let entries: [OfflineSetlistEntry]
    let createdAt: String
    let updatedAt: String
    let transitionBreakSeconds: Int?
    init(id: String, name: String, targetDurationMinutes: Int, entries: [OfflineSetlistEntry], createdAt: String, updatedAt: String, transitionBreakSeconds: Int?) {
        self.id = id; self.name = name; self.targetDurationMinutes = targetDurationMinutes; self.entries = entries; self.createdAt = createdAt; self.updatedAt = updatedAt; self.transitionBreakSeconds = transitionBreakSeconds
    }
}
struct OfflineSourceLink: Codable { let songId: String; let title: String; let artist: String; let url: String; let license: String; let rights: SongRightsMetadata? }
struct OfflineRehearsalPack: Codable {
    let format: String
    let version: Int
    let createdAt: String
    let setlist: OfflineSetlist
    let songs: [SongDefinition]
    let sourceOnly: [OfflineSourceLink]
    let includesMedia: Bool
}

struct SongLibraryView: View {
    let content: AppContent
    @Environment(\.modelContext) private var context
    @Query private var profiles: [StudentProfile]
    @Query(sort: \SongLibraryCollection.createdAt) private var collections: [SongLibraryCollection]
    @Query(sort: \ImportedSongRecord.importedAt, order: .reverse) private var importedSongs: [ImportedSongRecord]
    @Query(sort: \CustomSongRecord.createdAt) private var customSongRecords: [CustomSongRecord]
    @Query private var practiceRecords: [SongPracticeRecord]
    @Query(sort: \WeeklyPracticeGoal.weekStart, order: .reverse) private var weeklyGoals: [WeeklyPracticeGoal]
    @Query(sort: \SongQueueHistory.completedAt, order: .reverse) private var queueHistory: [SongQueueHistory]
    @State private var search = ""
    @State private var searchIndex: SongLibrarySearchIndex?
    @State private var technique = "All"
    @State private var favoritesOnly = false
    @State private var selectedID: String?
    @State private var selectedVariationID: String?
    @State private var showingSourceForm = false
    @State private var showingSongEditor = false
    @State private var manualTitle = ""
    @State private var manualArtist = ""
    @State private var manualSections = "Verse | G C D G |\nChorus | C G Am F |"
    @State private var manualTab = ""
    @State private var manualPartLanesJSON = "[]"
    @State private var manualLicense = "User-created arrangement"
    @State private var manualKey = "C"
    @State private var manualBPM = 72
    @State private var manualMeter = "4/4"
    @State private var manualInstrument = "guitar"
    @State private var manualTuningID = "standard"
    @State private var manualCapo = 0
    @State private var editingCustomSongID: String?
    @State private var sourceTitle = ""
    @State private var sourceArtist = ""
    @State private var sourceURL = ""
    @State private var sourceNotes = ""
    @State private var message = ""
    @State private var keyFilter = "All"
    @State private var meterFilter = "All"
    @State private var difficultyFilter = "All"
    @State private var originFilter = "All"
    @State private var libraryFilter = "All"
    @State private var selectedSongIDs: Set<String> = []
    @State private var undoCollectionID: UUID?
    @State private var packURL: URL?
    @State private var showingPackShare = false
    @State private var showingPackImport = false
    @State private var showingPackReview = false
    @State private var pendingOfflinePack: OfflineRehearsalPack?
    @AppStorage("chordHero.songLibrary.recommendationFocus") private var recommendationFocus = "balanced"

    private var profile: StudentProfile? { profiles.first(where: \.isSelected) ?? profiles.first }
    private var customSongs: [SongDefinition] {
        guard let profile else { return [] }
        return customSongRecords.filter { $0.profileID == profile.id }.compactMap { record in
            guard let data = record.songJSON.data(using: .utf8) else { return nil }
            return try? JSONDecoder().decode(SongDefinition.self, from: data)
        }
    }
    private var sourceLinkSongs: [SongDefinition] {
        guard let profile else { return [] }
        return importedSongs.filter { $0.profileID == profile.id }.map { record in
            let variation = SongVariation(id: "source-\(record.id.uuidString)", name: "Source link", technique: "strumming", key: "C", timeSignature: "4/4", bpm: 80, tuningId: "standard", capo: 0, pattern: "Open the original source", feel: "This record stores a link, not an offline song sheet.", instrument: "guitar", tuningLabel: "Standard")
            return SongDefinition(id: record.id.uuidString, title: record.title, artist: record.artist, source: "External source link", license: "Not verified", rights: SongRightsMetadata(status: record.rightsStatus ?? "unknown", evidence: record.rightsEvidence, provider: nil, verifiedAt: nil), difficulty: "source link", bpm: 80, key: "C", timeSignature: "4/4", tags: ["source-link"], sections: [], variations: [variation], origin: "source-link", sourceUrl: record.sourceURL, notes: record.notes)
        }
    }
    private var allSongs: [SongDefinition] { (content.songs + customSongs + sourceLinkSongs).uniquedByID() }
    private var contentWithCustomSongs: AppContent { AppContent(chords: content.chords, levels: content.levels, progressionPacks: content.progressionPacks, exercises: content.exercises, techniques: content.techniques, difficulties: content.difficulties, songs: allSongs, chordTips: content.chordTips, tunings: content.tunings, sampleVoices: content.sampleVoices, rightHandPatterns: content.rightHandPatterns) }
    private var songs: [SongDefinition] {
        let ranked = (searchIndex ?? SongLibrarySearchIndex(songs: allSongs)).rank(search)
        return ranked.compactMap { song, score -> (SongDefinition, Int)? in
            let techniqueMatch = technique == "All" || song.variations.contains { $0.technique == technique }
            let favoriteMatch = !favoritesOnly || practiceRecords.contains { $0.profileID == profile?.id && $0.songID == song.id && $0.isFavorite }
            let keyMatch = keyFilter == "All" || song.key == keyFilter || song.variations.contains { $0.key == keyFilter }
            let meterMatch = meterFilter == "All" || song.timeSignature == meterFilter || song.variations.contains { $0.timeSignature == meterFilter }
            let difficultyMatch = difficultyFilter == "All" || song.difficulty.localizedCaseInsensitiveCompare(difficultyFilter) == .orderedSame
            let originMatch = originFilter == "All" || (originFilter == "Bundled" && song.origin == nil) || (originFilter == "Custom" && song.origin == "manual") || (originFilter == "Imported" && song.origin == "imported") || (originFilter == "Source links" && song.origin == "source-link")
            let libraryMatch = libraryFilter == "All" || (collections.first(where: { $0.id.uuidString == libraryFilter })?.songIDs.contains(song.id) ?? false)
            return techniqueMatch && favoriteMatch && keyMatch && meterMatch && difficultyMatch && originMatch && libraryMatch ? (song, score) : nil
        }.sorted { $0.1 == $1.1 ? $0.0.title < $1.0.title : $0.1 > $1.1 }.map(\.0)
    }
    private var selectedSong: SongDefinition? { allSongs.first(where: { $0.id == selectedID }) ?? songs.first }
    private var selectedCollection: SongLibraryCollection? { collections.first(where: { $0.profileID == profile?.id }) }
    private var recommendedSongs: [SongDefinition] {
        let selectedProfileID = profile?.id
        let matchingRecords = practiceRecords.filter { $0.profileID == selectedProfileID }
        let recordsBySong: [String: SongPracticeRecord] = Dictionary(matchingRecords.map { ($0.songID, $0) }, uniquingKeysWith: { first, _ in first })
        let candidates: [(SongDefinition, Int)] = allSongs.compactMap { song in
            guard !song.sections.isEmpty else { return nil }
            return (song, priority(song, record: recordsBySong[song.id]))
        }
        let ordered = candidates.sorted { $0.1 == $1.1 ? $0.0.title < $1.0.title : $0.1 > $1.1 }
        return ordered.prefix(8).map { $0.0 }
    }

    private func priority(_ song: SongDefinition, record: SongPracticeRecord?) -> Int {
        let mastery = (try? JSONSerialization.jsonObject(with: Data((record?.sectionMasteryJSON ?? "{}").utf8)) as? [String: Int])?.values.map { min(100, max(0, $0)) } ?? []
        let weak = 100 - (mastery.min() ?? 35)
        let fresh = record == nil || record?.practiceCount == 0 ? 100 : 0
        let now = Date().timeIntervalSince1970 * 1000
        let due = record?.lastPracticedAt.map { min(100, max(0, Int(now - $0.timeIntervalSince1970 * 1000) / 86_400_000)) } ?? 35
        switch recommendationFocus {
        case "weak-sections": Int(Double(weak) * 0.72 + Double(fresh) * 0.10 + Double(due) * 0.18)
        case "new-songs": Int(Double(weak) * 0.22 + Double(fresh) * 0.60 + Double(due) * 0.18)
        case "review-due": Int(Double(weak) * 0.25 + Double(fresh) * 0.10 + Double(due) * 0.65)
        default: Int(Double(weak) * 0.5 + Double(fresh) * 0.3 + Double(due) * 0.2)
        }
    }

    private func makeQueue(songIDs: [String], name: String) {
        guard let profile, !songIDs.isEmpty else { message = "Select at least one song first."; return }
        let collection = SongLibraryCollection(profileID: profile.id, name: name, songIDs: songIDs)
        collection.isQueue = true
        let entries = songIDs.map { id in OfflineSetlistEntry(songId: id, variationId: allSongs.first(where: { $0.id == id })?.variations.first?.id) }
        collection.setlistEntriesJSON = String(decoding: (try? JSONEncoder().encode(entries)) ?? Data("[]".utf8), as: UTF8.self)
        context.insert(collection)
        do { try context.save(); undoCollectionID = collection.id; selectedSongIDs = []; message = "Created \(name). Bundled song content is available offline; external source links require network." }
        catch { context.delete(collection); message = "Could not save the rehearsal queue." }
    }

    private func makeLibraryFromSelection() {
        guard let profile, !selectedSongIDs.isEmpty else { message = "Select at least one song first."; return }
        let library = SongLibraryCollection(profileID: profile.id, name: "Selected songs", songIDs: Array(selectedSongIDs))
        context.insert(library)
        do { try context.save(); undoCollectionID = library.id; selectedSongIDs = []; message = "Created a local library." }
        catch { context.delete(library); message = "Could not save the library." }
    }

    private func createOfflinePack(songIDs: [String], name: String) {
        createOfflinePack(songIDs: songIDs, name: name, setlist: nil)
    }

    private func createOfflinePack(songIDs: [String], name: String, setlist: OfflineSetlist?) {
        let chosen = allSongs.filter { songIDs.contains($0.id) }
        let authorized = chosen.filter(isPackableLicense)
        let sourceOnly = importedSongs.filter { songIDs.contains($0.id.uuidString) }.map { record in
            OfflineSourceLink(songId: record.id.uuidString, title: record.title, artist: record.artist, url: record.sourceURL, license: "Source link only; content not copied", rights: SongRightsMetadata(status: record.rightsStatus ?? "unknown", evidence: record.rightsEvidence, provider: nil, verifiedAt: nil))
        }
        guard !authorized.isEmpty || !sourceOnly.isEmpty else { message = "No portable song sheets or source links are selected."; return }
        let now = ISO8601DateFormatter().string(from: .now)
        let includedIDs = Set(authorized.map(\.id))
        let sourceIDs = Set(sourceOnly.map(\.songId))
        let entries = setlist?.entries ?? songIDs.filter { includedIDs.contains($0) || sourceIDs.contains($0) }.map { id in OfflineSetlistEntry(songId: id, variationId: authorized.first(where: { $0.id == id })?.variations.first?.id) }
        let setlistPayload = OfflineSetlist(id: setlist?.id ?? "setlist-\(UUID().uuidString)", name: setlist?.name ?? name, targetDurationMinutes: setlist?.targetDurationMinutes ?? 30, entries: entries, createdAt: now, updatedAt: now, transitionBreakSeconds: setlist?.transitionBreakSeconds ?? 30)
        let pack = OfflineRehearsalPack(format: "chord-hero-rehearsal-pack", version: 1, createdAt: now, setlist: setlistPayload, songs: authorized, sourceOnly: sourceOnly, includesMedia: false)
        do {
            let data = try JSONEncoder().encode(pack)
            guard data.count <= 8_000_000 else { message = "Offline rehearsal packs must be 8 MB or smaller."; return }
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("chord-hero-\(UUID().uuidString).json")
            try data.write(to: url, options: .atomic)
            packURL = url; showingPackShare = true
            message = "Offline pack prepared with \(authorized.count) licensed song sheet(s); media files are not embedded."
        } catch { message = "Could not prepare the offline rehearsal pack." }
    }

    private func isPackableLicense(_ value: String) -> Bool {
        value.range(of: #"unlicensed|not licensed|not authorized|no permission|copyright protected"#, options: .caseInsensitive) == nil && value.range(of: #"public[ -]domain|traditional|authorized|licensed|user-provided|user-created|original"#, options: .caseInsensitive) != nil
    }

    private func isPackableLicense(_ song: SongDefinition) -> Bool {
        if let status = song.rights?.status, !["public-domain", "licensed", "authorized", "user-provided"].contains(status) { return false }
        return isPackableLicense(song.license)
    }

    private func importOfflinePack(_ result: Result<[URL], Error>) {
        do {
            guard let url = try result.get().first else { return }
            let accessed = url.startAccessingSecurityScopedResource()
            defer { if accessed { url.stopAccessingSecurityScopedResource() } }
            let handle = try FileHandle(forReadingFrom: url)
            defer { try? handle.close() }
            let data = try handle.read(upToCount: 8_000_001) ?? Data()
            guard data.count <= 8_000_000 else { throw PackImportError.invalid("Offline rehearsal packs must be 8 MB or smaller.") }
            let pack = try JSONDecoder().decode(OfflineRehearsalPack.self, from: data)
            guard pack.format == "chord-hero-rehearsal-pack", pack.version == 1 else { throw PackImportError.invalid("Unsupported rehearsal-pack format or version.") }
            guard pack.songs.count <= 100, pack.sourceOnly.count <= 100, (1...100).contains(pack.setlist.entries.count), (1...1440).contains(pack.setlist.targetDurationMinutes), !pack.setlist.id.isEmpty, !pack.setlist.name.isEmpty else { throw PackImportError.invalid("The rehearsal pack exceeds supported limits or has invalid setlist details.") }
            guard !pack.includesMedia else { throw PackImportError.invalid("This pack claims to contain media, which is not supported.") }
            guard pack.songs.allSatisfy({ !$0.id.isEmpty && !$0.title.isEmpty && !$0.sections.isEmpty && !$0.variations.isEmpty && isPackableLicense($0) }) else { throw PackImportError.invalid("The pack contains an incomplete or non-shareable song sheet.") }
            guard Set(pack.songs.map(\.id)).count == pack.songs.count else { throw PackImportError.invalid("The pack contains duplicate song IDs.") }
            guard Set(pack.sourceOnly.map(\.songId)).count == pack.sourceOnly.count else { throw PackImportError.invalid("The pack contains duplicate source references.") }
            guard pack.setlist.entries.allSatisfy({ entry in
                let validReference: Bool
                if let song = pack.songs.first(where: { $0.id == entry.songId }) { validReference = entry.variationId == nil || song.variations.contains(where: { $0.id == entry.variationId }) }
                else { validReference = pack.sourceOnly.contains(where: { $0.songId == entry.songId }) }
                return validReference && (entry.capo == nil || (0...12).contains(entry.capo!)) && (entry.performance?.capo == nil || (0...12).contains(entry.performance!.capo!)) && (entry.performance?.tempo == nil || (40...240).contains(entry.performance!.tempo!)) && (entry.breakAfterSeconds == nil || (0...3600).contains(entry.breakAfterSeconds!))
            }) else { throw PackImportError.invalid("The setlist references a missing song, source link, or variation.") }
            guard pack.sourceOnly.allSatisfy({ source in
                guard !source.songId.isEmpty, !source.title.isEmpty, !source.artist.isEmpty else { return false }
                if let status = source.rights?.status, !["public-domain", "licensed", "authorized", "user-provided", "unknown"].contains(status) { return false }
                guard !source.url.isEmpty else { return true }
                return URL(string: source.url).map { ["https", "http"].contains($0.scheme?.lowercased() ?? "") && $0.host != nil } ?? false
            }) else { throw PackImportError.invalid("The pack contains an invalid source link.") }
            guard profile != nil else { throw PackImportError.invalid("Select a local profile before importing a pack.") }
            pendingOfflinePack = pack
            showingPackReview = true
            message = "Pack validated. Review its song sheets, rights notes, duplicates, and full setlist before saving."
        } catch {
            message = (error as? PackImportError)?.description ?? error.localizedDescription
        }
    }

    private func importReviewedPack() {
        guard let pack = pendingOfflinePack, let profile else { return }
        var idMap: [String: String] = [:]
        var newSongRecords: [CustomSongRecord] = []
        var newSourceRecords: [ImportedSongRecord] = []
        func arrangementMatches(_ left: SongDefinition, _ right: SongDefinition) -> Bool { left.sections == right.sections && left.variations == right.variations && left.key == right.key && left.timeSignature == right.timeSignature && left.bpm == right.bpm && left.rights == right.rights }
        for incoming in pack.songs {
            if let exact = allSongs.first(where: { $0.id == incoming.id && arrangementMatches($0, incoming) }) ?? allSongs.first(where: { $0.title.localizedCaseInsensitiveCompare(incoming.title) == .orderedSame && $0.artist.localizedCaseInsensitiveCompare(incoming.artist) == .orderedSame && arrangementMatches($0, incoming) }) {
                idMap[incoming.id] = exact.id
                continue
            }
            var copy = incoming
            if allSongs.contains(where: { $0.id == copy.id }) || newSongRecords.contains(where: { $0.id == copy.id }) { copy = SongDefinition(id: "offline-\(UUID().uuidString.lowercased())", title: incoming.title, artist: incoming.artist, source: incoming.source, license: incoming.license, rights: incoming.rights, difficulty: incoming.difficulty, bpm: incoming.bpm, key: incoming.key, timeSignature: incoming.timeSignature, tags: incoming.tags, sections: incoming.sections, variations: incoming.variations, origin: "imported", sourceUrl: incoming.sourceUrl, notes: incoming.notes, partLanes: incoming.partLanes) }
            else if copy.origin == nil { copy = SongDefinition(id: copy.id, title: copy.title, artist: copy.artist, source: copy.source, license: copy.license, rights: copy.rights, difficulty: copy.difficulty, bpm: copy.bpm, key: copy.key, timeSignature: copy.timeSignature, tags: copy.tags, sections: copy.sections, variations: copy.variations, origin: "imported", sourceUrl: copy.sourceUrl, notes: copy.notes, partLanes: copy.partLanes) }
            guard let data = try? JSONEncoder().encode(copy) else { message = "Could not decode an imported song sheet."; return }
            let record = CustomSongRecord(id: copy.id, profileID: profile.id, songJSON: String(decoding: data, as: UTF8.self))
            idMap[incoming.id] = copy.id; newSongRecords.append(record)
        }
        for source in pack.sourceOnly {
            let existing = importedSongs.first(where: { (!$0.sourceURL.isEmpty && $0.sourceURL.caseInsensitiveCompare(source.url) == .orderedSame) || ($0.title.localizedCaseInsensitiveCompare(source.title) == .orderedSame && $0.artist.localizedCaseInsensitiveCompare(source.artist) == .orderedSame) })
            if let existing { idMap[source.songId] = existing.id.uuidString; continue }
            let record = ImportedSongRecord(profileID: profile.id, title: source.title, artist: source.artist, sourceURL: source.url, notes: "Offline pack reference · \(source.license)")
            record.rightsStatus = source.rights?.status ?? "unknown"; record.rightsEvidence = source.rights?.evidence ?? ""
            idMap[source.songId] = record.id.uuidString; newSourceRecords.append(record)
        }
        let restoredEntries = pack.setlist.entries.compactMap { entry -> OfflineSetlistEntry? in
            guard let songID = idMap[entry.songId] else { return nil }
            return OfflineSetlistEntry(songId: songID, variationId: entry.variationId, capo: entry.capo, tuningId: entry.tuningId, performance: entry.performance, changeNotes: entry.changeNotes, breakAfterSeconds: entry.breakAfterSeconds)
        }
        guard !restoredEntries.isEmpty else { message = "No setlist entries can be restored on this device."; return }
        let orderedIDs = restoredEntries.map(\.songId).uniqued()
        let collection = SongLibraryCollection(profileID: profile.id, name: "\(pack.setlist.name) (offline copy)", songIDs: orderedIDs)
        collection.isQueue = true; collection.transitionBreakSeconds = pack.setlist.transitionBreakSeconds; collection.targetDurationMinutes = pack.setlist.targetDurationMinutes
        collection.setlistEntriesJSON = String(decoding: (try? JSONEncoder().encode(restoredEntries)) ?? Data("[]".utf8), as: UTF8.self)
        context.insert(collection); newSourceRecords.forEach { context.insert($0) }; newSongRecords.forEach { context.insert($0) }
        do { try context.save(); undoCollectionID = collection.id; message = "Imported \(newSongRecords.count) offline song sheet(s), \(newSourceRecords.count) source reference(s), and the complete ordered setlist."; pendingOfflinePack = nil; showingPackReview = false }
        catch { context.delete(collection); newSourceRecords.forEach { context.delete($0) }; newSongRecords.forEach { context.delete($0) }; message = "Could not save the reviewed rehearsal pack." }
    }

    private enum PackImportError: Error, CustomStringConvertible {
        case invalid(String)
        var description: String { if case .invalid(let message) = self { return message }; return "Invalid rehearsal pack." }
    }

    var body: some View {
        NavigationSplitView {
            VStack(spacing: 12) {
                StudioSectionHeader(title: "Song Library", subtitle: "Search, save, and arrange your practice catalogue", icon: "music.note.list").padding(.horizontal)
                HStack { Image(systemName: "magnifyingglass"); TextField("Search songs, chords, lyrics, or tab", text: $search) }.padding(11).background(.regularMaterial, in: RoundedRectangle(cornerRadius: 12)).padding(.horizontal)
                ScrollView(.horizontal, showsIndicators: false) { HStack { filterChip("All", "All"); filterChip("Strum", "strumming"); filterChip("Fingerpick", "fingerpicking"); filterChip("Plectrum", "plectrum"); Button(favoritesOnly ? "★ Favorites" : "☆ Favorites") { favoritesOnly.toggle() }.buttonStyle(.bordered).tint(favoritesOnly ? ChordHeroStyle.accent : .gray) }.padding(.horizontal) }
                HStack { Menu("Key · \(keyFilter)") { Button("All") { keyFilter = "All" }; ForEach(Array(Set(allSongs.flatMap { [$0.key] + $0.variations.map(\.key) })).sorted(), id: \.self) { value in Button(value) { keyFilter = value } } }; Menu("Meter · \(meterFilter)") { Button("All") { meterFilter = "All" }; ForEach(Array(Set(allSongs.flatMap { [$0.timeSignature] + $0.variations.map(\.timeSignature) })).sorted(), id: \.self) { value in Button(value) { meterFilter = value } } }; Menu("Level · \(difficultyFilter)") { Button("All") { difficultyFilter = "All" }; ForEach(Array(Set(allSongs.map(\.difficulty))).sorted(), id: \.self) { value in Button(value.capitalized) { difficultyFilter = value } } }; Menu("Origin · \(originFilter)") { ForEach(["All", "Bundled", "Custom", "Imported", "Source links"], id: \.self) { value in Button(value) { originFilter = value } } }; Menu("Library") { Button("All libraries") { libraryFilter = "All" }; ForEach(collections.filter { $0.profileID == profile?.id }) { collection in Button(collection.name) { libraryFilter = collection.id.uuidString } } } }.font(.caption).padding(.horizontal)
                HStack { Text("\(songs.count) songs · \(customSongs.count) custom sheets saved offline").font(.caption).foregroundStyle(.secondary); Spacer(); Button("New library") { createCollection() }; Button("Song Builder") { resetManualSongDraft(); showingSongEditor = true }.buttonStyle(.borderedProminent) }
                    .padding(.horizontal)
                HStack { Menu("Focus · \(recommendationFocus.replacingOccurrences(of: "-", with: " "))") { Button("Balanced") { recommendationFocus = "balanced" }; Button("Weak sections") { recommendationFocus = "weak-sections" }; Button("New songs") { recommendationFocus = "new-songs" }; Button("Reviews due") { recommendationFocus = "review-due" } }; Button("Build focused queue") { makeQueue(songIDs: recommendedSongs.map(\.id), name: "Focused practice queue") }; Button("Offline pack") { createOfflinePack(songIDs: recommendedSongs.map(\.id), name: "Focused practice queue") }.buttonStyle(.borderedProminent); Button("Import pack") { showingPackImport = true } }.font(.caption).padding(.horizontal)
                HStack { Text("\(selectedSongIDs.count) selected"); Spacer(); Button(songs.allSatisfy({ selectedSongIDs.contains($0.id) }) && !songs.isEmpty ? "Clear visible" : "Select visible") { selectedSongIDs = songs.allSatisfy({ selectedSongIDs.contains($0.id) }) ? [] : Set(songs.map(\.id)) }; if !selectedSongIDs.isEmpty { Button("Create library", action: makeLibraryFromSelection); Button("Offline queue") { makeQueue(songIDs: Array(selectedSongIDs), name: "Offline rehearsal queue") }; Button("Pack") { createOfflinePack(songIDs: Array(selectedSongIDs), name: "Selected songs") }; ForEach(collections.filter { $0.profileID == profile?.id }.prefix(3)) { collection in Button("Add → \(collection.name)") { collection.songIDs = (collection.songIDs + Array(selectedSongIDs)).uniqued(); collection.updatedAt = .now; try? context.save(); selectedSongIDs = [] } } } } .font(.caption).padding(.horizontal)
                if let undoID = undoCollectionID { HStack { Text("A recent local change can be reversed.").font(.caption); Button("Undo") { if let created = collections.first(where: { $0.id == undoID }) { context.delete(created); try? context.save() }; self.undoCollectionID = nil; message = "Undid the last created library/queue." } }.padding(.horizontal) }
                if let goal = weeklyGoals.first(where: { $0.profileID == profile?.id }) { StudioCard { Text("Weekly goal: \(goal.completedSessions)/\(goal.targetSessions) sessions"); ProgressView(value: Double(goal.completedSessions), total: Double(max(1, goal.targetSessions))) } .padding(.horizontal) }
                StudioCard { Text("Offline and activity status").font(.headline); Text("\(content.songs.count + customSongs.count) song sheets are available offline. \(importedSongs.count) saved source link(s) are link-only and require internet; their online health is not verified until checked.").font(.caption).foregroundStyle(.secondary); if let latest = practiceRecords.filter({ $0.profileID == profile?.id && $0.lastPracticedAt != nil }).sorted(by: { ($0.lastPracticedAt ?? .distantPast) > ($1.lastPracticedAt ?? .distantPast) }).first { Text("Last practice: \(allSongs.first(where: { $0.id == latest.songID })?.title ?? latest.songID) · \(latest.practiceCount) session(s)").font(.caption) }; if let latestQueue = queueHistory.first { Text("Last completed queue: \(latestQueue.completedAt.formatted(date: .abbreviated, time: .shortened))").font(.caption) } }.padding(.horizontal)
                if !importedSongs.isEmpty { Text("Saved source links").font(.caption.weight(.semibold)).foregroundStyle(.secondary).padding(.horizontal); ForEach(importedSongs) { imported in if let url = URL(string: imported.sourceURL) { Link(destination: url) { Label("\(imported.title) · \(imported.artist)", systemImage: "link") }.padding(.horizontal) } } }
                List(songs) { song in
                    HStack { Button { if selectedSongIDs.contains(song.id) { selectedSongIDs.remove(song.id) } else { selectedSongIDs.insert(song.id) } } label: { Image(systemName: selectedSongIDs.contains(song.id) ? "checkmark.square.fill" : "square").foregroundStyle(ChordHeroStyle.accent) }.buttonStyle(.plain).accessibilityLabel(selectedSongIDs.contains(song.id) ? "Remove from selection" : "Select song"); Button { selectedID = song.id; selectedVariationID = song.variations.first?.id } label: { VStack(alignment: .leading, spacing: 3) { Text(song.title).font(.headline); Text("\(song.artist) · \(song.difficulty) · \(song.timeSignature)").font(.caption).foregroundStyle(.secondary); Label(song.sections.isEmpty ? "Source link · internet required" : "Song sheet available offline", systemImage: song.sections.isEmpty ? "link" : "arrow.down.circle").font(.caption2).foregroundStyle(.secondary) } }.buttonStyle(.plain); Spacer() }.listRowBackground(Color.clear)
                }.listStyle(.plain).scrollContentBackground(.hidden)
            }.background { StudioBackground() }.navigationTitle("Song Library").navigationBarTitleDisplayMode(.inline)
        } detail: {
            if let song = selectedSong {
                ScrollView { detail(song).padding(ChordHeroStyle.pagePadding) }.studioScreenBackground().navigationTitle(song.title).navigationBarTitleDisplayMode(.inline)
            } else { ContentUnavailableView("No songs found", systemImage: "music.note.list", description: Text("Try a different search.")) }
        }
        .sheet(isPresented: $showingSourceForm) { sourceForm }
        .sheet(isPresented: $showingSongEditor) { manualSongForm }
        .sheet(isPresented: $showingPackShare) { if let packURL { ShareLink(item: packURL) { Label("Share or save offline rehearsal pack", systemImage: "square.and.arrow.up") }.padding(24) } }
        .sheet(isPresented: $showingPackReview) { packReviewSheet }
        .fileImporter(isPresented: $showingPackImport, allowedContentTypes: [.json], allowsMultipleSelection: false, onCompletion: importOfflinePack)
        .toolbar { ToolbarItemGroup(placement: .topBarTrailing) { Button("Song Builder") { resetManualSongDraft(); showingSongEditor = true }; Button("Save source link") { showingSourceForm = true } } }
        .onAppear { searchIndex = SongLibrarySearchIndex(songs: allSongs) }
        .onChange(of: allSongs.map(\.id)) { _, _ in searchIndex = SongLibrarySearchIndex(songs: allSongs) }
        .alert("Song Library", isPresented: Binding(get: { !message.isEmpty }, set: { if !$0 { message = "" } })) { Button("OK", role: .cancel) { message = "" } } message: { Text(message) }
    }

    private func filterChip(_ title: String, _ value: String) -> some View { Button(title) { technique = value }.buttonStyle(.borderedProminent).tint(technique == value ? ChordHeroStyle.accent : .gray) }

    @ViewBuilder private func detail(_ song: SongDefinition) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            StudioSectionHeader(title: song.title, subtitle: "\(song.artist) · \(song.source)", icon: "music.note")
            StudioCard { Text("Guided song health").font(.headline); if song.sections.isEmpty { Text("No sections: add a named section before rehearsal.").font(.caption) }; if song.variations.isEmpty { Text("No practice variation: add a tempo and technique setup.").font(.caption) }; if song.sections.allSatisfy({ $0.blocks.allSatisfy({ $0.type != .lyrics || ($0.text?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ?? true) }) }) { Text("No lyric text found. This may be intentional for instrumental songs; add text only when you have rights.").font(.caption) }; if !song.sections.isEmpty && !song.variations.isEmpty { Text("Review section and variation metadata before sharing an offline set.").font(.caption).foregroundStyle(.secondary) } }
            HStack { Label(song.key, systemImage: "music.quarternote.3"); Label(song.timeSignature, systemImage: "metronome"); Label(song.difficulty.capitalized, systemImage: "chart.bar") }.font(.caption).foregroundStyle(.secondary)
            StudioCard { Text("Practice variations").font(.headline); ForEach(song.variations) { variation in Button { selectedVariationID = variation.id } label: { HStack { VStack(alignment: .leading) { Text(variation.name).bold(); Text("\(variation.technique.capitalized) · \(variation.instrument ?? "guitar") · \(variation.tuningLabel ?? variation.tuningId) · capo \(variation.capo) · \(variation.key) · \(variation.timeSignature) · \(variation.bpm) BPM").font(.caption).foregroundStyle(.secondary); Text(variation.pattern).font(.caption.monospaced()) }; Spacer(); if selectedVariationID == variation.id { Image(systemName: "checkmark.circle.fill").foregroundStyle(ChordHeroStyle.accent) } } }.buttonStyle(.plain); Divider() } }
            if let lanes = song.partLanes, !lanes.isEmpty { StudioCard { Text("Arrangement parts").font(.headline); ForEach(lanes, id: \.id) { lane in VStack(alignment: .leading, spacing: 5) { Text("\(lane.name) · \(lane.instrument)").font(.subheadline.bold()); if let performer = lane.performer, !performer.isEmpty { Text(performer).font(.caption).foregroundStyle(.secondary) }; ForEach(lane.sections, id: \.sectionId) { part in let title = song.sections.first(where: { $0.id == part.sectionId })?.title ?? part.sectionId; Text("\(title): \(part.content)").font(.caption).textSelection(.enabled) }; if let notes = lane.notes, !notes.isEmpty { Text(notes).font(.caption).foregroundStyle(.secondary) } }; Divider() } } }
            HStack { if !song.chords.isEmpty { NavigationLink { SongCoachView(content: contentWithCustomSongs, initialSongID: song.id, initialVariationID: selectedVariationID) } label: { Label("Open Song Coach", systemImage: "play.fill") }.buttonStyle(.borderedProminent) } else if !song.sections.isEmpty { Text("Add chord symbols to use Song Coach.").font(.caption).foregroundStyle(.secondary) } else if let url = song.sourceUrl.flatMap(URL.init(string:)) { Link(destination: url) { Label("Open original source", systemImage: "link") }.buttonStyle(.borderedProminent) }; Button("Add to library") { addToCollection(song.id) }.buttonStyle(.bordered); Button(isFavorite(song.id) ? "★ Favorite" : "☆ Favorite") { toggleFavorite(song.id) }.buttonStyle(.bordered) }
            if song.origin == "manual" { Button("Edit Song Builder sheet") { editManualSong(song) }.buttonStyle(.bordered) }
            if let record = practiceRecords.first(where: { $0.profileID == profile?.id && $0.songID == song.id }), record.practiceCount > 0 { Text("Practiced \(record.practiceCount) time(s)").font(.caption).foregroundStyle(.secondary) }
            StudioCard { Text("Collections").font(.headline); if let profile { let own = collections.filter { $0.profileID == profile.id }; if own.isEmpty { Text("Create a collection to save this song.").foregroundStyle(.secondary) } else { ForEach(own) { collection in Toggle(collection.name, isOn: Binding(get: { collection.songIDs.contains(song.id) }, set: { enabled in if enabled { addToCollection(song.id, collection: collection) } else { collection.songIDs.removeAll { $0 == song.id }; collection.updatedAt = .now; try? context.save() } })) } } } }
            StudioCard { Text("Manage collections").font(.headline); if let profile { ForEach(collections.filter { $0.profileID == profile.id }) { collection in HStack { TextField("Collection name", text: Binding(get: { collection.name }, set: { collection.name = $0; collection.updatedAt = .now })); if collection.isQueue { Button("Export setlist") { let entries = (collection.setlistEntriesJSON ?? "[]").data(using: .utf8).flatMap { try? JSONDecoder().decode([OfflineSetlistEntry].self, from: $0) } ?? collection.songIDs.map { OfflineSetlistEntry(songId: $0) }; let payload = OfflineSetlist(id: collection.id.uuidString, name: collection.name, targetDurationMinutes: collection.targetDurationMinutes ?? 30, entries: entries, createdAt: ISO8601DateFormatter().string(from: collection.createdAt), updatedAt: ISO8601DateFormatter().string(from: collection.updatedAt), transitionBreakSeconds: collection.transitionBreakSeconds ?? 30); createOfflinePack(songIDs: collection.songIDs, name: collection.name, setlist: payload) } }; Button(role: .destructive) { context.delete(collection); try? context.save() } label: { Image(systemName: "trash") } } } } }
            ForEach(song.sections) { section in StudioCard { let value = mastery(song.id, section.id); Text("\(section.title) · \(value)% mastered").font(.headline); Slider(value: Binding(get: { Double(value) }, set: { setMastery(song.id, sectionID: section.id, value: Int($0)) }), in: 0...100, step: 10); ForEach(Array(section.blocks.enumerated()), id: \.offset) { _, block in if block.type == .lyrics { Text(block.text ?? "") } else if block.type == .tab { Text((block.lines ?? []).joined(separator: "\n")).font(.caption.monospaced()) } } } }
            if !queueHistory.isEmpty { Text("Last queue completed \(queueHistory[0].completedAt.formatted(date: .abbreviated, time: .omitted))").font(.caption).foregroundStyle(.secondary) }
        }
    }

    private func createCollection() { guard let profile else { return }; context.insert(SongLibraryCollection(profileID: profile.id, name: "My Songs \(collections.count + 1)")); try? context.save() }
    private func mastery(_ songID: String, _ sectionID: String) -> Int { guard let record = practiceRecords.first(where: { $0.profileID == profile?.id && $0.songID == songID }), let data = record.sectionMasteryJSON.data(using: .utf8), let values = try? JSONSerialization.jsonObject(with: data) as? [String: Int] else { return 0 }; return values[sectionID] ?? 0 }
    private func setMastery(_ songID: String, sectionID: String, value: Int) { guard let profile else { return }; let record = practiceRecords.first(where: { $0.profileID == profile.id && $0.songID == songID }) ?? { let created = SongPracticeRecord(profileID: profile.id, songID: songID); context.insert(created); return created }(); var values = (try? JSONSerialization.jsonObject(with: Data(record.sectionMasteryJSON.utf8)) as? [String: Int]) ?? [:]; values[sectionID] = value; if let data = try? JSONSerialization.data(withJSONObject: values), let json = String(data: data, encoding: .utf8) { record.sectionMasteryJSON = json; try? context.save() } }
    private func isFavorite(_ songID: String) -> Bool { practiceRecords.first(where: { $0.profileID == profile?.id && $0.songID == songID })?.isFavorite ?? false }
    private func toggleFavorite(_ songID: String) {
        guard let profile else { return }
        let record = practiceRecords.first(where: { $0.profileID == profile.id && $0.songID == songID }) ?? { let created = SongPracticeRecord(profileID: profile.id, songID: songID); context.insert(created); return created }()
        record.isFavorite.toggle(); try? context.save()
    }
    private func addToCollection(_ songID: String, collection: SongLibraryCollection? = nil) {
        guard let profile else { return }
        let target = collection ?? collections.first(where: { $0.profileID == profile.id }) ?? { let created = SongLibraryCollection(profileID: profile.id, name: "My Songs"); context.insert(created); return created }()
        if !target.songIDs.contains(songID) { target.songIDs.append(songID); target.updatedAt = .now; try? context.save(); message = "Saved to \(target.name)." }
    }

    private var manualSongForm: some View {
        NavigationStack {
            Form {
                Section("Song Builder · offline song sheet") {
                    TextField("Title", text: $manualTitle)
                    TextField("Artist / tradition", text: $manualArtist)
                    Text("Arrangement part lanes · JSON").font(.caption).foregroundStyle(.secondary)
                    TextEditor(text: $manualPartLanesJSON).frame(minHeight: 90).accessibilityLabel("Arrangement part lanes JSON")
                    Text("Optional, maximum 4 parts and 64 section cues. Keep section IDs aligned with the section list.").font(.caption).foregroundStyle(.secondary)
                    Picker("Key", selection: $manualKey) { ForEach(["C", "G", "D", "A", "E", "F", "Bb", "Eb", "Am", "Em", "Dm", "Bm"], id: \.self) { Text($0).tag($0) } }
                    Stepper("Tempo · \(manualBPM) BPM", value: $manualBPM, in: 40...240)
                    Picker("Meter", selection: $manualMeter) { ForEach(["2/4", "3/4", "4/4", "6/8", "12/8"], id: \.self) { Text($0).tag($0) } }
                    Picker("Instrument", selection: Binding(get: { manualInstrument }, set: { value in manualInstrument = value; manualTuningID = value == "bass" ? "bass-standard" : "standard" })) { Text("Guitar").tag("guitar"); Text("Ukulele").tag("ukulele"); Text("Bass").tag("bass") }
                    Picker("Tuning", selection: $manualTuningID) {
                        if manualInstrument == "guitar" {
                            Text("Standard guitar").tag("standard"); Text("Drop D").tag("drop-d"); Text("DADGAD").tag("dadgad"); Text("Half-step down").tag("half-step-down")
                        } else if manualInstrument == "ukulele" {
                            Text("G–C–E–A · high G").tag("standard"); Text("G–C–E–A · low G").tag("ukulele-low-g")
                        } else {
                            Text("E–A–D–G · standard bass").tag("bass-standard"); Text("D–A–D–G · drop D bass").tag("bass-drop-d")
                        }
                    }
                    Stepper("Capo · fret \(manualCapo)", value: $manualCapo, in: 0...12)
                    TextField("Sections · one per line", text: $manualSections, axis: .vertical).lineLimit(3...8).font(.system(.body, design: .monospaced))
                    Text("Use: Section | chords | optional original lyrics. Example: Verse | G C D G | write lyrics you own here").font(.caption).foregroundStyle(.secondary)
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 5), spacing: 8) {
                        ForEach(["C", "G", "D", "A", "E", "F", "Am", "Em", "Dm", "Bm"], id: \.self) { chord in
                            Button(chord) { appendManualChord(chord) }.buttonStyle(.bordered).accessibilityLabel("Add \(chord) chord to the last section")
                        }
                    }
                    TextField("Tab lines (optional)", text: $manualTab, axis: .vertical).lineLimit(2...8).font(.system(.body, design: .monospaced))
                }
                Section("Rights and offline use") {
                    TextField("Rights note", text: $manualLicense)
                    Text("This sheet is stored on this device. The rights declaration is retained in portable packs; only share content you own or are authorized to share.").font(.caption).foregroundStyle(.secondary)
                }
            }
            .navigationTitle(editingCustomSongID == nil ? "Song Builder" : "Edit Song Builder")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { resetManualSongDraft(); showingSongEditor = false } }
                ToolbarItem(placement: .confirmationAction) { Button("Save") { saveManualSong() }.disabled(manualTitle.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty) }
            }
        }
    }

    private var packReviewSheet: some View {
        NavigationStack {
            Form {
                if let pack = pendingOfflinePack {
                    Section("Setlist preview") { Text(pack.setlist.name).font(.headline); Text("\(pack.setlist.entries.count) ordered entries · target \(pack.setlist.targetDurationMinutes) min · \(pack.setlist.transitionBreakSeconds ?? 30) sec default changeover"); Text("Repeated songs and per-song capo/tuning/performance notes are preserved.").font(.caption) }
                    Section("Content and rights") { Text("\(pack.songs.count) song sheets · \(pack.sourceOnly.count) source-only links"); Text("Rights: \(pack.songs.filter { $0.rights?.status == "public-domain" || $0.license.localizedCaseInsensitiveContains("public domain") }.count) public-domain-marked · \(pack.songs.filter { $0.rights?.status == "user-provided" }.count) user-provided · \(pack.sourceOnly.filter { $0.rights?.status == "unknown" }.count) unknown source rights"); Text("\(pack.songs.reduce(0) { $0 + $1.sections.count }) sections · \(pack.songs.reduce(0) { $0 + $1.chords.count }) chord references. No audio or video is embedded.").font(.caption) }
                    if let profile { Section("Possible duplicates") { let duplicateCount = pack.songs.filter { incoming in allSongs.contains { $0.id == incoming.id || ($0.title.localizedCaseInsensitiveCompare(incoming.title) == .orderedSame && $0.artist.localizedCaseInsensitiveCompare(incoming.artist) == .orderedSame) } }.count; Text("\(duplicateCount) song sheet(s) match existing IDs or title/artist. Exact matches will be reused; conflicting arrangements will remain separate."); Text("Saved source links are also checked by URL and title/artist.").font(.caption) } }
                }
            }
            .navigationTitle("Review offline pack")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { pendingOfflinePack = nil; showingPackReview = false } }
                ToolbarItem(placement: .confirmationAction) { Button("Import") { importReviewedPack() }.disabled(pendingOfflinePack == nil) }
            }
        }
    }

    private func saveManualSong() {
        guard let profile else { message = "Select a profile before saving a custom song."; return }
        let title = manualTitle.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !title.isEmpty else { return }
        let id = editingCustomSongID ?? "manual-\(UUID().uuidString.lowercased())"
        let tabLines = Array(manualTab.components(separatedBy: .newlines).prefix(32))
        let sections = manualSections.components(separatedBy: .newlines).prefix(64).enumerated().compactMap { index, rawLine -> SongSection? in
            let columns = rawLine.split(separator: "|", maxSplits: 2, omittingEmptySubsequences: false).map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            let name = columns.first ?? ""
            let chords = Array((columns.count > 1 ? columns[1] : "").split(whereSeparator: { $0.isWhitespace || $0 == "," }).map(String.init).filter { !$0.isEmpty }.prefix(64))
            let lyrics = columns.count > 2 ? columns[2] : ""
            var blocks: [SongBlock] = []
            if !chords.isEmpty { blocks.append(SongBlock(type: .chords, text: nil, chords: chords, lines: nil)) }
            if !lyrics.isEmpty { blocks.append(SongBlock(type: .lyrics, text: String(lyrics.prefix(4000)), chords: nil, lines: nil)) }
            if index == 0 && !manualTab.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { blocks.append(SongBlock(type: .tab, text: nil, chords: nil, lines: tabLines)) }
            guard !name.isEmpty || !blocks.isEmpty else { return nil }
            if blocks.isEmpty { blocks.append(SongBlock(type: .annotation, text: "Add chords, lyrics you are authorized to use, or tab.", chords: nil, lines: nil)) }
            return SongSection(id: "\(id)-section-\(index + 1)", title: String((name.isEmpty ? "Section \(index + 1)" : name).prefix(120)), blocks: blocks)
        }
        guard !sections.isEmpty else { message = "Add at least one named section or chord progression."; return }
        let allowedPartKinds = ["lead-vocal", "harmony-vocal", "rhythm", "lead", "bass", "other"]
        let allowedPartInstruments = ["guitar", "ukulele", "bass", "piano", "vocals", "percussion"]
        let sectionIDs: Set<String> = Set(sections.map { $0.id })
        guard manualPartLanesJSON.utf8.count <= 12_000, let partLanes = try? JSONDecoder().decode([SongArrangementPart].self, from: Data(manualPartLanesJSON.utf8)), partLanes.count <= 4, Set(partLanes.map(\.id)).count == partLanes.count, partLanes.allSatisfy({ !$0.id.isEmpty && $0.id.count <= 80 && !$0.name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && $0.name.count <= 80 && allowedPartKinds.contains($0.kind) && allowedPartInstruments.contains($0.instrument) && ($0.performer?.count ?? 0) <= 80 && ($0.notes?.count ?? 0) <= 2_000 && $0.sections.count <= 64 && $0.sections.allSatisfy({ sectionIDs.contains($0.sectionId) && $0.content.count <= 2_000 && $0.sectionId.count <= 100 }) }) else { message = "Part lanes must be valid JSON with up to 4 unique lanes, supported kinds/instruments, and section cues linked to this song."; return }
        let tuning = manualTuningID
        let tuningLabel = manualInstrument == "guitar" ? (["standard": "Standard guitar", "drop-d": "Drop D", "dadgad": "DADGAD", "half-step-down": "Half-step down"][tuning] ?? "Custom guitar") : manualInstrument == "ukulele" ? (tuning == "ukulele-low-g" ? "G–C–E–A · low G" : "G–C–E–A · high G") : (tuning == "bass-drop-d" ? "D–A–D–G" : "E–A–D–G")
        let variation = SongVariation(id: "\(id)-beginner", name: "Song Builder arrangement", technique: "strumming", key: manualKey, timeSignature: manualMeter, bpm: manualBPM, tuningId: tuning, capo: manualCapo, pattern: "D - D -", feel: "Start slowly and keep an even pulse.", instrument: manualInstrument, tuningLabel: tuningLabel)
        let song = SongDefinition(id: id, title: title, artist: manualArtist.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "User arrangement" : manualArtist.trimmingCharacters(in: .whitespacesAndNewlines), source: "Created on this device", license: manualLicense.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "User-created arrangement" : manualLicense.trimmingCharacters(in: .whitespacesAndNewlines), rights: SongRightsMetadata(status: "user-provided", evidence: "Declared by the local creator", provider: nil, verifiedAt: nil), difficulty: "beginner", bpm: manualBPM, key: manualKey, timeSignature: manualMeter, tags: ["custom", "manual"], sections: sections, variations: [variation], origin: "manual", partLanes: partLanes)
        do {
            let data = try JSONEncoder().encode(song)
            guard data.count <= 250_000 else { message = "A custom song sheet must be 250 KB or smaller."; return }
            if let record = customSongRecords.first(where: { $0.id == id && $0.profileID == profile.id }) {
                record.songJSON = String(decoding: data, as: UTF8.self); record.updatedAt = .now
            } else {
                context.insert(CustomSongRecord(id: id, profileID: profile.id, songJSON: String(decoding: data, as: UTF8.self)))
            }
            try context.save()
            selectedID = id; selectedVariationID = variation.id
            resetManualSongDraft()
            showingSongEditor = false; message = "Custom song saved locally and available offline."
        } catch { message = "Could not save the custom song sheet." }
    }

    private func editManualSong(_ song: SongDefinition) {
        manualTitle = song.title; manualArtist = song.artist; manualKey = song.key; manualBPM = song.bpm; manualMeter = song.timeSignature
        let variation = song.variations.first
        manualInstrument = variation?.instrument ?? "guitar"; manualTuningID = variation?.tuningId ?? "standard"; manualCapo = variation?.capo ?? 0
        manualSections = song.sections.map { section in
            let chords = section.blocks.first(where: { $0.type == .chords })?.chords?.joined(separator: " ") ?? ""
            let lyrics = section.blocks.first(where: { $0.type == .lyrics })?.text ?? ""
            return "\(section.title) | \(chords) | \(lyrics)"
        }.joined(separator: "\n")
        manualTab = song.sections.first?.blocks.first(where: { $0.type == .tab })?.lines?.joined(separator: "\n") ?? ""
        if let data = try? JSONEncoder().encode(song.partLanes ?? []) { manualPartLanesJSON = String(decoding: data, as: UTF8.self) }
        manualLicense = song.license; editingCustomSongID = song.id; showingSongEditor = true
    }

    private func appendManualChord(_ chord: String) {
        var lines = manualSections.components(separatedBy: .newlines)
        let index = lines.lastIndex(where: { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }) ?? 0
        let columns = (lines.indices.contains(index) ? lines[index] : "Verse |  |")
            .split(separator: "|", maxSplits: 2, omittingEmptySubsequences: false)
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
        var fields = columns
        while fields.count < 3 { fields.append("") }
        fields[1] = ([fields[1], chord].filter { !$0.isEmpty }).joined(separator: " ")
        if lines.indices.contains(index) { lines[index] = fields.joined(separator: " | ") } else { lines = [fields.joined(separator: " | ")] }
        manualSections = lines.joined(separator: "\n")
    }

    private func resetManualSongDraft() {
        manualTitle = ""; manualArtist = ""; manualSections = "Verse |  |\nChorus |  |"; manualTab = ""; manualPartLanesJSON = "[]"; manualLicense = "User-created arrangement"
        manualKey = "C"; manualBPM = 72; manualMeter = "4/4"; manualInstrument = "guitar"; manualTuningID = "standard"; manualCapo = 0; editingCustomSongID = nil
    }

    private var sourceForm: some View { NavigationStack { Form { TextField("Song title", text: $sourceTitle); TextField("Artist", text: $sourceArtist); TextField("Ultimate Guitar URL", text: $sourceURL); TextField("Practice notes", text: $sourceNotes, axis: .vertical); Section { Text("This saves metadata and a source link only. Full tab and lyric import requires an authorized provider.").font(.caption).foregroundStyle(.secondary) } }.navigationTitle("Save source link").toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { showingSourceForm = false } }; ToolbarItem(placement: .confirmationAction) { Button("Save") { saveSource() }.disabled(sourceURL.isEmpty) } } } }
    private func saveSource() {
        guard let profile, !sourceURL.isEmpty else { return }
        let title = sourceTitle.isEmpty ? "Imported song" : sourceTitle
        let artist = sourceArtist.isEmpty ? "Unknown artist" : sourceArtist
        let normalize: (String) -> String = { value in value.lowercased().trimmingCharacters(in: .whitespacesAndNewlines) }
        let duplicate = importedSongs.contains { imported in
            normalize(imported.sourceURL) == normalize(sourceURL) || (normalize(imported.title) == normalize(title) && normalize(imported.artist) == normalize(artist))
        }
        if duplicate { message = "That source or song is already saved."; return }
        context.insert(ImportedSongRecord(profileID: profile.id, title: title, artist: artist, sourceURL: sourceURL, notes: sourceNotes))
        try? context.save(); sourceTitle = ""; sourceArtist = ""; sourceURL = ""; sourceNotes = ""; showingSourceForm = false; message = "Source link saved locally."
    }
}
