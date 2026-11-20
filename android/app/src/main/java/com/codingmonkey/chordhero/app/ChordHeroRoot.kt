package com.codingmonkey.chordhero.app

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.weight
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.navigation3.ui.NavDisplay
import com.codingmonkey.chordhero.R
import com.codingmonkey.chordhero.data.StudentProfileEntity
import com.codingmonkey.chordhero.domain.ContentBundle
import com.codingmonkey.chordhero.domain.ContentLoadResult
import com.codingmonkey.chordhero.features.AboutScreen
import com.codingmonkey.chordhero.features.ChartScreen
import com.codingmonkey.chordhero.features.DashboardScreen
import com.codingmonkey.chordhero.features.LibraryScreen
import com.codingmonkey.chordhero.features.RightHandScreen
import com.codingmonkey.chordhero.features.ScreenToolsSection
import com.codingmonkey.chordhero.features.SongCoachScreen
import com.codingmonkey.chordhero.features.SongLibraryScreen
import com.codingmonkey.chordhero.features.ToolsDetailScreen
import com.codingmonkey.chordhero.features.TrainerScreen
import com.codingmonkey.chordhero.features.WorkspaceScreen
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json
import kotlinx.serialization.Serializable

@Serializable
enum class Destination(val label: Int, val symbol: String) : NavKey {
    Dashboard(R.string.today, "◷"),
    Practice(R.string.practice, "♩"),
    Songs(R.string.songs, "♫"),
    Chords(R.string.chords, "♬"),
    Tools(R.string.tools, "⚙"),
    Trainer(R.string.trainer, "♩"),
    RightHand(R.string.right_hand, "↕"),
    SongLibrary(R.string.song_library, "♪"),
    SongCoach(R.string.song_coach, "▶"),
    Library(R.string.library, "◫"),
    Chart(R.string.chord_chart, "▦"),
    ToolProfiles(R.string.profiles_language, "◉"),
    ToolPacks(R.string.practice_packs, "▤"),
    ToolTeacher(R.string.teacher_tools, "♧"),
    About(R.string.about, "ⓘ"),
}

private val workspaceDestinations = listOf(
    Destination.Dashboard,
    Destination.Practice,
    Destination.Songs,
    Destination.Chords,
    Destination.Tools,
)

private fun Destination.workspace(): Destination = when (this) {
    Destination.Trainer, Destination.RightHand -> Destination.Practice
    Destination.SongLibrary, Destination.SongCoach -> Destination.Songs
    Destination.Library, Destination.Chart -> Destination.Chords
    Destination.ToolProfiles, Destination.ToolPacks, Destination.ToolTeacher, Destination.About -> Destination.Tools
    else -> this
}

