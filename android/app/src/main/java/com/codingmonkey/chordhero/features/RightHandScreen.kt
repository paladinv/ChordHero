package com.codingmonkey.chordhero.features

import androidx.compose.ui.res.stringResource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.codingmonkey.chordhero.R
import com.codingmonkey.chordhero.domain.ContentBundle
import com.codingmonkey.chordhero.domain.stepIntervalMillis
import com.codingmonkey.chordhero.services.AudioService
import kotlinx.coroutines.delay
import org.json.JSONObject
import android.content.Context
import android.content.SharedPreferences

private data class RightHandLocalProgress(val sessions: Int = 0, val cleanSessions: Int = 0, val cleanStreak: Int = 0, val bestBpm: Int = 0, val totalSeconds: Int = 0)

private const val RIGHT_HAND_PROGRESS_KEY = "chordHero.rightHand.progress.v1"
private const val RIGHT_HAND_PROGRESS_SCHEMA = "chord-hero:right-hand-progress:v1"

private fun readRightHandLocalProgress(preferences: SharedPreferences, exerciseId: String): RightHandLocalProgress {
    return try {
        val root = JSONObject(preferences.getString(RIGHT_HAND_PROGRESS_KEY, "{}") ?: "{}")
        if (root.optString("schema") != RIGHT_HAND_PROGRESS_SCHEMA) return RightHandLocalProgress()
        val item = root.optJSONObject("exercises")?.optJSONObject(exerciseId) ?: return RightHandLocalProgress()
        RightHandLocalProgress(item.optInt("sessions"), item.optInt("cleanSessions"), item.optInt("cleanStreak"), item.optInt("bestBpm"), item.optInt("totalSeconds"))
    } catch (_: Exception) { RightHandLocalProgress() }
}

private fun saveRightHandRating(preferences: SharedPreferences, exerciseId: String, tempo: Int, seconds: Int, clean: Boolean): RightHandLocalProgress {
    val previous = readRightHandLocalProgress(preferences, exerciseId)
    val next = RightHandLocalProgress(previous.sessions + 1, previous.cleanSessions + if (clean) 1 else 0, if (clean) previous.cleanStreak + 1 else 0, maxOf(previous.bestBpm, tempo), previous.totalSeconds + seconds.coerceAtLeast(0))
    try {
        val root = JSONObject(preferences.getString(RIGHT_HAND_PROGRESS_KEY, "{}") ?: "{}")
        val exercises = root.optJSONObject("exercises") ?: JSONObject()
        exercises.put(exerciseId, JSONObject().put("sessions", next.sessions).put("cleanSessions", next.cleanSessions).put("cleanStreak", next.cleanStreak).put("bestBpm", next.bestBpm).put("totalSeconds", next.totalSeconds))
        root.put("schema", RIGHT_HAND_PROGRESS_SCHEMA).put("exercises", exercises)
        preferences.edit().putString(RIGHT_HAND_PROGRESS_KEY, root.toString()).apply()
    } catch (_: Exception) { /* Keep practice usable if local progress storage is full. */ }
    return next
}

