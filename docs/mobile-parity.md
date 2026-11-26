# Chord Hero mobile parity contract

The native iOS and Android apps consume `shared/content/v1` and preserve the stable identifiers in those files.

| Area | iOS 17+ | Android 15+ |
| --- | --- | --- |
| App shell and accessibility (UC-01–06) | SwiftUI adaptive navigation | Compose adaptive navigation, TalkBack, edge-to-edge |
| Trainer (UC-10–18) | Monotonic cancellable tasks | Coroutines and elapsed realtime deadlines |
| Right-hand studio (UC-20–27) | SwiftUI + generated audio | Compose + AudioTrack synthesis |
| Song Coach (UC-30–37) | SwiftUI + generated audio | Compose + AudioTrack synthesis |
| Song Library (UC-38–49, 70) | SwiftData custom song sheets, section-anchored part lanes, collections, reviewed offline packs, browser links, SwiftUI | Room custom song sheets, section-anchored part lanes, collections, reviewed offline packs, Android intents, Compose |
| Library and study (UC-40–57) | SwiftData/Core MIDI | Room/DataStore/Android MIDI |
| Packs and teacher tools (UC-60–69) | Files/PDF/share/print | Storage Access Framework/PdfDocument/PrintManager/Sharesheet |

The Android implementation lives in `android/`, uses application ID `com.codingmonkey.chordhero`, and supports Android 15/API 35 and newer. Both clients preserve the same review intervals, pack shapes, timer behavior, profile isolation, and PDF card limits.

Parity is accepted by running the same content fixtures, scheduling intervals, import/export samples, and use-case scenarios on both platforms. Web and native clients support chord-aware search, filters, recommendation focus, local collections, section-anchored arrangement part lanes, and the versioned rehearsal-pack envelope. Native search indexes are built from the current catalogue and reused between queries; the 5,000-song web scale guard currently measures index construction and 20 searches well below its six-second ceiling. Native custom song sheets are stored locally (SwiftData/Room), and pack import presents a review step before persistence. Setlists retain repeated ordered entries, target duration, and per-entry variation, capo, tuning, and performance details. Structured rights evidence is retained; commercial source links remain metadata-only and require connectivity. Android applies pack records in one Room transaction; iOS validates the complete pack before saving its SwiftData records. Cross-platform golden-pack checks cover the shared envelope. Platform test execution still requires Xcode/CoreSimulator on macOS and a Java 17 runtime for Android.
