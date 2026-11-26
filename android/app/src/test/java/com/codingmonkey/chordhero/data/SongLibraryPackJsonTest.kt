package com.codingmonkey.chordhero.data

import com.codingmonkey.chordhero.domain.SongBlock
import com.codingmonkey.chordhero.domain.SongBlockType
import com.codingmonkey.chordhero.domain.SongDefinition
import com.codingmonkey.chordhero.domain.SongSection
import com.codingmonkey.chordhero.domain.SongRightsMetadata
import com.codingmonkey.chordhero.domain.SongVariation
import com.codingmonkey.chordhero.domain.SongArrangementPart
import com.codingmonkey.chordhero.domain.SongArrangementPartSection
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Test

class SongLibraryPackJsonTest {
    private val song = SongDefinition(
        id = "song:traditional:example", title = "Example", artist = "Traditional", source = "Folk tradition",
        license = "Public domain", difficulty = "beginner", bpm = 80, key = "C", timeSignature = "4/4", tags = listOf("folk"),
        sections = listOf(SongSection("verse", "Verse", listOf(SongBlock(SongBlockType.CHORDS, chords = listOf("C", "G"))))),
        variations = listOf(SongVariation("example:easy", "Easy strum", "strumming", "C", "4/4", 80, "standard", 0, "D D U U D U", "Steady")),
    )

    @Test fun webCompatiblePackRoundTripsSetlistAndNeverEmbedsMedia() {
        val pack = SongLibraryPackJson.create("Rehearsal", listOf(song.id), listOf(song), emptyList(), "2026-10-22T00:00:00.000Z")
        val restored = SongLibraryPackJson.decode(SongLibraryPackJson.encode(pack))
        assertEquals("chord-hero-rehearsal-pack", restored.format)
        assertEquals(listOf(OfflineSetlistEntry(song.id, "example:easy")), restored.setlist.entries)
        assertEquals(listOf(song), restored.songs)
        assertFalse(restored.includesMedia)
    }

    @Test fun arrangementPartLanesRoundTripAndKeepSectionAnchors() {
        val withParts = song.copy(partLanes = listOf(SongArrangementPart("lead", "Lead vocal", "lead-vocal", "vocals", "Alex", "Hold the final note", listOf(SongArrangementPartSection("verse", "Enter after the pickup")))))
        val pack = SongLibraryPackJson.create("Rehearsal", listOf(withParts.id), listOf(withParts), emptyList(), "2026-10-22T00:00:00.000Z")
        val restored = SongLibraryPackJson.decode(SongLibraryPackJson.encode(pack)).songs.single()
        assertEquals(withParts.partLanes, restored.partLanes)
    }

    @Test fun malformedReferencesAndUnlicensedSheetsAreRejected() {
        val encoded = SongLibraryPackJson.encode(SongLibraryPackJson.create("Rehearsal", listOf(song.id), listOf(song), emptyList(), "2026-10-22T00:00:00.000Z"))
        assertThrows(IllegalArgumentException::class.java) { SongLibraryPackJson.decode(encoded.replaceFirst("song:traditional:example", "missing-song")) }
        assertThrows(IllegalArgumentException::class.java) {
            SongLibraryPackJson.encode(SongLibraryPackJson.create("Commercial", listOf(song.id), listOf(song.copy(license = "Commercial source")), emptyList(), "2026-10-22T00:00:00.000Z"))
        }
    }

    @Test fun sharedGoldenFixturePreservesRepeatedEntriesPerformanceAndRightsMetadata() {
        val fixture = File("../../shared/content/v1/song-library-pack-golden.json").readText()
        val pack = SongLibraryPackJson.decode(fixture)
        assertEquals(35, pack.setlist.targetDurationMinutes)
        assertEquals(3, pack.setlist.entries.size)
        assertEquals("amazing-grace", pack.setlist.entries[0].songId)
        assertEquals("amazing-grace", pack.setlist.entries[1].songId)
        assertEquals(72, pack.setlist.entries[0].performance?.tempo)
        assertEquals(5, pack.setlist.entries[1].capo)
        assertEquals("unknown", pack.sourceOnly.single().rights?.status)
        assertEquals("link-only-song", pack.setlist.entries[2].songId)
    }

    @Test fun advancedSharedFixtureKeepsNativeCoreAndReportsExtensionsAsOptional() {
        val fixture = File("../../shared/content/v1/song-library-advanced-portability.json").readText()
        val pack = SongLibraryPackJson.decode(fixture)
        assertEquals("Portability Song", pack.songs.single().title)
        assertEquals("G", pack.songs.single().key)
        assertEquals(listOf("G", "C"), pack.songs.single().chords)
        assertEquals("portability-easy", pack.setlist.entries.single().variationId)
        val reencoded = SongLibraryPackJson.encode(pack)
        assertFalse(reencoded.contains("lyricSheets"))
        assertFalse(reencoded.contains("composition"))
    }

    @Test fun explicitUnknownRightsCannotBePromotedByLegacyLicenseText() {
        val unknown = song.copy(id = "unknown-rights", rights = com.codingmonkey.chordhero.domain.SongRightsMetadata("unknown"))
        assertThrows(IllegalArgumentException::class.java) {
            SongLibraryPackJson.create("Unknown rights", listOf(unknown.id), listOf(unknown), emptyList(), "2026-10-22T00:00:00.000Z")
        }
    }

    @Test fun invalidSourceRightsMetadataIsRejected() {
        val fixture = File("../../shared/content/v1/song-library-pack-golden.json").readText()
        val pack = SongLibraryPackJson.decode(fixture)
        val malformed = pack.copy(sourceOnly = pack.sourceOnly.map { it.copy(rights = SongRightsMetadata("unrecognized")) })
        assertThrows(IllegalArgumentException::class.java) { SongLibraryPackJson.encode(malformed) }
    }
}
