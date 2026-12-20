
- Sorteio banners are compressed in the browser to JPEG ≤1200px/~300KB before upload, and share links carry a `v` param from the image filename — WhatsApp drops large og:images and caches previews per URL.
- Eleições: votes go only through RPCs (habilitar_eleitor, sessao_cabine, computar_voto, apurar_eleicao, encerrar_eleicao); eleicao_votos has no voter link, no timestamp and no client access, to keep ballots secret.
- Keep external support in its own Cloud tables and token-validated RPCs, never in the offline-first internal chat tables, to prevent external visitors from inheriting internal access.
- Support operator permissions come only from protected atendimento_operadores keyed by verified auth.uid(); local app IDs and user-editable profiles never grant access.
- Visitor support refreshes use token-scoped RPC polling; private staff broadcasts carry no content, and private profile photos require conversation-token authorization before signing.
- Customer support installability is manifest-only with a separate stable identity and /atendimento/ scope; select its manifest before browser discovery and never put conversation tokens in manifests or persistent browser storage.

- Test offline-first chat rules with Vitest, jsdom and fake-indexeddb; mock the Cloud client so automated tests cannot modify live conversations.
