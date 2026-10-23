package com.codingmonkey.chordhero.designsystem

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val LightColors = lightColorScheme(
    primary = Color(0xFF8A3D18),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFFFDCC9),
    secondary = Color(0xFF3E5F90),
    tertiary = Color(0xFF6D5E0F),
    background = Color(0xFFFFF8F4),
    surface = Color(0xFFFFF8F4),
)

private val DarkColors = darkColorScheme(
    primary = Color(0xFF83D2C0),
    onPrimary = Color(0xFF08251F),
    primaryContainer = Color(0xFF1C493F),
    onPrimaryContainer = Color(0xFFD2F4EB),
    secondary = Color(0xFFB4CDBE),
    tertiary = Color(0xFFF1C16C),
    background = Color(0xFF101817),
    surface = Color(0xFF182321),
    surfaceVariant = Color(0xFF273632),
    onSurface = Color(0xFFEDF4F1),
    onSurfaceVariant = Color(0xFFB0BFBA),
    outline = Color(0xFF52635D),
)

@Composable
fun ChordHeroTheme(appearance: String = "system", content: @Composable () -> Unit) {
    val colorScheme = when (appearance) {
        "dark" -> DarkColors
        "light" -> LightColors
        else -> if (isSystemInDarkTheme()) DarkColors else LightColors
    }
    MaterialTheme(
        colorScheme = colorScheme,
        content = content,
    )
}
