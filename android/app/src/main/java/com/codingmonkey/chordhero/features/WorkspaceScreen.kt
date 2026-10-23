package com.codingmonkey.chordhero.features

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.codingmonkey.chordhero.R
import com.codingmonkey.chordhero.app.Destination

@Composable
fun WorkspaceScreen(destination: Destination, onNavigate: (Destination) -> Unit) {
    val title = when (destination) {
        Destination.Practice -> stringResource(R.string.practice)
        Destination.Songs -> stringResource(R.string.songs)
        Destination.Chords -> stringResource(R.string.chords)
        else -> stringResource(R.string.tools)
    }
    val subtitle = when (destination) {
        Destination.Practice -> stringResource(R.string.practice_workspace_intro)
        Destination.Songs -> stringResource(R.string.songs_workspace_intro)
        Destination.Chords -> stringResource(R.string.chords_workspace_intro)
        else -> stringResource(R.string.tools_workspace_intro)
    }

    FeatureList(title, subtitle) {
        when (destination) {
            Destination.Practice -> {
                workspaceItem(R.string.trainer, R.string.trainer_description, "♩", "nav_Trainer", Destination.Trainer, onNavigate)
                workspaceItem(R.string.right_hand, R.string.right_hand_description, "↕", "nav_RightHand", Destination.RightHand, onNavigate)
            }
            Destination.Songs -> {
                workspaceItem(R.string.song_library, R.string.song_library_title, "♪", "nav_SongLibrary", Destination.SongLibrary, onNavigate)
                workspaceItem(R.string.song_coach, R.string.song_coach_description, "▶", "nav_SongCoach", Destination.SongCoach, onNavigate)
            }
            Destination.Chords -> {
                workspaceItem(R.string.library, R.string.library_description, "♬", "nav_Library", Destination.Library, onNavigate)
                workspaceItem(R.string.chord_chart, R.string.chord_chart_description, "▦", "nav_Chart", Destination.Chart, onNavigate)
            }
            Destination.Tools -> {
                workspaceItem(R.string.profiles_language, R.string.profiles_language_description, "◉", "nav_ToolProfiles", Destination.ToolProfiles, onNavigate)
                workspaceItem(R.string.practice_packs, R.string.practice_packs_description, "▤", "nav_ToolPacks", Destination.ToolPacks, onNavigate)
                workspaceItem(R.string.teacher_tools, R.string.teacher_tools_description, "♧", "nav_ToolTeacher", Destination.ToolTeacher, onNavigate)
                workspaceItem(R.string.about, R.string.about_description, "ⓘ", "nav_About", Destination.About, onNavigate)
            }
            else -> Unit
        }
    }
}

private fun LazyListScope.workspaceItem(
    title: Int,
    description: Int,
    symbol: String,
    testTag: String,
    destination: Destination,
    onNavigate: (Destination) -> Unit,
) {
    item {
        WorkspaceEntry(
            title = stringResource(title),
            detail = stringResource(description),
            symbol = symbol,
            testTag = testTag,
            onClick = { onNavigate(destination) },
        )
    }
}

@Composable
fun WorkspaceEntry(
    title: String,
    detail: String,
    symbol: String,
    testTag: String,
    onClick: () -> Unit,
) {
    Card(
        Modifier.fillMaxWidth().testTag(testTag).clickable(role = Role.Button, onClick = onClick),
    ) {
        Row(Modifier.padding(horizontal = 16.dp, vertical = 14.dp), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            Text(symbol, style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.primary)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(title, style = MaterialTheme.typography.titleMedium)
                Text(detail, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}
