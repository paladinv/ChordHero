import Foundation

struct ChordDocument: Codable, Sendable {
    let schemaVersion: Int
    let qualityDefinitions: [ChordQualityDefinition]?
    let chordLibrary: [ChordLibraryItem]
    let levels: [LevelDefinition]
    let progressionPacks: [ProgressionPack]
}

struct ChordQualityDefinition: Codable, Hashable, Sendable {
    let id: String
    let label: String
    let suffix: String
    let aliases: [String]
    let intervals: [Int]
    let essential: [Int]
    let optional: [Int]
}

struct ChordDefinition: Codable, Hashable, Sendable {
    let name: String
    let frets: [Int]
    let barre: BarreDefinition?
    let fingers: [Int?]
}

struct BarreDefinition: Codable, Hashable, Sendable {
    let fret: Int
    let from: Int
    let to: Int
}

struct ChordLibraryItem: Codable, Identifiable, Hashable, Sendable {
    let id: String
    let root: String
    let quality: String
    let qualityLabel: String
    let inversion: String
    let position: String
    let chord: ChordDefinition
    let difficultyTags: [String]
    let summary: String
    let recommendedVariant: String
    let alternateFingerings: [String]
    let functionContexts: [FunctionContext]
    let mutingNotes: [String]
    let avoidStrings: [String]
    let nearbyAlternatives: [NearbyAlternative]
    let practiceFocus: String
}

struct FunctionContext: Codable, Hashable, Sendable {
    let key: String
    let roles: [String]
    let label: String
}

struct NearbyAlternative: Codable, Hashable, Sendable {
    let label: String
    let type: String
    let description: String
    let targetId: String?
}

struct LevelDefinition: Codable, Identifiable, Hashable, Sendable {
    var id: String { name }
    let name: String
    let description: String
    let chordIds: [String]
}

struct ProgressionPack: Codable, Identifiable, Hashable, Sendable {
    let id: String
    let title: String
    let description: String
    let keyCenter: String
    let focus: String
    let chordIds: [String]
    let progression: [String]
    let rightHandPattern: String
}

struct RightHandDocument: Codable, Sendable {
    let schemaVersion: Int
    let techniques: [String: TechniqueDetail]
    let difficulties: [String: DifficultyDetail]
    let exercises: [RightHandExercise]
}

struct TechniqueDetail: Codable, Hashable, Sendable {
    let label: String
    let shortLabel: String
    let description: String
    let symbol: String
}

struct DifficultyDetail: Codable, Hashable, Sendable {
    let label: String
    let description: String
}

struct RightHandExercise: Codable, Identifiable, Hashable, Sendable {
    let id: String
    let technique: String
    let difficulty: String
    let title: String
    let focus: String
    let coaching: String
    let bpm: Int
    let subdivision: String
    let pattern: [String]

    var subdivisionsPerBeat: Int {
        switch subdivision {
        case "Eighth notes": 2
        case "Triplets": 3
        case "Sixteenth notes": 4
        default: 1
        }
    }
}

struct SongDocument: Codable, Sendable {
    let schemaVersion: Int
    let songs: [SongDefinition]
    let chordTips: [String: ChordTip]
}

struct SongDefinition: Codable, Identifiable, Hashable, Sendable {
    let id: String
    let title: String
    let artist: String
    let source: String
    let license: String
    let rights: SongRightsMetadata?
    let difficulty: String
    let bpm: Int
    let key: String
    let timeSignature: String
    let tags: [String]
    let sections: [SongSection]
    let variations: [SongVariation]
    let origin: String?
    let sourceUrl: String?
    let notes: String?
    let partLanes: [SongArrangementPart]?

    private enum CodingKeys: String, CodingKey {
        case id, title, artist, source, license, rights, difficulty, bpm, key, timeSignature, tags, sections, variations, origin, sourceUrl, notes, partLanes
    }

