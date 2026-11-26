# Known limitations

- **Live integration.** No backend or OpenAPI contract accompanied the brief. All live HTTP/stream mappings remain unverified. The adapter fails closed. SMTP delivery, real sign-in, physical containment, remote pairing, real model inference and Gemini responses require a mapped and authorized backend.
- **Standalone scope.** Preview mode runs a deterministic casebook locally. Device pairing and response changes update fictional records. The laboratory replays a small recorded example. Preview PCAP review validates a bounded capture header; packet decoding and classification require backend analysis.
- **Evaluation evidence.** No model checkpoint, measured accuracy, verified model version, evaluation artifact or inference benchmark was supplied. The interface leaves those fields unavailable.
- **History.** Sample data uses a fixed clock. Browser storage holds preview changes and preview chat history. Keep notes and messages fictional. Connected chat history is in-memory for the current workspace visit.
- **Reports.** Preview PDFs use built-in Helvetica and normalize unsupported characters to a basic Latin character set. Connected downloads use the server's PDF.
- **Backend-specific features.** The starter transport uses cookie authentication. Alternative bearer/session schemes, anti-CSRF tokens, WebSocket subprotocols and provider-specific rate-limit handling require adaptation to your server.
- **Browser coverage.** See TEST_RESULTS.md for the executed Chromium checks and viewport sizes. A physical Windows laptop, Safari, Firefox and assistive-technology combinations require separate verification.