@Composable
fun ChordHeroRoot(container: AppContainer, shortcutTarget: String? = null) {
    var result by remember { mutableStateOf<ContentLoadResult?>(null) }
    var selectedProfile by remember { mutableStateOf<StudentProfileEntity?>(null) }
    var selectedSongForCoach by remember { mutableStateOf<Pair<String, String>?>(null) }
    val backStack = rememberNavBackStack(Destination.Dashboard)
    val scope = rememberCoroutineScope()
    val destination = backStack.last() as Destination
    val selectedWorkspace = destination.workspace()
    val navigate: (Destination) -> Unit = { item ->
        if (item in workspaceDestinations) {
            if (backStack.size != 1 || backStack.lastOrNull() != item) {
                backStack.clear()
                backStack.add(item)
            }
        } else if (backStack.lastOrNull() != item) {
            backStack.add(item)
        }
        scope.launch { container.settings.update { it.copy(destination = item.name) } }
    }
    val expanded = LocalConfiguration.current.screenWidthDp >= 840

    LaunchedEffect(Unit) {
        result = container.content.load()
        selectedProfile = container.progress.ensureSelectedProfile()
    }
    LaunchedEffect(shortcutTarget) {
        val shortcutDestination = when (shortcutTarget) {
            "library" -> Destination.SongLibrary
            "coach" -> Destination.SongCoach
            "chords" -> Destination.Library
            else -> null
        }
        val target = shortcutDestination ?: container.settings.settings.first().destination.let { saved ->
            Destination.entries.firstOrNull { it.name == saved }?.takeIf { it != Destination.Dashboard }
        }
        backStack.clear()
        backStack.add(target ?: Destination.Dashboard)
    }

    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_START -> runCatching { container.midi.start() }
                Lifecycle.Event.ON_STOP -> {
                    container.audio.stop()
                    container.midi.stop()
                }
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            container.midi.stop()
        }
    }

    when (val state = result) {
        null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        is ContentLoadResult.Failed -> Box(Modifier.fillMaxSize().padding(32.dp), contentAlignment = Alignment.Center) {
            Text("Chord Hero could not load its offline content.\n\n${state.message}", color = MaterialTheme.colorScheme.error)
        }
        is ContentLoadResult.Ready -> {
            val profile = selectedProfile
            if (profile == null) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            } else {
                val customSongEntities by container.progress.customSongs(profile.id).collectAsState(emptyList())
                val customSongs = remember(customSongEntities) { customSongEntities.mapNotNull { entity -> runCatching { Json.decodeFromString<com.codingmonkey.chordhero.domain.SongDefinition>(entity.songJson) }.getOrNull() } }
                val libraryContent = remember(state.content, customSongs) { state.content.copy(songs = state.content.songs.copy(songs = (state.content.songs.songs + customSongs).distinctBy { it.id })) }
                if (expanded) {
                Row(Modifier.fillMaxSize()) {
                    NavigationRail {
                        workspaceDestinations.forEach { item ->
                            NavigationRailItem(
                                modifier = Modifier.testTag("nav_${item.name}"),
                                selected = selectedWorkspace == item,
                                onClick = { navigate(item) },
                                icon = { Text(item.symbol) },
                                label = { Text(stringResource(item.label)) },
                            )
                        }
                    }
                    NavDisplay(
                        backStack = backStack,
                        onBack = { if (backStack.size > 1) backStack.removeLastOrNull() },
                        modifier = Modifier.weight(1f),
                        entryProvider = { key ->
                            val route = key as Destination
                            NavEntry(key) {
                                Screen(route, libraryContent, profile, container, navigate, { selectedProfile = it }, selectedSongForCoach) { songID, variationID ->
                                    selectedSongForCoach = songID to variationID
                                    navigate(Destination.SongCoach)
                                }
                            }
                        },
                    )
                }
            } else {
                Scaffold(
                    contentWindowInsets = WindowInsets.safeDrawing,
                    bottomBar = {
                        NavigationBar(windowInsets = WindowInsets.navigationBars) {
                            workspaceDestinations.forEach { item ->
                                NavigationBarItem(
                                    modifier = Modifier.testTag("nav_${item.name}"),
                                    selected = selectedWorkspace == item,
                                    onClick = { navigate(item) },
                                    icon = { Text(item.symbol) },
                                    label = { Text(stringResource(item.label), maxLines = 1) },
                                )
                            }
                        }
                    },
                ) { padding ->
                    NavDisplay(
                        backStack = backStack,
                        onBack = { if (backStack.size > 1) backStack.removeLastOrNull() },
                        modifier = Modifier.padding(padding),
                        entryProvider = { key ->
                            val route = key as Destination
                            NavEntry(key) {
                                Screen(route, libraryContent, profile, container, navigate, { selectedProfile = it }, selectedSongForCoach) { songID, variationID ->
                                    selectedSongForCoach = songID to variationID
                                    navigate(Destination.SongCoach)
                                }
                            }
                        },
                    )
                }
                }
            }
        }
    }
}

@Composable
private fun Screen(
    destination: Destination,
    content: ContentBundle,
    profile: StudentProfileEntity,
    container: AppContainer,
    onNavigate: (Destination) -> Unit,
    onProfile: (StudentProfileEntity) -> Unit,
    selectedSongForCoach: Pair<String, String>?,
    onOpenSong: (String, String) -> Unit,
) {
    Box(Modifier.fillMaxSize()) {
        when (destination) {
            Destination.Dashboard -> DashboardScreen(profile.name, onNavigate)
            Destination.Practice, Destination.Songs, Destination.Chords, Destination.Tools -> WorkspaceScreen(destination, onNavigate)
            Destination.Trainer -> TrainerScreen(content, container.audio)
            Destination.RightHand -> RightHandScreen(content, container.audio)
            Destination.SongCoach -> SongCoachScreen(content, container.audio, container.recorder, container.midi, selectedSongForCoach?.first, selectedSongForCoach?.second)
            Destination.SongLibrary -> SongLibraryScreen(content, profile, container, onOpenSong)
            Destination.Library -> LibraryScreen(content, profile, container)
            Destination.Chart -> ChartScreen(content, container)
            Destination.ToolProfiles -> ToolsDetailScreen(ScreenToolsSection.Profiles, content, profile, container, onProfile)
            Destination.ToolPacks -> ToolsDetailScreen(ScreenToolsSection.Packs, content, profile, container, onProfile)
            Destination.ToolTeacher -> ToolsDetailScreen(ScreenToolsSection.Teacher, content, profile, container, onProfile)
            Destination.About -> AboutScreen()
        }
    }
}
