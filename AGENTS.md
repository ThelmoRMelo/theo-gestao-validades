
- Sorteio banners are compressed in the browser to JPEG ≤1200px/~300KB before upload, and share links carry a `v` param from the image filename — WhatsApp drops large og:images and caches previews per URL.
- Eleições: votes go only through RPCs (habilitar_eleitor, sessao_cabine, computar_voto, apurar_eleicao, encerrar_eleicao); eleicao_votos has no voter link, no timestamp and no client access, to keep ballots secret.
- Keep external support in its own Cloud tables and token-validated RPCs, never in the offline-first internal chat tables, to prevent external visitors from inheriting internal access.
- Support operator permissions come only from protected atendimento_operadores keyed by verified auth.uid(); local app IDs and user-editable profiles never grant access.
- Visitor support refreshes use token-scoped RPC polling; private staff broadcasts carry no content, and private profile photos require conversation-token authorization before signing.
- Customer support installability is manifest-only with a separate stable identity and /atendimento/ scope; select its manifest before browser discovery and never put conversation tokens in manifests or persistent browser storage.

- Test offline-first chat rules with Vitest, jsdom and fake-indexeddb; mock the Cloud client so automated tests cannot modify live conversations.

- Chat media use separate private buckets and tables for internal/support scopes; expose only media identifiers in legacy message rows because internal text policies are public.
- Internal media permissions are protected per-conversation memberships keyed by verified Auth IDs, granted by existing authorized support operators; never derive them from local app IDs or legacy chat_participants.
- Media uploads/downloads go through chat-midias Edge Function and token/Auth-validated RPCs, with bounded file validation and temporary signed URLs; keep storage paths, bearer tokens and signed URLs out of public message rows.
- Exclusive support covers use a private banner bucket and operator-validated creation. Public preview endpoints expose only cover fields; shared links keep conversation tokens in fragments and preserve them during navigation.
