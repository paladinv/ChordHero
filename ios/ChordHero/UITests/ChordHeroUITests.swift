import XCTest

final class ChordHeroUITests: XCTestCase {
    @MainActor
    func testPrimaryNavigation() {
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.tabBars.buttons["Today"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["Start Trainer"].exists)

        app.tabBars.buttons["Practice"].tap()
        XCTAssertTrue(app.staticTexts["Right Hand"].exists)
        app.buttons.containing(.staticText, identifier: "Trainer").firstMatch.tap()
        XCTAssertTrue(app.navigationBars["Trainer"].waitForExistence(timeout: 3))

        app.tabBars.buttons["Songs"].tap()
        XCTAssertTrue(app.staticTexts["Song Coach"].exists)
        app.buttons.containing(.staticText, identifier: "Song Library").firstMatch.tap()
        XCTAssertTrue(app.navigationBars["Song Library"].waitForExistence(timeout: 3))

        app.tabBars.buttons["Chords"].tap()
        XCTAssertTrue(app.staticTexts["Chord Chart"].exists)
        app.buttons.containing(.staticText, identifier: "Chord Library").firstMatch.tap()
        XCTAssertTrue(app.staticTexts["ChordLibraryScreen"].waitForExistence(timeout: 3))

        app.tabBars.buttons["Tools"].tap()
        XCTAssertTrue(app.staticTexts["Profiles & Language"].exists)
        app.buttons.containing(.staticText, identifier: "Profiles & Language").firstMatch.tap()
        XCTAssertTrue(app.navigationBars["Profiles & Language"].waitForExistence(timeout: 3))
        app.tabBars.buttons["Tools"].tap()
        app.buttons.containing(.staticText, identifier: "About Chord Hero").firstMatch.tap()
        XCTAssertTrue(app.navigationBars["About"].waitForExistence(timeout: 3))
    }
}
