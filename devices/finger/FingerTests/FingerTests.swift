import ObjectiveC
import XCTest

/// A finger without a brain: it reads /tmp/finger/1.json, 2.json, … one by one, does what is asked in Safari with
/// real touches, and answers in 1.done, 2.done, …
final class FingerTests: XCTestCase {
    /// The test tool waits until nothing on the screen moves. The game always moves.
    private func doNotWaitForStandstill() {
        guard let process: AnyClass = NSClassFromString("XCUIApplicationProcess") else { return }
        let two: @convention(block) (AnyObject, Bool, Bool) -> Void = { _, _, _ in }
        if let method = class_getInstanceMethod(process, NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:isPreEvent:")) {
            print("does not wait (before and after)")
            method_setImplementation(method, imp_implementationWithBlock(two))
        }
        let one: @convention(block) (AnyObject, Bool) -> Void = { _, _ in }
        if let method = class_getInstanceMethod(process, NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:")) {
            print("does not wait")
            method_setImplementation(method, imp_implementationWithBlock(one))
        }
    }

    @MainActor
    private func names(_ element: XCUIElementSnapshot, _ list: inout [String]) {
        let value = element.value.map { " = \($0)" } ?? ""
        if !element.label.isEmpty || !value.isEmpty {
            list.append("\(element.elementType.rawValue) \(element.label)\(value)\(element.isEnabled ? "" : " (off)")")
        }
        for child in element.children { names(child, &list) }
    }

    @MainActor
    func testFinger() throws {
        continueAfterFailure = true
        doNotWaitForStandstill()
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        let folder = URL(fileURLWithPath: "/tmp/finger")
        let end = Date().addingTimeInterval(600)
        var turn = 0
        try "ready".write(to: folder.appendingPathComponent("ready"), atomically: true, encoding: .utf8)
        while Date() < end {
            turn += 1
            let order = folder.appendingPathComponent("\(turn).json")
            while !FileManager.default.fileExists(atPath: order.path) && Date() < end { usleep(10_000) }
            guard let data = try? Data(contentsOf: order),
                  let asked = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
                  let what = asked["do"] as? String else { break }
            func number(_ key: String) -> Double { (asked[key] as? NSNumber)?.doubleValue ?? 0 }
            func point(_ x: String, _ y: String) -> XCUICoordinate {
                safari.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0)).withOffset(CGVector(dx: number(x), dy: number(y)))
            }
            let began = Date()
            var answer: [String: Any] = [:]
            switch what {
            case "open":
                XCUIDevice.shared.system.open(URL(string: asked["url"] as? String ?? "")!)
                answer["front"] = safari.wait(for: .runningForeground, timeout: 40)
            case "tap":
                point("x", "y").tap()
            case "fast":
                answer["good"] = FingerTaps(CGPoint(x: number("x"), y: number("y")), Int(number("n")), number("every"), 0.05)
            case "where":
                let button = safari.webViews.firstMatch.buttons[asked["name"] as? String ?? ""]
                answer["there"] = button.exists
                if button.exists {
                    let f = button.frame
                    answer["frame"] = [Double(f.minX), Double(f.minY), Double(f.maxX), Double(f.maxY)]
                    answer["reachable"] = button.isHittable
                    if asked["tap"] as? Bool == true { button.tap() }
                }
            case "taps":
                for _ in 0..<Int(number("n")) { point("x", "y").tap() }
            case "double":
                point("x", "y").doubleTap()
            case "hold":
                point("x", "y").press(forDuration: number("s"))
            case "drag":
                point("x", "y").press(forDuration: 0.1, thenDragTo: point("x2", "y2"), withVelocity: .default, thenHoldForDuration: 0.1)
            case "type":
                safari.typeText(asked["text"] as? String ?? "")
            case "keyboard":
                let keyboard = safari.keyboards.firstMatch
                answer["there"] = keyboard.waitForExistence(timeout: 6)
                if keyboard.exists {
                    let f = keyboard.frame
                    answer["frame"] = [Double(f.minX), Double(f.minY), Double(f.maxX), Double(f.maxY)]
                }
            case "names":
                var list: [String] = []
                if let page = try? safari.webViews.firstMatch.snapshot() { names(page, &list) }
                answer["names"] = list
            case "end":
                try "{}".write(to: folder.appendingPathComponent("\(turn).done"), atomically: true, encoding: .utf8)
                return
            default:
                break
            }
            answer["ms"] = Int(Date().timeIntervalSince(began) * 1000)
            let text = try JSONSerialization.data(withJSONObject: answer)
            try text.write(to: folder.appendingPathComponent("\(turn).done"), options: .atomic)
        }
    }
}
