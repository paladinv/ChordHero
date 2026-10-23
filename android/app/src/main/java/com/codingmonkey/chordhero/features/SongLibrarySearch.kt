package com.codingmonkey.chordhero.features

import com.codingmonkey.chordhero.domain.SongDefinition
import java.text.Normalizer

private fun normalizeSongSearch(value: String): String = Normalizer.normalize(value, Normalizer.Form.NFKD)
    .replace(Regex("\\p{Mn}+"), "")
    .lowercase()
    .trim()

private fun songSearchTokens(value: String): List<String> =
    Regex("[a-z0-9#b]+(?:/[a-z0-9#b]+)?").findAll(normalizeSongSearch(value)).map { it.value }.toList()

private fun editDistanceAtMostOne(left: String, right: String): Boolean {
    if (kotlin.math.abs(left.length - right.length) > 1) return false
    var i = 0; var j = 0; var edits = 0
    while (i < left.length && j < right.length) {
        if (left[i] == right[j]) { i++; j++; continue }
        if (++edits > 1) return false
        when { left.length > right.length -> i++; right.length > left.length -> j++; else -> { i++; j++ } }
    }
    return edits + (if (i < left.length || j < right.length) 1 else 0) <= 1
}

/** Immutable per-catalogue search cache; query updates only score normalized documents. */
class SongLibrarySearchIndex(songs: List<SongDefinition>) {
    private data class Document(
        val song: SongDefinition,
        val title: String,
        val artist: String,
        val tags: List<String>,
        val content: String,
        val terms: Set<String>,
        val chords: Set<String>,
    )

    private val documents = songs.map { song ->
        val title = normalizeSongSearch(song.title)
        val artist = normalizeSongSearch(song.artist)
        val tags = song.tags.map(::normalizeSongSearch)
        val body = buildList {
            add(song.source); add(song.license); add(song.rights?.status.orEmpty()); add(song.key); add(song.timeSignature)
            addAll(song.tags)
            song.sections.forEach { section -> add(section.title); section.blocks.forEach { block -> add(block.text.orEmpty()); addAll(block.chords.orEmpty()); addAll(block.lines.orEmpty()) } }
        }.joinToString(" ")
        val content = normalizeSongSearch(body)
        val chordSet = song.chords.map { normalizeSongSearch(it).replace(Regex("\\s+"), "") }.toSet()
        Document(song, title, artist, tags, content, (songSearchTokens("$title $artist ${tags.joinToString(" ")} $content")).toSet(), chordSet)
    }

    fun rank(rawQuery: String): List<Pair<Int, SongDefinition>> {
        val query = normalizeSongSearch(rawQuery)
        if (query.isEmpty()) return documents.map { 0 to it.song }
        val queryTerms = songSearchTokens(query).distinct()
        if (queryTerms.isEmpty()) return emptyList()
        val queryChords = queryTerms.filter { Regex("^[a-g](?:#|b)?(?:m|maj|min|dim|aug|sus|add)?[0-9]*(?:/[a-g](?:#|b)?)?$").matches(it) }.toSet()
        return documents.mapNotNull { entry ->
            var score = when { entry.title == query -> 140; entry.title.startsWith(query) -> 100; entry.title.contains(query) -> 78; else -> 0 }
            for (term in queryTerms) {
                score += when {
                    entry.title.contains(term) -> 28
                    entry.artist.contains(term) -> 20
                    entry.tags.any { it.contains(term) } -> 16
                    term.replace(Regex("\\s+"), "") in entry.chords -> 36
                    entry.content.contains(term) -> 8
                    term.length >= 4 && entry.terms.any { it.startsWith(term) } -> 5
                    term.length >= 5 && entry.terms.any { it.length >= 4 && editDistanceAtMostOne(term, it) } -> 3
                    else -> return@mapNotNull null
                }
            }
            if (queryChords.isNotEmpty()) {
                val matches = queryChords.count { it in entry.chords }
                if (matches == queryChords.size) score += 50 + matches * 10 else score -= (queryChords.size - matches) * 14
            }
            if (score > 0) score to entry.song else null
        }.sortedWith(compareByDescending<Pair<Int, SongDefinition>> { it.first }.thenBy { it.second.title })
    }
}