@Composable
fun RightHandScreen(content: ContentBundle, audio: AudioService) {
    val context = LocalContext.current
    val preferences = remember(context) { context.getSharedPreferences("chordHero.rightHand.preferences.v1", Context.MODE_PRIVATE) }
    var technique by remember { mutableStateOf(preferences.getString("technique", "strumming") ?: "strumming") }
    var difficulty by remember { mutableStateOf(preferences.getString("difficulty", "beginner") ?: "beginner") }
    val exercises = content.rightHand.exercises.filter { it.technique == technique && it.difficulty == difficulty }
    var selectedId by remember { mutableStateOf(preferences.getString("exercise", exercises.firstOrNull()?.id)) }
    val selectedIndex = exercises.indexOfFirst { it.id == selectedId }.coerceAtLeast(0)
    val exercise = exercises.getOrNull(selectedIndex)
    var tempo by remember(exercise?.id) { mutableFloatStateOf(preferences.getInt("tempo.${exercise?.id}", exercise?.bpm ?: 72).toFloat()) }
    var playing by remember { mutableStateOf(false) }
    var sound by remember { mutableStateOf(preferences.getBoolean("sound", true)) }
    var step by remember(exercise?.id, technique, difficulty) { mutableIntStateOf(0) }
    var roundSeconds by remember { mutableIntStateOf(preferences.getInt("roundSeconds", 60).coerceIn(30, 180)) }
    var remaining by remember { mutableIntStateOf(60) }
    var countIn by remember { mutableIntStateOf(0) }
    var loops by remember { mutableIntStateOf(0) }
    var feedback by remember { mutableStateOf(false) }
    var autoRamp by remember { mutableStateOf(preferences.getBoolean("autoRamp", true)) }
    var localProgress by remember(exercise?.id) { mutableStateOf(readRightHandLocalProgress(preferences, exercise?.id.orEmpty())) }
    val lifecycleOwner = LocalLifecycleOwner.current

    LaunchedEffect(technique, difficulty, selectedId, exercise?.id, tempo, roundSeconds, sound, autoRamp) {
        preferences.edit().putString("technique", technique).putString("difficulty", difficulty).putString("exercise", selectedId).putInt("tempo.${exercise?.id}", tempo.toInt()).putInt("roundSeconds", roundSeconds).putBoolean("sound", sound).putBoolean("autoRamp", autoRamp).apply()
    }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_STOP) playing = false
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    LaunchedEffect(playing, exercise?.id, tempo) {
        if (!playing || exercise == null) return@LaunchedEffect
        feedback = false
        remaining = roundSeconds
        repeat(4) { index ->
            if (!playing) return@LaunchedEffect
            countIn = 4 - index
            if (sound) audio.click(index == 0)
            delay(60_000L / tempo.toInt())
        }
        countIn = 0
        var elapsedMillis = 0L
        while (playing) {
            val token = exercise.pattern[step]
            if (sound && token != "·") audio.click(token.contains("!"))
            val interval = exercise.stepIntervalMillis(tempo.toInt())
            delay(interval)
            elapsedMillis += interval
            step = (step + 1) % exercise.pattern.size
            if (step == 0) loops += 1
            remaining = (roundSeconds - elapsedMillis / 1_000).toInt().coerceAtLeast(0)
            if (elapsedMillis >= roundSeconds * 1_000L) {
                playing = false
                feedback = true
            }
        }
    }

    FeatureList(stringResource(R.string.right_hand_title), stringResource(R.string.right_hand_intro)) {
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                content.rightHand.techniques.forEach { (id, detail) ->
                    FilterChip(
                        selected = technique == id,
                        onClick = {
                            playing = false; technique = id
                            selectedId = content.rightHand.exercises.firstOrNull { it.technique == id && it.difficulty == difficulty }?.id
                            step = 0
                        },
                        label = { Text(stringResource(when (id) {
                            "strumming" -> R.string.strumming
                            "fingerpicking" -> R.string.fingerpicking
                            else -> R.string.plectrum
                        })) },
                    )
                }
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                content.rightHand.difficulties.forEach { (id, detail) ->
                    FilterChip(
                        selected = difficulty == id,
                        onClick = {
                            playing = false; difficulty = id
                            selectedId = content.rightHand.exercises.firstOrNull { it.technique == technique && it.difficulty == id }?.id
                            step = 0
                        },
                        label = { Text(stringResource(when (id) {
                            "beginner" -> R.string.beginner
                            "intermediate" -> R.string.intermediate
                            else -> R.string.expert
                        })) },
                    )
                }
            }
        }
        if (exercise != null) {
            item {
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(exercise.title, style = MaterialTheme.typography.headlineSmall)
                        Text(exercise.focus, style = MaterialTheme.typography.titleMedium)
                        Text(exercise.coaching)
                        Text(if (localProgress.sessions == 0) "No saved self-rating history on this device yet." else "This device · ${localProgress.sessions} rounds · ${localProgress.cleanSessions} clean · ${localProgress.cleanStreak} clean streak · ${localProgress.bestBpm} BPM best · ${localProgress.totalSeconds / 60} min", style = MaterialTheme.typography.bodySmall)
                        Text("${exercise.subdivision} · ${tempo.toInt()} BPM")
                        Text(
                            if (countIn > 0) "${stringResource(R.string.get_ready)}  $countIn" else exercise.pattern.mapIndexed { index, token -> if (index == step) "[$token]" else token }.joinToString("  "),
                            style = MaterialTheme.typography.titleLarge,
                        )
                        Text("${stringResource(R.string.loops)} $loops · ${remaining / 60}:${(remaining % 60).toString().padStart(2, '0')} ${stringResource(R.string.remaining)}")
                    }
                }
            }
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(30 to "30 ${stringResource(R.string.seconds)}", 60 to "1 ${stringResource(R.string.minutes)}", 180 to "3 ${stringResource(R.string.minutes)}").forEach { (seconds, label) ->
                        FilterChip(
                            selected = roundSeconds == seconds,
                            onClick = { playing = false; roundSeconds = seconds; remaining = seconds },
                            label = { Text(label) },
                        )
                    }
                }
                Slider(tempo, { tempo = it }, valueRange = 40f..180f, steps = 139)
                Row {
                    Checkbox(sound, { sound = it })
                    Text(stringResource(R.string.technique_click), modifier = Modifier.align(androidx.compose.ui.Alignment.CenterVertically))
                }
                Row {
                    Checkbox(autoRamp, { autoRamp = it })
                    Text(stringResource(R.string.raise_tempo_after_clean), modifier = Modifier.align(androidx.compose.ui.Alignment.CenterVertically))
                }
            }
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        enabled = selectedIndex > 0,
                        onClick = { playing = false; selectedId = exercises[selectedIndex - 1].id; step = 0 },
                    ) { Text(stringResource(R.string.previous)) }
                    Button(onClick = { playing = !playing }) { Text(stringResource(if (playing) R.string.pause else R.string.play)) }
                    OutlinedButton(
                        enabled = selectedIndex < exercises.lastIndex,
                        onClick = { playing = false; selectedId = exercises[selectedIndex + 1].id; step = 0 },
                    ) { Text(stringResource(R.string.next)) }
                    OutlinedButton(onClick = { tempo = exercise.bpm.toFloat() }) { Text(stringResource(R.string.default_tempo)) }
                }
            }
            if (feedback) {
                item {
                    Card(Modifier.fillMaxWidth()) {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(stringResource(R.string.how_feel), style = MaterialTheme.typography.titleMedium)
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Button(onClick = {
                                    localProgress = saveRightHandRating(preferences, exercise.id, tempo.toInt(), roundSeconds, true)
                                    if (autoRamp) tempo = (tempo + 4).coerceAtMost(180f)
                                    feedback = false; remaining = roundSeconds; step = 0; loops = 0
                                }) { Text(stringResource(R.string.clean)) }
                                OutlinedButton(onClick = { localProgress = saveRightHandRating(preferences, exercise.id, tempo.toInt(), roundSeconds, false); feedback = false; remaining = roundSeconds; step = 0; loops = 0 }) { Text(stringResource(R.string.mistakes)) }
                                OutlinedButton(onClick = {
                                    localProgress = saveRightHandRating(preferences, exercise.id, tempo.toInt(), roundSeconds, false)
                                    tempo = (tempo - 6).coerceAtLeast(40f)
                                    feedback = false; remaining = roundSeconds; step = 0; loops = 0
                                }) { Text(stringResource(R.string.too_fast)) }
                            }
                        }
                    }
                }
            }
            item {
                Text("Pattern key: ↓/↑ down or up · × mute · — rest · P/i/m/a thumb, index, middle, ring · strings 1–6 high to low.")
            }
            items(exercises) { item ->
                OutlinedButton(
                    onClick = { playing = false; selectedId = item.id; step = 0 },
                    modifier = Modifier.fillMaxWidth(),
                ) { Text(item.title) }
            }
        }
    }
}
