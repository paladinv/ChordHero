package com.codingmonkey.chordhero.features

import androidx.compose.ui.res.stringResource
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.codingmonkey.chordhero.app.AppContainer
import com.codingmonkey.chordhero.data.ImportedSongEntity
import com.codingmonkey.chordhero.data.CustomSongEntity
import com.codingmonkey.chordhero.data.SongLibraryEntity
import com.codingmonkey.chordhero.data.SongLibraryPackJson
import com.codingmonkey.chordhero.data.StudentProfileEntity
import com.codingmonkey.chordhero.data.SongPracticeEntity
import com.codingmonkey.chordhero.data.WeeklyPracticeGoalEntity
import com.codingmonkey.chordhero.domain.ContentBundle
import com.codingmonkey.chordhero.domain.SongDefinition
import com.codingmonkey.chordhero.domain.SongBlock
import com.codingmonkey.chordhero.domain.SongBlockType
import com.codingmonkey.chordhero.domain.SongSection
import com.codingmonkey.chordhero.domain.SongRightsMetadata
import com.codingmonkey.chordhero.domain.SongVariation
import kotlinx.coroutines.launch
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private fun songPracticePriority(record: SongPracticeEntity?, focus: String, now: Long): Int {
    val mastery = Regex("\\\"[^\\\"]+\\\"\\s*:\\s*(\\d+)").findAll(record?.sectionMasteryJson.orEmpty()).mapNotNull { it.groupValues.getOrNull(1)?.toIntOrNull()?.coerceIn(0, 100) }.toList()
    val weak = 100 - (mastery.minOrNull() ?: 35)
    val fresh = if (record == null || record.practiceCount == 0) 100 else 0
    val due = when { record == null -> 35; record.nextReviewAt != null && record.nextReviewAt <= now -> 100; record.lastPracticedAt != null -> ((now - record.lastPracticedAt) / 86_400_000L).toInt().coerceIn(0, 30) * 3; else -> 25 }
    return when (focus) {
        "weak-sections" -> (weak * .72 + fresh * .10 + due * .18).toInt()
        "new-songs" -> (weak * .22 + fresh * .60 + due * .18).toInt()
        "review-due" -> (weak * .25 + fresh * .10 + due * .65).toInt()
        else -> (weak * .5 + fresh * .3 + due * .2).toInt()
    }
}

