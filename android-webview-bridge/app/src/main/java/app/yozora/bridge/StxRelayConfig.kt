package app.yozora.bridge

/**
 * STX receiver endpoint shared with the active Lab preview deployment.
 * Keep this in sync with the deployed Pages branch that creates pairing keys.
 */
internal object StxRelayConfig {
    const val RELAY_BASE = "https://feat-stx-probe-connectivity.yozora-engine-pr-preview.pages.dev/api/stx-probe/"
}
