package com.codingmonkey.chordhero.features

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.ui.res.stringResource
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.codingmonkey.chordhero.R
import com.codingmonkey.chordhero.app.Destination

@Composable
fun DashboardScreen(profileName: String, onNavigate: (Destination) -> Unit) {
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(stringResource(R.string.today), style = MaterialTheme.typography.headlineLarge)
            Text(stringResource(R.string.today_greeting, profileName), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        WorkspaceEntry(
            title = stringResource(R.string.start_practice),
            detail = stringResource(R.string.trainer_description),
            symbol = "♩",
            testTag = "nav_Trainer",
            onClick = { onNavigate(Destination.Trainer) },
        )
        WorkspaceEntry(
            title = stringResource(R.string.practice),
            detail = stringResource(R.string.practice_intro),
            symbol = "↗",
            testTag = "today_Practice",
            onClick = { onNavigate(Destination.Practice) },
        )
        WorkspaceEntry(
            title = stringResource(R.string.songs),
            detail = stringResource(R.string.song_coach_description),
            symbol = "♫",
            testTag = "today_Songs",
            onClick = { onNavigate(Destination.Songs) },
        )
        WorkspaceEntry(
            title = stringResource(R.string.chords),
            detail = stringResource(R.string.library_description),
            symbol = "♬",
            testTag = "today_Chords",
            onClick = { onNavigate(Destination.Chords) },
        )
    }
}
