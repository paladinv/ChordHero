package com.codingmonkey.chordhero

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import com.codingmonkey.chordhero.app.MainActivity
import org.junit.Rule
import org.junit.Test

class PrimaryNavigationTest {
    @get:Rule
    val rule = createAndroidComposeRule<MainActivity>()

    @Test
    fun launchAndOpenPrimaryDestinations() {
        rule.onNodeWithTag("nav_Dashboard").performClick()
        rule.onNodeWithText("Today").assertIsDisplayed()
        listOf("Dashboard", "Practice", "Songs", "Chords", "Tools").forEach { destination ->
            rule.onNodeWithTag("nav_$destination").assertIsDisplayed()
        }

        rule.onNodeWithTag("nav_Practice").performClick()
        rule.onNodeWithTag("nav_Trainer").performClick()
        rule.onNodeWithText("Timed Chord Trainer").assertIsDisplayed()
        rule.onNodeWithTag("nav_Practice").performClick()
        rule.onNodeWithTag("nav_RightHand").performClick()
        rule.onNodeWithText("Right-Hand Studio").assertIsDisplayed()

        rule.onNodeWithTag("nav_Songs").performClick()
        rule.onNodeWithTag("nav_SongLibrary").performClick()
        rule.onNodeWithText("Song Library").assertIsDisplayed()
        rule.onNodeWithTag("nav_Songs").performClick()
        rule.onNodeWithTag("nav_SongCoach").performClick()
        rule.onNodeWithText("Song Coach").assertIsDisplayed()

        rule.onNodeWithTag("nav_Chords").performClick()
        rule.onNodeWithTag("nav_Library").performClick()
        rule.onNodeWithText("Chord Library").assertIsDisplayed()
        rule.onNodeWithTag("nav_Chords").performClick()
        rule.onNodeWithTag("nav_Chart").performClick()
        rule.onNodeWithText("Chord Chart").assertIsDisplayed()

        rule.onNodeWithTag("nav_Tools").performClick()
        rule.onNodeWithTag("nav_ToolProfiles").performClick()
        rule.onNodeWithText("Profiles").assertIsDisplayed()
        rule.onNodeWithTag("nav_Tools").performClick()
        rule.onNodeWithTag("nav_ToolPacks").performClick()
        rule.onNodeWithText("Built-in packs").assertIsDisplayed()
        rule.onNodeWithTag("nav_Tools").performClick()
        rule.onNodeWithTag("nav_ToolTeacher").performClick()
        rule.onNodeWithText("Teacher sheet").assertIsDisplayed()
    }
}