    init(id: String, title: String, artist: String, source: String, license: String, rights: SongRightsMetadata? = nil, difficulty: String, bpm: Int, key: String, timeSignature: String, tags: [String], sections: [SongSection], variations: [SongVariation], origin: String? = nil, sourceUrl: String? = nil, notes: String? = nil, partLanes: [SongArrangementPart]? = nil) {
        self.id = id; self.title = title; self.artist = artist; self.source = source; self.license = license; self.rights = rights
        self.difficulty = difficulty; self.bpm = bpm; self.key = key; self.timeSignature = timeSignature; self.tags = tags
        self.sections = sections; self.variations = variations; self.origin = origin; self.sourceUrl = sourceUrl; self.notes = notes; self.partLanes = partLanes
    }

    init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        id = try values.decode(String.self, forKey: .id); title = try values.decode(String.self, forKey: .title); artist = try values.decode(String.self, forKey: .artist)
        source = try values.decode(String.self, forKey: .source); license = try values.decode(String.self, forKey: .license); rights = try values.decodeIfPresent(SongRightsMetadata.self, forKey: .rights)
        difficulty = try values.decode(String.self, forKey: .difficulty); bpm = try values.decode(Int.self, forKey: .bpm); key = try values.decode(String.self, forKey: .key)
        timeSignature = try values.decode(String.self, forKey: .timeSignature); tags = try values.decode([String].self, forKey: .tags)
        sections = try values.decode([SongSection].self, forKey: .sections); variations = try values.decode([SongVariation].self, forKey: .variations)
        origin = try values.decodeIfPresent(String.self, forKey: .origin); sourceUrl = try values.decodeIfPresent(String.self, forKey: .sourceUrl)
        notes = try values.decodeIfPresent(String.self, forKey: .notes); partLanes = try values.decodeIfPresent([SongArrangementPart].self, forKey: .partLanes)
    }

    var chords: [String] {
        sections.flatMap { section in section.blocks.compactMap { block in block.type == .chords ? block.chords : nil }.flatMap { $0 } }
    }

    var strumPattern: String { variations.first?.pattern ?? "D - D -" }
    var strumFeel: String { variations.first?.feel ?? "Practice the changes slowly." }
}

struct SongArrangementPart: Codable, Hashable, Sendable {
    let id: String
    let name: String
    let kind: String
    let instrument: String
    let performer: String?
    let notes: String?
    let sections: [SongArrangementPartSection]
}

struct SongArrangementPartSection: Codable, Hashable, Sendable {
    let sectionId: String
    let content: String
}

struct SongRightsMetadata: Codable, Hashable, Sendable {
    let status: String
    let evidence: String?
    let provider: String?
    let verifiedAt: String?
}

struct SongSection: Codable, Identifiable, Hashable, Sendable {
    let id: String
    let title: String
    let blocks: [SongBlock]
}

struct SongBlock: Codable, Hashable, Sendable {
    enum BlockType: String, Codable, Hashable, Sendable { case lyrics, chords, tab, annotation }
    let type: BlockType
    let text: String?
    let chords: [String]?
    let lines: [String]?
}

struct SongVariation: Codable, Identifiable, Hashable, Sendable {
    let id: String
    let name: String
    let technique: String
    let key: String
    let timeSignature: String
    let bpm: Int
    let tuningId: String
    let capo: Int
    let pattern: String
    let feel: String
    let instrument: String?
    let tuningLabel: String?
}

struct ChordTip: Codable, Hashable, Sendable {
    let fingering: String
    let transition: String
    let commonMistake: String
}

struct SettingsDocument: Codable, Sendable {
    let schemaVersion: Int
    let tunings: [TuningDefinition]
    let sampleVoices: [String]
    let rightHandPatterns: [String]
}

struct TuningDefinition: Codable, Identifiable, Hashable, Sendable {
    let id: String
    let label: String
    let strings: [String]
    let semitoneOffsets: [Int]
}

enum SharedContentError: LocalizedError {
    case missingResource(String)
    case unsupportedSchema(String, Int)
    case invalidContent(String)

    var errorDescription: String? {
        switch self {
        case .missingResource(let name): "Missing bundled content: \(name).json"
        case .unsupportedSchema(let name, let version): "Unsupported \(name) schema version \(version)."
        case .invalidContent(let message): message
        }
    }
}
