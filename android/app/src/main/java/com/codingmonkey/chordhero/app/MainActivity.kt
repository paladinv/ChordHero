package com.codingmonkey.chordhero.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.core.view.WindowCompat
import com.codingmonkey.chordhero.data.AppSettings
import com.codingmonkey.chordhero.designsystem.ChordHeroTheme

class MainActivity : ComponentActivity() {
    private val shortcutTarget = mutableStateOf<String?>(null)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        shortcutTarget.value = intent?.data?.getQueryParameter("target")
        enableEdgeToEdge()
        val container = (application as ChordHeroApplication).container
        setContent {
            val settings by container.settings.settings.collectAsState(initial = AppSettings())
            val isDark = when (settings.appearance) {
                "dark" -> true
                "light" -> false
                else -> isSystemInDarkTheme()
            }
            SideEffect {
                val bars = WindowCompat.getInsetsController(window, window.decorView)
                bars.isAppearanceLightStatusBars = !isDark
                bars.isAppearanceLightNavigationBars = !isDark
            }
            ChordHeroTheme(appearance = settings.appearance) {
                ChordHeroRoot(container, shortcutTarget.value)
            }
        }
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        shortcutTarget.value = intent.data?.getQueryParameter("target")
    }

    override fun onStop() {
        super.onStop()
        (application as ChordHeroApplication).container.audio.stop()
    }
}
