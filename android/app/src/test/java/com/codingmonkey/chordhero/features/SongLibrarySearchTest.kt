package com.codingmonkey.chordhero.features

import com.codingmonkey.chordhero.domain.SongBlock
import com.codingmonkey.chordhero.domain.SongBlockType
import com.codingmonkey.chordhero.domain.SongDefinition
import com.codingmonkey.chordhero.domain.SongSection
import com.codingmonkey.chordhero.domain.SongVariation
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SongLibrarySearchTest {
    private val grace = SongDefinition(
        id = "amazing-grace", title = "Amazing Grace", artist = "Traditional", source = "Public domain hymn",
        license = "Public domain", difficulty = "easy", bpm = 80, key = "G", timeSignature = "3/4", tags = listOf("hymn", "folk"),
        sections = listOf(SongSection("verse", "Verse", listOf(SongBlock(SongBlockType.LYRICS, text = "Amazing grace, how sweet the sound"), SongBlock(SongBlockType.CHORDS, chords = listOf("G", "C", "D"))))),
        variations = listOf(SongVariation("grace:easy", "Easy strum", "strumming", "G", "3/4", 80, "standard", 0, "D - D -", "Gentle")),
    )

    @Test fun cachedSearchCoversFuzzyTitlesChordsLyricsAndEmptyState() {
        val index = SongLibrarySearchIndex(listOf(grace))
        assertEquals("amazing-grace", index.rank("amzing grace").first().second.id)
        assertEquals("amazing-grace", index.rank("G D").first().second.id)
        assertEquals("amazing-grace", index.rank("sweet sound").first().second.id)
        assertTrue(index.rank("zzzxqvzz").isEmpty())
    }
}
