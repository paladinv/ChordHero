package com.codingmonkey.chordhero.data

import com.codingmonkey.chordhero.domain.SongDefinition
import com.codingmonkey.chordhero.domain.SongRightsMetadata
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

@Serializable
data class OfflineSongPerformance(
    val notes: String? = null,
    val capo: Int? = null,
    val tuningId: String? = null,
    val tempo: Int? = null,
    val simplifiedFallback: Boolean = false,
)

@Serializable
data class OfflineSetlistEntry(
    val songId: String,
    val variationId: String? = null,
    val capo: Int? = null,
    val tuningId: String? = null,
    val performance: OfflineSongPerformance? = null,
    val changeNotes: String? = null,
    val breakAfterSeconds: Int? = null,
)

@Serializable
data class OfflineSetlist(
    val id: String,
    val name: String,
    val targetDurationMinutes: Int,
    val entries: List<OfflineSetlistEntry>,
    val createdAt: String,
    val updatedAt: String,
    val transitionBreakSeconds: Int = 30,
)

@Serializable
data class OfflineSourceLink(
    val songId: String,
    val title: String,
    val artist: String,
    val url: String,
    val license: String = "Not verified",
    val rights: SongRightsMetadata? = null,
)

@Serializable
data class OfflineRehearsalPack(
    val format: String = "chord-hero-rehearsal-pack",
    val version: Int = 1,
    val createdAt: String,
    val setlist: OfflineSetlist,
    val songs: List<SongDefinition>,
    val sourceOnly: List<OfflineSourceLink>,
    val includesMedia: Boolean = false,
)

object SongLibraryPackJson {
    const val MAX_BYTES = 8_000_000
    private val json = Json { prettyPrint = true; ignoreUnknownKeys = true; encodeDefaults = true }
    private val allowedLicense = Regex("public[ -]domain|traditional|authorized|licensed|user-provided|user-created|original", RegexOption.IGNORE_CASE)
    private val prohibitedLicense = Regex("unlicensed|not licensed|not authorized|no permission|copyright protected", RegexOption.IGNORE_CASE)
    private fun isShareable(song: SongDefinition): Boolean =
        (song.rights == null || song.rights.status in setOf("public-domain", "licensed", "authorized", "user-provided")) &&
            !prohibitedLicense.containsMatchIn(song.license) && allowedLicense.containsMatchIn(song.license)

    fun create(
        name: String,
        songIds: List<String>,
        catalog: List<SongDefinition>,
        sourceLinks: List<ImportedSongEntity>,
        now: String,
        entries: List<OfflineSetlistEntry>? = null,
        targetDurationMinutes: Int = 30,
        transitionBreakSeconds: Int = 30,
    ): OfflineRehearsalPack {
        val ids = songIds.distinct().take(100)
        val songs = ids.mapNotNull { id -> catalog.firstOrNull { it.id == id && isShareable(it) } }
        val songIdSet = songs.mapTo(mutableSetOf()) { it.id }
        val sourceOnly = sourceLinks.filter { it.id in ids && it.id !in songIdSet }.take(100).map {
            OfflineSourceLink(it.id, it.title.take(160), it.artist.take(160), if (it.sourceUrl.isBlank()) "" else safeHttpUrl(it.sourceUrl), "Source link; content not copied", SongRightsMetadata(it.rightsStatus, it.rightsEvidence.take(500).ifBlank { null }))
        }
        val defaultEntries = ids.filter { it in songIdSet || sourceOnly.any { source -> source.songId == it } }.map { id ->
            OfflineSetlistEntry(id, songs.firstOrNull { it.id == id }?.variations?.firstOrNull()?.id)
        }
        return OfflineRehearsalPack(
            createdAt = now,
            setlist = OfflineSetlist("setlist-${java.util.UUID.randomUUID()}", name.take(160), targetDurationMinutes.coerceIn(1, 1440), entries?.take(100) ?: defaultEntries, now, now, transitionBreakSeconds.coerceIn(0, 3600)),
            songs = songs.take(100),
            sourceOnly = sourceOnly,
        ).also { validate(it) }
    }

