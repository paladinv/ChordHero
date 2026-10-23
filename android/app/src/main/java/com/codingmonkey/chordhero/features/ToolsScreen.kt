package com.codingmonkey.chordhero.features

import android.app.LocaleManager
import android.content.Intent
import android.os.LocaleList
import java.util.Locale
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.weight
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.codingmonkey.chordhero.app.AppContainer
import com.codingmonkey.chordhero.R
import com.codingmonkey.chordhero.data.CustomPracticePackEntity
import com.codingmonkey.chordhero.data.AppSettings
import com.codingmonkey.chordhero.data.PackJson
import com.codingmonkey.chordhero.data.StudentProfileEntity
import com.codingmonkey.chordhero.domain.ContentBundle
import com.codingmonkey.chordhero.domain.ProgressionPack
import kotlinx.coroutines.launch

enum class ScreenToolsSection(val title: Int, val subtitle: Int) {
    Profiles(R.string.profiles_language, R.string.profiles_language_description),
    Packs(R.string.practice_packs, R.string.practice_packs_description),
    Teacher(R.string.teacher_tools, R.string.teacher_tools_description),
}

@Composable
fun ToolsDetailScreen(
    section: ScreenToolsSection,
    content: ContentBundle,
    currentProfile: StudentProfileEntity,
    container: AppContainer,
    onProfile: (StudentProfileEntity) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val profiles by container.progress.profiles.collectAsState(emptyList())
    val settings by container.settings.settings.collectAsState(initial = AppSettings())
    val customPacks by container.progress.packs.collectAsState(emptyList())
    var profileName by remember { mutableStateOf("") }
    var packName by remember { mutableStateOf("") }
    var selectedChordIds by remember { mutableStateOf<List<String>>(emptyList()) }
    var pattern by remember { mutableStateOf(content.settings.rightHandPatterns.first()) }
    var message by remember { mutableStateOf("") }
    var teacherKey by remember { mutableStateOf("C") }
    var teacherSkill by remember { mutableStateOf("beginner") }
    var teacherPackId by remember { mutableStateOf<String?>(null) }
    var languageMenuOpen by remember { mutableStateOf(false) }
    val localeManager = remember(context) { context.getSystemService(LocaleManager::class.java) }
    val appLanguage = localeManager.applicationLocales.toLanguageTags().ifBlank { "auto" }
    val languageOptions = listOf("auto", "en", "es", "fr", "de", "it", "pt", "nl", "pl", "ru", "uk", "tr", "ar", "he", "hi", "bn", "ur", "id", "vi", "th", "ja", "ko", "zh-CN", "zh-TW")

    val exportLauncher = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        uri ?: return@rememberLauncherForActivityResult
        runCatching {
            val packs = customPacks.map { it.toProgressionPack(content) }
            context.contentResolver.openOutputStream(uri)?.bufferedWriter()?.use { it.write(PackJson.exportLegacy(packs)) }
        }.onSuccess { message = "Practice packs exported." }
            .onFailure { message = it.message ?: "Export failed." }
    }

    val importLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        uri ?: return@rememberLauncherForActivityResult
        scope.launch {
            runCatching {
                val text = context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
                    ?: error("The selected document could not be read.")
                val packs = PackJson.import(text, content.chords.chordLibrary.map { it.id }.toSet())
                container.progress.addPacksAtomically(
                    packs.map { pack ->
                        CustomPracticePackEntity(
                            id = pack.id,
                            title = pack.title,
                            description = pack.description,
                            keyCenter = pack.keyCenter,
                            focus = pack.focus,
                            rightHandPattern = pack.rightHandPattern,
                            chordIds = pack.chordIds,
                        )
                    },
                )
                packs.size
            }.onSuccess { message = "Imported $it practice pack(s)." }
                .onFailure { message = it.message ?: "Import failed; no data was changed." }
        }
    }

    val teacherChords = remember(content, teacherKey, teacherSkill, teacherPackId, customPacks) {
        val allowed = teacherPackId?.let { id ->
            content.chords.progressionPacks.firstOrNull { it.id == id }?.chordIds
                ?: customPacks.firstOrNull { it.id == id }?.chordIds
        }?.toSet()
        content.chords.chordLibrary.filter {
            it.root == teacherKey && teacherSkill in it.difficultyTags && (allowed == null || it.id in allowed)
        }.take(9)
    }

    FeatureList(stringResource(section.title), stringResource(section.subtitle)) {
        when (section) {
            ScreenToolsSection.Profiles -> {
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(stringResource(R.string.appearance), style = MaterialTheme.typography.titleMedium)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("system", "light", "dark").forEach { appearance ->
                                val label = when (appearance) {
                                    "light" -> R.string.light
                                    "dark" -> R.string.dark
                                    else -> R.string.system
                                }
                                FilterChip(
                                    selected = settings.appearance == appearance,
                                    onClick = { scope.launch { container.settings.update { it.copy(appearance = appearance) } } },
                                    label = { Text(stringResource(label)) },
                                )
                            }
                        }
                    }
                }
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(stringResource(R.string.display_language), style = MaterialTheme.typography.titleMedium)
                        Box {
                            OutlinedButton(onClick = { languageMenuOpen = true }) { Text(languageName(appLanguage)) }
                            DropdownMenu(expanded = languageMenuOpen, onDismissRequest = { languageMenuOpen = false }) {
                                languageOptions.forEach { tag ->
                                    DropdownMenuItem(
                                        text = { Text(languageName(tag)) },
                                        onClick = {
                                            localeManager.applicationLocales = if (tag == "auto") LocaleList.getEmptyLocaleList() else LocaleList.forLanguageTags(tag)
                                            languageMenuOpen = false
                                        },
                                    )
                                }
                            }
                        }
                    }
                }
                item { Text(stringResource(R.string.profiles), style = MaterialTheme.typography.titleLarge) }
                items(profiles) { profile ->
                    FilterChip(
                        selected = profile.id == currentProfile.id,
                        onClick = {
                            scope.launch {
                                container.progress.selectProfile(profile.id)
                                onProfile(profile.copy(isSelected = true))
                            }
                        },
                        label = { Text(profile.name) },
                    )
                }
                item {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(profileName, { profileName = it }, label = { Text(stringResource(R.string.student_name)) }, modifier = Modifier.weight(1f))
                        Button(onClick = {
                            scope.launch {
                                val profile = container.progress.createProfile(profileName)
                                container.progress.selectProfile(profile.id)
                                onProfile(profile.copy(isSelected = true))
                                profileName = ""
                            }
                        }, enabled = profileName.isNotBlank()) { Text(stringResource(R.string.create)) }
                    }
                }
            }
            ScreenToolsSection.Packs -> {
                item { Text(stringResource(R.string.built_in_packs), style = MaterialTheme.typography.titleMedium) }
                items(content.chords.progressionPacks) { pack ->
                    Card(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(14.dp)) {
                            Text(pack.title, style = MaterialTheme.typography.titleSmall)
                            Text("${pack.keyCenter} · ${pack.progression.joinToString(" – ")}", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
                item {
                    Text(stringResource(R.string.create_pack), style = MaterialTheme.typography.titleMedium)
                    OutlinedTextField(packName, { packName = it }, label = { Text(stringResource(R.string.pack_name)) }, modifier = Modifier.fillMaxWidth())
                    Text(stringResource(R.string.choose_pack_chords, selectedChordIds.size), style = MaterialTheme.typography.bodyMedium)
                }
                items(content.chords.chordLibrary.take(30)) { chord ->
                    Row {
                        Checkbox(
                            checked = chord.id in selectedChordIds,
                            onCheckedChange = { checked ->
                                selectedChordIds = if (checked && selectedChordIds.size < 10) selectedChordIds + chord.id
                                else if (!checked) selectedChordIds - chord.id else selectedChordIds
                            },
                        )
                        Text("${chord.chord.name} · ${chord.position}", modifier = Modifier.align(androidx.compose.ui.Alignment.CenterVertically))
                    }
                }
                item {
                    Text(stringResource(R.string.right_hand))
                    content.settings.rightHandPatterns.forEach { value ->
                        FilterChip(pattern == value, { pattern = value }, { Text(value) })
                    }
                    Button(
                        enabled = packName.isNotBlank() && selectedChordIds.isNotEmpty(),
                        onClick = {
                            scope.launch {
                                container.progress.addPack(
                                    CustomPracticePackEntity(
                                        title = packName,
                                        description = "Custom Android practice pack",
                                        keyCenter = "Custom",
                                        focus = "Selected voicings",
                                        rightHandPattern = pattern,
                                        chordIds = selectedChordIds,
                                    ),
                                )
                                packName = ""
                                selectedChordIds = emptyList()
                                message = "Custom pack created."
                            }
                        },
                    ) { Text(stringResource(R.string.create_pack)) }
                }
                if (customPacks.isNotEmpty()) {
                    item { Text(stringResource(R.string.saved_custom_packs), style = MaterialTheme.typography.titleMedium) }
                    items(customPacks) { pack ->
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("${pack.title} · ${pack.chordIds.size} chords", modifier = Modifier.weight(1f))
                            OutlinedButton(onClick = { scope.launch { container.progress.deletePack(pack.id) } }) { Text(stringResource(R.string.delete)) }
                        }
                    }
                }
                item {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { importLauncher.launch(arrayOf("application/json", "text/json", "text/plain")) }) {
                            Text(stringResource(R.string.import_json))
                        }
                        OutlinedButton(onClick = { exportLauncher.launch("chord-hero-packs.json") }) {
                            Text(stringResource(R.string.export_json))
                        }
                    }
                    if (message.isNotBlank()) Text(message, color = MaterialTheme.colorScheme.primary)
                }
            }
            ScreenToolsSection.Teacher -> {
                item {
                    Text(stringResource(R.string.teacher_sheet), style = MaterialTheme.typography.titleMedium)
                    Text(stringResource(R.string.key))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        listOf("C", "D", "E", "F", "G", "A", "B").forEach { key ->
                            FilterChip(teacherKey == key, { teacherKey = key }, { Text(key) })
                        }
                    }
                    Text(stringResource(R.string.skill))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        listOf("beginner", "barre", "color tone").forEach { skill ->
                            FilterChip(teacherSkill == skill, { teacherSkill = skill }, { Text(skill) })
                        }
                    }
                    Text(stringResource(R.string.optional_pack))
                    FilterChip(teacherPackId == null, { teacherPackId = null }, { Text(stringResource(R.string.any)) })
                    (content.chords.progressionPacks.map { it.id to it.title } + customPacks.map { it.id to it.title }).forEach { (id, title) ->
                        FilterChip(teacherPackId == id, { teacherPackId = id }, { Text(title) })
                    }
                    Text(stringResource(R.string.teacher_card_count, teacherChords.size))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            enabled = teacherChords.isNotEmpty(),
                            onClick = {
                                val intent = container.documents.createShareIntent("Teacher Sheet", teacherChords)
                                context.startActivity(Intent.createChooser(intent, "Share teacher sheet"))
                            },
                        ) { Text(stringResource(R.string.share_pdf)) }
                        OutlinedButton(
                            enabled = teacherChords.isNotEmpty(),
                            onClick = { container.documents.print("Chord Hero Teacher Sheet", teacherChords) },
                        ) { Text(stringResource(R.string.print)) }
                    }
                }
            }
        }
    }
}

@Composable
private fun languageName(tag: String): String =
    if (tag == "auto") stringResource(R.string.device_language) else Locale.forLanguageTag(tag).getDisplayName(Locale.forLanguageTag(tag))

private fun CustomPracticePackEntity.toProgressionPack(content: ContentBundle) = ProgressionPack(
    id = id,
    title = title,
    description = description,
    keyCenter = keyCenter,
    focus = focus,
    chordIds = chordIds,
    progression = chordIds.mapNotNull { id -> content.chords.chordLibrary.firstOrNull { it.id == id }?.chord?.name },
    rightHandPattern = rightHandPattern,
)
