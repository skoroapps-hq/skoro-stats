import StoreKit

/// Which App Store the running copy of the app buys from.
///
/// `sandbox` covers TestFlight and builds run from Xcode: their purchases are tests, so
/// `purchase` and `restore` events from them are dropped. `unknown` (StoreKit couldn't say)
/// counts as the real store, so a real purchase is never lost.
public enum StatsStoreEnvironment: Sendable, Equatable {
    case production, sandbox, unknown

    /// From the app's App Store transaction (StoreKit 2). It asks no one to sign in.
    public static func current() async -> StatsStoreEnvironment {
        guard let transaction = try? await AppTransaction.shared else { return .unknown }
        switch transaction.unsafePayloadValue.environment {
        case .production: return .production
        case .sandbox, .xcode: return .sandbox
        default: return .unknown
        }
    }
}
