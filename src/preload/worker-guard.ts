// Runs in every frame of QA worker views before any page script (all frames because the views set
// nodeIntegrationInSubFrames + this preload). WebRTC/STUN and WebTransport can open UDP paths that
// bypass the Chromium proxy and reveal the real public IP, so the constructors are removed.
for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'WebTransport']) {
  try {
    Object.defineProperty(globalThis, name, { value: undefined, writable: false, configurable: false, enumerable: false })
  } catch {
    // Already locked down by the engine.
  }
}