@Composable
fun SongLibraryScreen(content: ContentBundle, profile: StudentProfileEntity, container: AppContainer, onOpenSong: (String, String) -> Unit) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val collections by container.progress.songLibraries(profile.id).collectAsState(emptyList())
    val importedSongs by container.progress.importedSongs(profile.id).collectAsState(emptyList())
    val practiceRecords by container.progress.songPractice(profile.id).collectAsState(emptyList())
    val weeklyGoal by container.progress.weeklyGoal(profile.id).collectAsState(null)
    val settings by container.settings.settings.collectAsState(initial = com.codingmonkey.chordhero.data.AppSettings())
    var query by remember { mutableStateOf("") }
    var technique by remember { mutableStateOf("All") }
    var favoritesOnly by remember { mutableStateOf(false) }
    var selectedID by remember { mutableStateOf(content.songs.songs.firstOrNull()?.id) }
    var variationID by remember { mutableStateOf(content.songs.songs.firstOrNull()?.variations?.firstOrNull()?.id) }
    var sourceUrl by remember { mutableStateOf("") }
    var sourceTitle by remember { mutableStateOf("") }
    var sourceArtist by remember { mutableStateOf("") }
    var message by remember { mutableStateOf("") }
    var renameID by remember { mutableStateOf<String?>(null) }
    var renameName by remember { mutableStateOf("") }
    var keyFilter by remember { mutableStateOf("") }
    var meterFilter by remember { mutableStateOf("") }
    var difficultyFilter by remember { mutableStateOf("") }
    var originFilter by remember { mutableStateOf("All") }
    var libraryFilter by remember { mutableStateOf("") }
    var selectedSongIds by remember { mutableStateOf<Set<String>>(emptySet()) }
    var bulkUndoId by remember { mutableStateOf<String?>(null) }
    var bulkUndoLabel by remember { mutableStateOf("") }
    var pendingPackText by remember { mutableStateOf<String?>(null) }
    var pendingPack by remember { mutableStateOf<com.codingmonkey.chordhero.data.OfflineRehearsalPack?>(null) }
    var showManualEditor by remember { mutableStateOf(false) }
    var manualTitle by remember { mutableStateOf("") }
    var manualArtist by remember { mutableStateOf("") }
    var manualSection by remember { mutableStateOf("Verse") }
    var manualChords by remember { mutableStateOf("") }
    var manualLyrics by remember { mutableStateOf("") }
    var manualTab by remember { mutableStateOf("") }
    val savePackLauncher = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        val text = pendingPackText
        if (uri == null || text == null) { message = "Offline pack export was cancelled."; return@rememberLauncherForActivityResult }
        scope.launch {
            val saved = withContext(Dispatchers.IO) { runCatching { context.contentResolver.openOutputStream(uri)?.bufferedWriter(Charsets.UTF_8)?.use { it.write(text) } ?: error("Could not open the selected file.") }.isSuccess }
            message = if (saved) "Offline rehearsal pack exported. External source links remain online-only; media is not embedded." else "The offline rehearsal pack could not be written."
            pendingPackText = null
        }
    }
    val openPackLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri == null) { message = "Offline pack import was cancelled."; return@rememberLauncherForActivityResult }
        scope.launch {
            runCatching {
                val text = withContext(Dispatchers.IO) {
                    val input = context.contentResolver.openInputStream(uri) ?: error("Could not read the selected file.")
                    input.use { stream ->
                        val output = java.io.ByteArrayOutputStream()
                        val buffer = ByteArray(8_192)
                        var total = 0
                        while (true) {
                            val count = stream.read(buffer)
                            if (count < 0) break
                            total += count
                            require(total <= SongLibraryPackJson.MAX_BYTES) { "Offline rehearsal packs must be 8 MB or smaller." }
                            output.write(buffer, 0, count)
                        }
                        output.toString(Charsets.UTF_8.name())
                    }
                }
                val pack = SongLibraryPackJson.decode(text)
                pendingPack = pack
                "Pack validated. Review rights, duplicate matches, sections, and the ordered setlist before saving."
            }.onSuccess { message = it }.onFailure { error -> message = error.message ?: "This offline rehearsal pack could not be reviewed." }
        }
    }

    fun importReviewedPack() {
        val pack = pendingPack ?: return
        scope.launch {
            runCatching {
                val idMap = mutableMapOf<String, String>()
                val customAdds = mutableListOf<CustomSongEntity>()
                val savedSongs = content.songs.songs
                for (incoming in pack.songs) {
                    val exact = savedSongs.firstOrNull { it.id == incoming.id && it == incoming }
                        ?: savedSongs.firstOrNull { it.title.equals(incoming.title, true) && it.artist.equals(incoming.artist, true) && it.sections == incoming.sections && it.variations == incoming.variations && it.key == incoming.key && it.timeSignature == incoming.timeSignature }
                    if (exact != null) { idMap[incoming.id] = exact.id; continue }
                    val copy = if (savedSongs.any { it.id == incoming.id } || customAdds.any { it.id == incoming.id }) incoming.copy(id = "offline-${java.util.UUID.randomUUID()}", origin = "imported") else incoming.copy(origin = incoming.origin ?: "imported")
                    customAdds += CustomSongEntity(id = copy.id, profileId = profile.id, songJson = Json.encodeToString(copy))
                    idMap[incoming.id] = copy.id
                }
                val pendingLinks = mutableListOf<ImportedSongEntity>()
                pack.sourceOnly.forEach { source ->
                    val existing = importedSongs.firstOrNull { (source.url.isNotBlank() && it.sourceUrl.trimEnd('/').equals(source.url.trimEnd('/'), true)) || (it.title.equals(source.title, true) && it.artist.equals(source.artist, true)) }
                    val targetId = existing?.id ?: source.songId.takeIf { importedSongs.none { current -> current.id == it } } ?: java.util.UUID.randomUUID().toString()
                    if (existing == null) pendingLinks += ImportedSongEntity(id = targetId, profileId = profile.id, title = source.title, artist = source.artist, sourceUrl = source.url, notes = "Offline pack reference · ${source.license}", rightsStatus = source.rights?.status ?: "unknown", rightsEvidence = source.rights?.evidence.orEmpty())
                    idMap[source.songId] = targetId
                }
                val entries = pack.setlist.entries.mapNotNull { entry -> idMap[entry.songId]?.let { entry.copy(songId = it) } }
                require(entries.isNotEmpty()) { "This pack has no entries that can be restored." }
                val now = System.currentTimeMillis()
                val library = SongLibraryEntity(profileId = profile.id, name = "${pack.setlist.name} (offline copy)", songIds = entries.map { it.songId }.distinct(), isQueue = true, createdAt = now, updatedAt = now, targetDurationMinutes = pack.setlist.targetDurationMinutes, transitionBreakSeconds = pack.setlist.transitionBreakSeconds, setlistEntriesJson = Json.encodeToString(entries))
                container.progress.saveSongLibraryPack(library, pendingLinks, customAdds)
                bulkUndoId = library.id; bulkUndoLabel = library.name; pendingPack = null
                "Imported ${customAdds.size} offline song sheet(s), ${pendingLinks.size} source reference(s), and all ${entries.size} ordered setlist entries."
            }.onSuccess { message = it }.onFailure { error -> message = error.message ?: "The reviewed pack could not be imported." }
        }
    }

    fun saveManualSong() {
        val title = manualTitle.trim()
        if (title.isBlank()) { message = "Add a title before saving the song."; return }
        val id = "manual-${java.util.UUID.randomUUID()}"
        val blocks = buildList {
            val chords = manualChords.split(Regex("[\\s,]+")).filter(String::isNotBlank).take(64)
            if (chords.isNotEmpty()) add(SongBlock(SongBlockType.CHORDS, chords = chords))
            if (manualLyrics.isNotBlank()) add(SongBlock(SongBlockType.LYRICS, text = manualLyrics.take(4000)))
            if (manualTab.isNotBlank()) add(SongBlock(SongBlockType.TAB, lines = manualTab.lines().take(32).map { it.take(400) }))
            if (isEmpty()) add(SongBlock(SongBlockType.ANNOTATION, text = "Add chords, lyrics you are authorized to use, or tab."))
        }
        val variation = SongVariation("$id-beginner", "Beginner strumming", "strumming", "C", "4/4", 72, "standard", 0, "D - D -", "Start slowly and keep an even pulse.", "guitar", "Standard")
        val song = SongDefinition(id, title.take(160), manualArtist.trim().ifBlank { "User arrangement" }.take(160), "Created on this device", "User-created arrangement", "beginner", 72, "C", "4/4", listOf("custom", "manual"), listOf(SongSection("$id-section-1", manualSection.trim().ifBlank { "Verse" }.take(120), blocks)), listOf(variation), SongRightsMetadata("user-provided", "Declared by the local creator"), "manual")
        scope.launch {
            runCatching { container.progress.saveCustomSong(CustomSongEntity(id, profile.id, Json.encodeToString(song))) }
                .onSuccess { selectedID = id; variationID = variation.id; manualTitle = ""; manualArtist = ""; manualChords = ""; manualLyrics = ""; manualTab = ""; showManualEditor = false; message = "Custom song saved locally and available offline." }
                .onFailure { message = it.message ?: "Could not save the custom song." }
        }
    }

    fun createQueue(ids: List<String>, name: String) {
        val now = System.currentTimeMillis()
        val ordered = ids.distinct().take(500)
        val entries = ordered.map { songID -> OfflineSetlistEntry(songID, content.songs.songs.firstOrNull { it.id == songID }?.variations?.firstOrNull()?.id) }
        val queue = SongLibraryEntity(profileId = profile.id, name = name, songIds = ordered, isQueue = true, createdAt = now, updatedAt = now, setlistEntriesJson = Json.encodeToString(entries))
        scope.launch { container.progress.saveSongLibrary(queue); bulkUndoId = queue.id; bulkUndoLabel = queue.name; message = "Saved an ordered offline rehearsal queue." }
    }

    fun exportPack(songIds: List<String>, name: String, entries: List<com.codingmonkey.chordhero.data.OfflineSetlistEntry>? = null, targetMinutes: Int = 30, changeBreak: Int = 30) {
        runCatching {
            val pack = SongLibraryPackJson.create(name, songIds, content.songs.songs, importedSongs, java.time.Instant.now().toString(), entries, targetMinutes, changeBreak)
            pendingPackText = SongLibraryPackJson.encode(pack)
            val fileName = name.lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-').ifBlank { "rehearsal" } + "-offline-pack.json"
            savePackLauncher.launch(fileName)
        }.onFailure { message = it.message ?: "Could not prepare an offline pack." }
    }

    val sourceLinkSongs = remember(importedSongs) { importedSongs.map { link ->
        val variation = SongVariation("source-${link.id}", "Source link", "strumming", "C", "4/4", 80, "standard", 0, "Open the original source", "This record contains a link, not an offline sheet.")
        SongDefinition(link.id, link.title, link.artist, "External source link", "Not verified", "source link", 80, "C", "4/4", listOf("source-link"), emptyList(), listOf(variation), SongRightsMetadata(link.rightsStatus, link.rightsEvidence.ifBlank { null }), "source-link", link.sourceUrl, link.notes)
    } }
    val searchableSongs = remember(content.songs.songs, sourceLinkSongs) { (content.songs.songs + sourceLinkSongs).distinctBy { it.id } }
    val searchIndex = remember(searchableSongs) { SongLibrarySearchIndex(searchableSongs) }
    val songs = remember(searchIndex, query, technique, favoritesOnly, practiceRecords, keyFilter, meterFilter, difficultyFilter, originFilter, libraryFilter, collections) {
        searchIndex.rank(query).mapNotNull { (_, song) ->
            val matches = (technique == "All" || song.variations.any { it.technique == technique }) &&
                (!favoritesOnly || practiceRecords.any { it.songId == song.id && it.favorite }) &&
                (keyFilter.isBlank() || song.key.equals(keyFilter.trim(), true) || song.variations.any { it.key.equals(keyFilter.trim(), true) }) &&
                (meterFilter.isBlank() || song.timeSignature.equals(meterFilter.trim(), true) || song.variations.any { it.timeSignature.equals(meterFilter.trim(), true) }) &&
                (difficultyFilter.isBlank() || song.difficulty.equals(difficultyFilter.trim(), true)) &&
                (originFilter == "All" || (originFilter == "Bundled" && song.origin == null) || (originFilter == "Custom" && song.origin == "manual") || (originFilter == "Imported" && song.origin == "imported") || (originFilter == "Source links" && song.origin == "source-link")) &&
                (libraryFilter.isBlank() || collections.firstOrNull { it.id == libraryFilter }?.songIds?.contains(song.id) == true)
            if (matches) song else null
        }
    }
    val selected = searchableSongs.firstOrNull { it.id == selectedID } ?: songs.firstOrNull()
    val variation = selected?.variations?.firstOrNull { it.id == variationID } ?: selected?.variations?.firstOrNull()
    val recommendedSongs = remember(content, practiceRecords, settings.songRecommendationFocus) {
        val recordsBySong = practiceRecords.associateBy { it.songId }
        val now = System.currentTimeMillis()
        searchableSongs.filter { it.sections.isNotEmpty() }.map { song -> song to songPracticePriority(recordsBySong[song.id], settings.songRecommendationFocus, now) }
            .sortedWith(compareByDescending<Pair<SongDefinition, Int>> { it.second }.thenBy { it.first.title }).take(8).map { it.first }
    }

    FeatureList("Song Library", "Search fifty traditional songs, save local collections, and choose a practice arrangement") {
        item {
            OutlinedTextField(query, { query = it }, label = { Text("Search title, artist, chord, lyric, or tab") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { listOf("All", "strumming", "fingerpicking", "plectrum").forEach { value -> FilterChip(technique == value, { technique = value }, { Text(if (value == "All") "All" else value.replaceFirstChar { it.uppercase() }) }) }; FilterChip(favoritesOnly, { favoritesOnly = !favoritesOnly }, { Text(stringResource(R.string.favorites)) }) }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { listOf("All", "Bundled", "Custom", "Imported", "Source links").forEach { value -> FilterChip(originFilter == value, { originFilter = value }, { Text(value) }) } }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { FilterChip(libraryFilter.isBlank(), { libraryFilter = "" }, { Text("Any library") }); collections.take(8).forEach { collection -> FilterChip(libraryFilter == collection.id, { libraryFilter = if (libraryFilter == collection.id) "" else collection.id }, { Text(collection.name.take(20)) }) } }
            Text("Search also checks chords, lyrics, and tab; near-title matches are ranked by relevance.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { OutlinedTextField(keyFilter, { keyFilter = it }, label = { Text("Key") }, modifier = Modifier.weight(1f), singleLine = true); OutlinedTextField(meterFilter, { meterFilter = it }, label = { Text("Meter") }, modifier = Modifier.weight(1f), singleLine = true); OutlinedTextField(difficultyFilter, { difficultyFilter = it }, label = { Text("Difficulty") }, modifier = Modifier.weight(1f), singleLine = true) }
        }
        item { Column(verticalArrangement = Arrangement.spacedBy(6.dp)) { Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { Text("Practice focus", modifier = Modifier.alignByBaseline()); listOf("balanced", "weak-sections", "new-songs", "review-due").forEach { focus -> FilterChip(settings.songRecommendationFocus == focus, { scope.launch { container.settings.update { it.copy(songRecommendationFocus = focus) } } }, { Text(focus.replace('-', ' ').replaceFirstChar { it.uppercase() }) }) } }; OutlinedButton(onClick = { createQueue(recommendedSongs.map { it.id }, "Focused practice queue") }) { Text("Build focused queue · ${recommendedSongs.size} songs") } } }
        item { Column(verticalArrangement = Arrangement.spacedBy(6.dp)) { Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Text("${selectedSongIds.size} selected", modifier = Modifier.alignByBaseline()); TextButton(onClick = { selectedSongIds = if (songs.all { it.id in selectedSongIds }) emptySet() else songs.map { it.id }.toSet() }) { Text(if (songs.isNotEmpty() && songs.all { it.id in selectedSongIds }) "Clear visible" else "Select visible") }; Button(enabled = selectedSongIds.isNotEmpty(), onClick = { createQueue(selectedSongIds.toList(), "Offline rehearsal") }) { Text("Create queue") }; OutlinedButton(enabled = selectedSongIds.isNotEmpty(), onClick = { val now = System.currentTimeMillis(); val library = SongLibraryEntity(profileId = profile.id, name = "Selected songs", songIds = selectedSongIds.toList(), createdAt = now, updatedAt = now); scope.launch { container.progress.saveSongLibrary(library); bulkUndoId = library.id; bulkUndoLabel = library.name; selectedSongIds = emptySet(); message = "Created a local library." } }) { Text("Create library") }; OutlinedButton(enabled = selectedSongIds.isNotEmpty(), onClick = { exportPack(selectedSongIds.toList(), "Selected songs") }) { Text("Export pack") }; if (bulkUndoId != null) OutlinedButton(onClick = { val id = bulkUndoId; scope.launch { if (id != null) container.progress.deleteSongLibrary(id); bulkUndoId = null; message = "Undid ${bulkUndoLabel}." } }) { Text("Undo") } }
            if (selectedSongIds.isNotEmpty() && collections.isNotEmpty()) Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { Text("Add selected to:", modifier = Modifier.alignByBaseline()); collections.take(6).forEach { collection -> TextButton(onClick = { scope.launch { container.progress.saveSongLibrary(collection.copy(songIds = (collection.songIds + selectedSongIds).distinct(), updatedAt = System.currentTimeMillis())); selectedSongIds = emptySet(); message = "Added selected songs to ${collection.name}." } }) { Text(collection.name.take(18)) } } }
        } }
        item { Card(Modifier.fillMaxWidth()) { Column(verticalArrangement = Arrangement.spacedBy(6.dp)) { Text("Offline rehearsal packs", style = MaterialTheme.typography.titleMedium); Text("Versioned JSON uses the web-compatible pack format. Bundled public-domain sheets can travel with the setlist; commercial source references stay links and need connectivity. No recordings or media are embedded.", style = MaterialTheme.typography.bodySmall); Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { OutlinedButton(onClick = { exportPack(recommendedSongs.map { it.id }, "Focused practice") }) { Text("Export focused pack") }; OutlinedButton(onClick = { openPackLauncher.launch(arrayOf("application/json", "text/json")) }) { Text("Import pack") } } } } }
        item { Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Button(onClick = { scope.launch { container.progress.saveSongLibrary(SongLibraryEntity(profileId = profile.id, name = "My Songs ${collections.size + 1}")) } }) { Text("New library") }; OutlinedButton(onClick = { createQueue(emptyList(), "Practice queue ${collections.size + 1}") }) { Text("New queue") }; OutlinedButton(onClick = { showManualEditor = true }) { Text("Create custom song") }; Text("${songs.size} results", modifier = Modifier.alignByBaseline()) } }
        item { Card(Modifier.fillMaxWidth()) { Column(verticalArrangement = Arrangement.spacedBy(6.dp)) { Text("Weekly practice goal", style = MaterialTheme.typography.titleMedium); Text("${weeklyGoal?.completedSessions ?: 0} / ${weeklyGoal?.targetSessions ?: 3} sessions"); Button(onClick = { scope.launch { val current = weeklyGoal ?: WeeklyPracticeGoalEntity(profile.id, java.time.LocalDate.now().with(java.time.DayOfWeek.MONDAY).toString()); container.progress.saveWeeklyGoal(current.copy(completedSessions = minOf(current.targetSessions, current.completedSessions + 1))) } }) { Text("Log practice session") } } } }
        if (collections.isNotEmpty()) item { Card(Modifier.fillMaxWidth()) { Column(verticalArrangement = Arrangement.spacedBy(6.dp)) { Text("Your collections", style = MaterialTheme.typography.titleMedium); collections.forEach { collection -> Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { if (renameID == collection.id) { OutlinedTextField(renameName, { renameName = it }, label = { Text("Name") }, modifier = Modifier.weight(1f), singleLine = true); Button(onClick = { scope.launch { container.progress.saveSongLibrary(collection.copy(name = renameName.ifBlank { collection.name }, updatedAt = System.currentTimeMillis())); renameID = null } }) { Text(stringResource(R.string.save)) } } else { Text("${collection.name} · ${collection.songIds.size} songs", modifier = Modifier.weight(1f)); if (collection.isQueue && collection.songIds.isNotEmpty()) TextButton(onClick = { val entries = runCatching { Json.decodeFromString<List<com.codingmonkey.chordhero.data.OfflineSetlistEntry>>(collection.setlistEntriesJson) }.getOrNull(); exportPack(collection.songIds, collection.name, entries, collection.targetDurationMinutes, collection.transitionBreakSeconds) }) { Text("Export") }; OutlinedButton(onClick = { renameID = collection.id; renameName = collection.name }) { Text("Rename") }; OutlinedButton(onClick = { scope.launch { container.progress.deleteSongLibrary(collection.id) } }) { Text(stringResource(R.string.delete)) } } } } } } }
        if (songs.isEmpty()) item { Text("No songs match these filters. Clear a filter or try another search.") }
        else items(songs, key = { it.id }) { song -> Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) { Checkbox(selectedSongIds.contains(song.id), { checked -> selectedSongIds = if (checked) selectedSongIds + song.id else selectedSongIds - song.id }, modifier = Modifier.alignByBaseline()); Column(Modifier.weight(1f)) { OutlinedButton(onClick = { selectedID = song.id; variationID = song.variations.firstOrNull()?.id }, modifier = Modifier.fillMaxWidth()) { Text("${song.title} · ${song.artist} · ${song.timeSignature}") }; Text(if (song.origin == "manual" || song.origin == "imported") "Song sheet available offline" else "Bundled sheet available offline", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant) } } }
        selected?.let { song ->
            item { Card(Modifier.fillMaxWidth()) { Column(verticalArrangement = Arrangement.spacedBy(6.dp)) { Text("Guided song health", style = MaterialTheme.typography.titleMedium); val issues = buildList { if (song.sections.isEmpty()) add("No sections") ; if (song.variations.isEmpty()) add("No practice variation"); if (song.chords.any { it.isBlank() }) add("Review blank chord symbols"); if (song.sections.none { section -> section.blocks.any { it.type == com.codingmonkey.chordhero.domain.SongBlockType.LYRICS && !it.text.isNullOrBlank() } }) add("No lyric text (may be intentional for instrumental songs)") }; if (issues.isEmpty()) Text("No structural issues found.") else issues.forEach { Text("$it · review the section editor or mark instrumental content intentional.", style = MaterialTheme.typography.bodySmall) }; Text("Recent practice: ${practiceRecords.firstOrNull { it.songId == song.id }?.practiceCount ?: 0} session(s) · offline catalog content is bundled; saved source links need network.", style = MaterialTheme.typography.bodySmall) } } }
            item {
                Card(Modifier.fillMaxWidth()) { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { Text(song.title, style = MaterialTheme.typography.headlineSmall); Text("${song.artist} · ${song.source}"); Text("${song.key} · ${song.timeSignature} · ${song.difficulty}")
                    song.variations.forEach { item -> FilterChip(variation?.id == item.id, { variationID = item.id }, { Text("${item.name} · ${item.instrument} · ${item.tuningLabel ?: item.tuningId} · capo ${item.capo}") }) }
                    Text(variation?.pattern ?: song.strumPattern, style = MaterialTheme.typography.titleMedium); Text(variation?.feel ?: song.strumFeel)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (song.sections.isNotEmpty()) Button(onClick = { variation?.let { val existing = practiceRecords.firstOrNull { record -> record.songId == song.id }; scope.launch { container.progress.saveSongPractice((existing ?: SongPracticeEntity(profile.id, song.id)).copy(variationId = it.id, practiceCount = (existing?.practiceCount ?: 0) + 1, lastPracticedAt = System.currentTimeMillis())); onOpenSong(song.id, it.id) } } }) { Text("Open Song Coach") }
                        else OutlinedButton(onClick = { song.sourceUrl?.let { url -> runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }.onFailure { message = "Could not open this source link." } } }) { Text("Open original source") }
                        OutlinedButton(onClick = { val existing = practiceRecords.firstOrNull { record -> record.songId == song.id }; scope.launch { container.progress.saveSongPractice((existing ?: SongPracticeEntity(profile.id, song.id)).copy(favorite = !(existing?.favorite ?: false))) } }) { Text(if (practiceRecords.firstOrNull { it.songId == song.id }?.favorite == true) "★ Favorite" else "☆ Favorite") }
                        OutlinedButton(onClick = {
                            scope.launch {
                                val target = collections.firstOrNull() ?: SongLibraryEntity(profileId = profile.id, name = "My Songs").also { created -> container.progress.saveSongLibrary(created) }
                                if (!target.songIds.contains(song.id)) container.progress.saveSongLibrary(target.copy(songIds = target.songIds + song.id, updatedAt = System.currentTimeMillis()))
                                message = "Saved to ${target.name}."
                            }
                        }) { Text("Save to library") }
                    }
                    Text("Collections", style = MaterialTheme.typography.titleMedium); collections.forEach { collection -> FilterChip(collection.songIds.contains(song.id), { scope.launch { val ids = if (collection.songIds.contains(song.id)) collection.songIds - song.id else collection.songIds + song.id; container.progress.saveSongLibrary(collection.copy(songIds = ids, updatedAt = System.currentTimeMillis())) } }, { Text(collection.name) }) }
                    if (message.isNotBlank()) Text(message, color = MaterialTheme.colorScheme.primary)
                } }
            }
        }
        item { Text("Ultimate Guitar source link", style = MaterialTheme.typography.titleLarge); Text("Browse the original site, then save metadata and a link locally. Full offline tab/lyric import requires an authorized provider.", color = MaterialTheme.colorScheme.onSurfaceVariant); OutlinedTextField(sourceUrl, { sourceUrl = it }, label = { Text("Source URL") }, modifier = Modifier.fillMaxWidth()); OutlinedTextField(sourceTitle, { sourceTitle = it }, label = { Text("Song title") }, modifier = Modifier.fillMaxWidth()); OutlinedTextField(sourceArtist, { sourceArtist = it }, label = { Text("Artist") }, modifier = Modifier.fillMaxWidth()); Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Button(enabled = sourceUrl.isNotBlank(), onClick = { scope.launch { val title = sourceTitle.ifBlank { "Imported song" }; val artist = sourceArtist.ifBlank { "Unknown artist" }; val duplicate = importedSongs.any { it.sourceUrl.trimEnd('/') == sourceUrl.trimEnd('/') || (it.title.equals(title, true) && it.artist.equals(artist, true)) }; if (duplicate) message = "That source or song is already saved." else { container.progress.saveImportedSong(ImportedSongEntity(profileId = profile.id, title = title, artist = artist, sourceUrl = sourceUrl)); message = "Source link saved." } } }) { Text("Save source link") }; OutlinedButton(onClick = { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.ultimate-guitar.com/search.php?search_type=title&value=${Uri.encode(query)}"))) }) { Text("Browse UG") } } }
        if (importedSongs.isNotEmpty()) item { Text("Saved source links · link-only, internet required · status not checked", style = MaterialTheme.typography.titleMedium); importedSongs.forEach { song -> OutlinedButton(onClick = { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(song.sourceUrl))) }, modifier = Modifier.fillMaxWidth()) { Text("${song.title} · ${song.artist} · rights ${song.rightsStatus}") } } }
    }

    pendingPack?.let { pack ->
        val duplicates = pack.songs.count { incoming -> content.songs.songs.any { it.id == incoming.id || (it.title.equals(incoming.title, true) && it.artist.equals(incoming.artist, true)) } }
        AlertDialog(
            onDismissRequest = { pendingPack = null },
            title = { Text("Review offline rehearsal pack") },
            text = { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("${pack.setlist.name} · ${pack.setlist.entries.size} ordered entries · target ${pack.setlist.targetDurationMinutes} min · ${pack.setlist.transitionBreakSeconds}s changeover")
                Text("${pack.songs.size} offline sheets · ${pack.sourceOnly.size} source-only links · ${pack.songs.sumOf { it.sections.size }} sections · ${pack.songs.sumOf { it.chords.size }} chord references")
                Text("Possible duplicate sheets: $duplicates. Exact content is reused; different arrangements are retained as separate custom sheets.")
                Text("Rights status is retained. Unknown or restricted content is not copied into packs; source links still need internet. No media is embedded.", style = MaterialTheme.typography.bodySmall)
            } },
            confirmButton = { TextButton(onClick = ::importReviewedPack) { Text("Import") } },
            dismissButton = { TextButton(onClick = { pendingPack = null }) { Text("Cancel") } },
        )
    }

    if (showManualEditor) AlertDialog(
        onDismissRequest = { showManualEditor = false },
        title = { Text("Create custom song") },
        text = { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(manualTitle, { manualTitle = it }, label = { Text("Title") }, singleLine = true)
            OutlinedTextField(manualArtist, { manualArtist = it }, label = { Text("Artist / tradition") }, singleLine = true)
            OutlinedTextField(manualSection, { manualSection = it }, label = { Text("Section") }, singleLine = true)
            OutlinedTextField(manualChords, { manualChords = it }, label = { Text("Chords") }, placeholder = { Text("G C D G") }, singleLine = true)
            OutlinedTextField(manualLyrics, { manualLyrics = it }, label = { Text("Lyrics you are authorized to use") }, minLines = 2, maxLines = 4)
            OutlinedTextField(manualTab, { manualTab = it }, label = { Text("Tab (optional)") }, minLines = 2, maxLines = 5)
            Text("Rights: user-provided · saved only on this device · available offline", style = MaterialTheme.typography.bodySmall)
        } },
        confirmButton = { TextButton(enabled = manualTitle.isNotBlank(), onClick = ::saveManualSong) { Text("Save") } },
        dismissButton = { TextButton(onClick = { showManualEditor = false }) { Text("Cancel") } },
    )
}
