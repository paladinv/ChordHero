import SwiftUI

struct PracticeDashboard: View {
    let content: AppContent

    var body: some View {
        ScrollView {
            WorkspaceList(title: "Practice", subtitle: "Choose a focused way to work on your technique.") {
                NavigationLink { TrainerView(content: content) } label: {
                    WorkspaceLinkRow(title: "Trainer", detail: "Timed chord-change rounds", symbol: "timer", identifier: "Trainer")
                }
                Divider().padding(.leading, 58)
                NavigationLink { RightHandView(content: content) } label: {
                    WorkspaceLinkRow(title: "Right Hand", detail: "Strumming and picking practice", symbol: "waveform.path")
                }
            }
        }
        .studioScreenBackground()
        .navigationTitle("Practice")
        .navigationBarTitleDisplayMode(.inline)
    }
}