    fun encode(pack: OfflineRehearsalPack): String = json.encodeToString(validate(pack)).also {
        require(it.toByteArray(Charsets.UTF_8).size <= MAX_BYTES) { "Offline rehearsal packs must be 8 MB or smaller." }
    }

    fun decode(text: String): OfflineRehearsalPack {
        require(text.toByteArray(Charsets.UTF_8).size <= MAX_BYTES) { "Offline rehearsal packs must be 8 MB or smaller." }
        val pack = json.decodeFromString<OfflineRehearsalPack>(text)
        return validate(pack)
    }

    private fun validate(pack: OfflineRehearsalPack): OfflineRehearsalPack {
        require(pack.format == "chord-hero-rehearsal-pack" && pack.version == 1) { "Unsupported rehearsal-pack format or version." }
        require(!pack.includesMedia) { "Offline rehearsal packs cannot contain media files." }
        require(pack.songs.size <= 100 && pack.sourceOnly.size <= 100 && pack.setlist.entries.size in 1..100) { "The rehearsal pack exceeds supported song or setlist limits." }
        require(pack.setlist.id.isNotBlank() && pack.setlist.name.isNotBlank() && pack.setlist.targetDurationMinutes in 1..1440) { "The rehearsal pack has invalid setlist details." }
        require(pack.songs.all { song -> song.id.isNotBlank() && song.title.isNotBlank() && song.sections.isNotEmpty() && song.variations.isNotEmpty() && isShareable(song) }) {
            "The pack contains an incomplete or non-shareable song sheet. Only public-domain, traditional, authorized, licensed, user-provided, or original sheets are accepted."
        }
        require(pack.songs.map { it.id }.distinct().size == pack.songs.size) { "The pack contains duplicate song IDs." }
        val sources = pack.sourceOnly.map { source -> source.copy(title = source.title.take(160), artist = source.artist.take(160), url = if (source.url.isBlank()) "" else safeHttpUrl(source.url), license = source.license.take(240)) }
        require(sources.all {
            it.songId.isNotBlank() && it.title.isNotBlank() && it.artist.isNotBlank() &&
                (it.rights == null || it.rights.status in setOf("public-domain", "licensed", "authorized", "user-provided", "unknown"))
        }) { "The pack contains an incomplete source reference or invalid rights metadata." }
        require(sources.map { it.songId }.distinct().size == sources.size) { "The pack contains duplicate source references." }
        val songsById = pack.songs.associateBy { it.id }
        val sourceIds = sources.mapTo(mutableSetOf()) { it.songId }
        val validIds = songsById.keys + sourceIds
        require(pack.setlist.entries.all { entry ->
            val song = songsById[entry.songId]
            entry.songId in validIds && (entry.variationId == null || song?.variations?.any { it.id == entry.variationId } == true || (song == null && entry.songId in sourceIds)) &&
                (entry.capo == null || entry.capo in 0..12) && (entry.performance?.capo == null || entry.performance.capo in 0..12) &&
                (entry.performance?.tempo == null || entry.performance.tempo in 40..240) && (entry.breakAfterSeconds == null || entry.breakAfterSeconds in 0..3600)
        }) { "The setlist references a missing song, source link, or variation." }
        return pack.copy(sourceOnly = sources, includesMedia = false)
    }

    private fun safeHttpUrl(value: String): String {
        val trimmed = value.trim()
        val uri = runCatching { java.net.URI(trimmed) }.getOrNull()
        require(uri != null && (uri.scheme.equals("https", true) || uri.scheme.equals("http", true)) && !uri.host.isNullOrBlank()) { "Source links must be valid HTTP or HTTPS URLs." }
        return trimmed.take(500)
    }
}
