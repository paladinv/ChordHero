import SwiftUI
import Foundation

private struct RightHandLocalProgressEntry: Codable {
    var sessions = 0
    var cleanSessions = 0
    var cleanStreak = 0
    var bestBpm = 0
    var totalSeconds = 0
}

private struct RightHandLocalProgressDocument: Codable {
    var schema = "chord-hero:right-hand-progress:v1"
    var exercises: [String: RightHandLocalProgressEntry] = [:]
}

struct RightHandView: View {
    let content: AppContent
    @EnvironmentObject private var audio: SynthAudioService
    @AppStorage("chordHero.rightHand.technique") private var technique = "strumming"
    @AppStorage("chordHero.rightHand.difficulty") private var difficulty = "beginner"
    @AppStorage("chordHero.rightHand.exercise") private var selectedID = "strum-quarter-downs"
    @AppStorage("chordHero.rightHand.tempo") private var bpm = 72
    @State private var playing = false
    @State private var activeStep = 0
    @AppStorage("chordHero.rightHand.sound") private var sound = true
    @State private var playbackTask: Task<Void, Never>?
    @AppStorage("chordHero.rightHand.roundDuration") private var roundDuration = 60
    @State private var remaining = 60
    @State private var countIn = 0
    @State private var loops = 0
    @State private var feedback = false
    @AppStorage("chordHero.rightHand.autoRamp") private var autoRamp = true
    @AppStorage("chordHero.rightHand.progress.v1") private var progressJSON = ""

