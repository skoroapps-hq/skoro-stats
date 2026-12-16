// swift-tools-version: 5.9
import PackageDescription

// SwiftPM needs this file at the root of the repository; the code is in ios/.
let package = Package(
    name: "SkoroStats",
    platforms: [.iOS(.v16), .macOS(.v13)],
    products: [.library(name: "SkoroStats", targets: ["SkoroStats"])],
    targets: [
        // The privacy manifest Apple asks SDKs for: no tracking, usage data not linked to anyone.
        .target(name: "SkoroStats", path: "ios/Sources/SkoroStats", resources: [.copy("PrivacyInfo.xcprivacy")]),
        .testTarget(name: "SkoroStatsTests", dependencies: ["SkoroStats"], path: "ios/Tests/SkoroStatsTests"),
    ]
)