    private var exercises: [RightHandExercise] { content.exercises.filter { $0.technique == technique && $0.difficulty == difficulty } }
    private var exercise: RightHandExercise? { exercises.first(where: { $0.id == selectedID }) ?? exercises.first }

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                StudioSectionHeader(title: "Build your groove", subtitle: "Choose a technique, then lock in with the pulse", icon: "waveform.path")
                Picker("Technique", selection: $technique) {
                    ForEach(["strumming", "plectrum", "fingerpicking"], id: \.self) { key in Text(content.techniques[key]?.label ?? key.capitalized).tag(key) }
                }.pickerStyle(.segmented)
                Picker("Difficulty", selection: $difficulty) {
                    ForEach(["beginner", "intermediate", "expert"], id: \.self) { key in Text(content.difficulties[key]?.label ?? key.capitalized).tag(key) }
                }.pickerStyle(.segmented)
                if let exercise {
                    StudioCard {
                        HStack { VStack(alignment: .leading) { StudioEyebrow(text: content.difficulties[difficulty]?.label ?? difficulty); Text(exercise.title).font(.title.bold()); Text(exercise.focus).foregroundStyle(.secondary) }; Spacer(); Text("\(max(0, exercises.firstIndex(of: exercise) ?? 0) + 1) / \(exercises.count)").font(.subheadline.bold().monospacedDigit()).padding(.horizontal, 10).padding(.vertical, 6).background(.quaternary, in: Capsule()) }
                        Text(progressText(for: exercise.id)).font(.caption).foregroundStyle(.secondary).frame(maxWidth: .infinity, alignment: .leading)
                        VStack(spacing: 14) {
                            if countIn > 0 {
                                Text("GET READY").font(.caption.bold()).foregroundStyle(.secondary)
                                Text("\(countIn)").font(.system(size: 72, weight: .black)).foregroundStyle(.orange)
                            } else {
                                Text(stepDescription(exercise.pattern[activeStep]).main).font(.system(size: 72, weight: .black)).foregroundStyle(stepDescription(exercise.pattern[activeStep]).accent ? .orange : .primary)
                                Text(stepDescription(exercise.pattern[activeStep]).detail).foregroundStyle(.secondary)
                            }
                            ScrollView(.horizontal) {
                                HStack { ForEach(Array(exercise.pattern.enumerated()), id: \.offset) { index, step in VStack { Text(countLabel(index, exercise: exercise)).font(.caption.monospaced()); Text(stepDescription(step).main).font(.title2.bold()) }.frame(width: 55, height: 60).background(index == activeStep ? Color.orange.opacity(0.25) : Color.secondary.opacity(0.08), in: RoundedRectangle(cornerRadius: 10)) } }
                            }
                        }.frame(maxWidth: .infinity)
                        Picker("Round", selection: $roundDuration) {
                            Text("30 sec").tag(30)
                            Text("1 min").tag(60)
                            Text("3 min").tag(180)
                        }.pickerStyle(.segmented)
                        HStack {
                            Button(playing ? "Pause" : "Start round") { playing ? pause() : play(exercise) }.buttonStyle(.borderedProminent)
                            Toggle("Sound", isOn: $sound).toggleStyle(.button)
                            Spacer()
                            Text("\(remaining / 60):\(String(format: "%02d", remaining % 60))").font(.headline.monospacedDigit())
                        }
                        VStack { HStack { Text("Tempo"); Spacer(); Text("\(bpm) BPM").bold().monospacedDigit() }; Slider(value: Binding(get: { Double(bpm) }, set: { bpm = Int($0); if playing { play(exercise) } }), in: 40...180, step: 2); Button("Reset to \(exercise.bpm)") { bpm = exercise.bpm; if playing { play(exercise) } }.font(.caption) }
                        Toggle("Raise tempo after a clean round", isOn: $autoRamp).font(.callout)
                        Label(exercise.coaching, systemImage: "info.circle").font(.callout).foregroundStyle(.secondary)
                        if feedback {
                            VStack(alignment: .leading, spacing: 8) {
                                Text("How did it feel?").font(.headline)
                                HStack {
                                    Button("Clean") { rate("clean") }.buttonStyle(.borderedProminent)
                                    Button("A few mistakes") { rate("mistakes") }.buttonStyle(.bordered)
                                    Button("Too fast") { rate("fast") }.buttonStyle(.bordered)
                                }
                            }.padding().background(Color.orange.opacity(0.1), in: RoundedRectangle(cornerRadius: 12))
                        }
                        DisclosureGroup("How to read the pattern") {
                            Text("↓/↑ down or up · × mute · — rest · P/i/m/a thumb, index, middle, ring · strings 1–6 run high to low.")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                        HStack { Button("Previous") { move(-1) }.disabled((exercises.firstIndex(of: exercise) ?? 0) == 0); Spacer(); Button("Next exercise") { move(1) }.disabled((exercises.firstIndex(of: exercise) ?? 0) >= exercises.count - 1) }
                    }
                    StudioCard {
                        StudioSectionHeader(title: "Exercise library", subtitle: "\(exercises.count) drills in this collection", icon: "list.bullet")
                        ForEach(exercises) { item in Button { select(item) } label: { HStack { VStack(alignment: .leading) { Text(item.title).bold(); Text(item.focus).font(.caption).foregroundStyle(.secondary) }; Spacer(); if item.id == exercise.id { Image(systemName: "checkmark.circle.fill").foregroundStyle(.orange) } } }.buttonStyle(.plain).padding(.vertical, 5); Divider() }
                    }
                }
            }.padding(ChordHeroStyle.pagePadding)
        }
        .studioScreenBackground()
        .navigationTitle("Right-Hand Studio")
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: technique) { _, _ in resetFilter() }
        .onChange(of: difficulty) { _, _ in resetFilter() }
        .onDisappear { pause() }
    }

    private func select(_ item: RightHandExercise) { pause(); selectedID = item.id; bpm = item.bpm; activeStep = 0; remaining = roundDuration; feedback = false; loops = 0 }
    private func resetFilter() { if let first = exercises.first { select(first) } }
    private func move(_ delta: Int) { guard let exercise, let index = exercises.firstIndex(of: exercise) else { return }; let next = index + delta; if exercises.indices.contains(next) { select(exercises[next]) } }
    private func pause() { playing = false; countIn = 0; playbackTask?.cancel(); audio.stop() }
    private func play(_ exercise: RightHandExercise) {
        playbackTask?.cancel(); playing = true
        playbackTask = Task { @MainActor in
            feedback = false
            remaining = roundDuration
            countIn = 4
            for beat in stride(from: 4, through: 1, by: -1) {
                guard !Task.isCancelled && playing else { return }
                countIn = beat
                if sound { audio.playClick(accent: beat == 4) }
                try? await Task.sleep(for: .seconds(60.0 / Double(bpm)))
            }
            countIn = 0
            var elapsed = 0.0
            while !Task.isCancelled && playing {
                let step = stepDescription(exercise.pattern[activeStep]); if sound && !step.rest { audio.playClick(accent: step.accent) }
                let interval = 60.0 / Double(bpm) / Double(exercise.subdivisionsPerBeat)
                try? await Task.sleep(for: .seconds(interval))
                guard !Task.isCancelled else { return }
                activeStep = (activeStep + 1) % exercise.pattern.count
                if activeStep == 0 { loops += 1 }
                elapsed += interval
                remaining = max(0, roundDuration - Int(elapsed))
                if elapsed >= Double(roundDuration) {
                    playing = false
                    feedback = true
                    audio.stop()
                }
            }
        }
    }

    private func rate(_ rating: String) {
        persistRating(rating, tempoAtRound: bpm, seconds: roundDuration)
        if rating == "clean", autoRamp { bpm = min(180, bpm + 4) }
        if rating == "fast" { bpm = max(40, bpm - 6) }
        feedback = false
        remaining = roundDuration
        activeStep = 0
        loops = 0
    }

    private func progressDocument() -> RightHandLocalProgressDocument {
        guard let data = progressJSON.data(using: .utf8), let document = try? JSONDecoder().decode(RightHandLocalProgressDocument.self, from: data), document.schema == "chord-hero:right-hand-progress:v1" else { return RightHandLocalProgressDocument() }
        return document
    }

    private func progressText(for exerciseID: String) -> String {
        guard let item = progressDocument().exercises[exerciseID], item.sessions > 0 else { return "No saved self-rating history on this device yet." }
        return "This device · \(item.sessions) rounds · \(item.cleanSessions) clean · \(item.cleanStreak) clean streak · \(item.bestBpm) BPM best · \(item.totalSeconds / 60) min"
    }

    private func persistRating(_ rating: String, tempoAtRound: Int, seconds: Int) {
        var document = progressDocument()
        var item = document.exercises[selectedID] ?? RightHandLocalProgressEntry()
        item.sessions += 1
        item.totalSeconds += max(0, seconds)
        item.bestBpm = max(item.bestBpm, tempoAtRound)
        if rating == "clean" { item.cleanSessions += 1; item.cleanStreak += 1 } else { item.cleanStreak = 0 }
        document.exercises[selectedID] = item
        if let data = try? JSONEncoder().encode(document), let encoded = String(data: data, encoding: .utf8) { progressJSON = encoded }
    }

    private func stepDescription(_ raw: String) -> (main: String, detail: String, accent: Bool, rest: Bool) {
        let accent = raw.hasSuffix("!"); let clean = raw.replacingOccurrences(of: "!", with: "")
        if clean == "·" { return ("—", "rest", accent, true) }
        if clean == "X" { return ("×", "mute", accent, false) }
        if technique == "strumming" { return (clean == "D" ? "↓" : "↑", clean == "D" ? "down" : "up", accent, false) }
        if technique == "plectrum", let string = clean.first { return (clean.hasSuffix("D") ? "↓" : "↑", "string \(string)", accent, false) }
        let strings = clean.filter(\.isNumber).map(String.init).joined(separator: " + ")
        return (String(clean.filter { !$0.isNumber && $0 != "+" }), strings.isEmpty ? "pinch" : "string \(strings)", accent, false)
    }

    private func countLabel(_ index: Int, exercise: RightHandExercise) -> String {
        switch exercise.subdivisionsPerBeat {
        case 2: index.isMultiple(of: 2) ? "\(index / 2 % 4 + 1)" : "&"
        case 3: ["\(index / 3 % 4 + 1)", "trip", "let"][index % 3]
        case 4: ["\(index / 4 % 4 + 1)", "e", "&", "a"][index % 4]
        default: "\(index % 4 + 1)"
        }
    }
}
