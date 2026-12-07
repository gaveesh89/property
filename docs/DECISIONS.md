# Decisions

## Phase 1

- Keep missing founder inputs in PENDING_DETAILS.md through the build, as requested. Privacy, terms and contact show a draft label. Neither registration path collects information in this phase.
- Keep the two landing links equally prominent and give each an informational destination until its registration phase. Use the approved copy, a text-only wordmark and system light/dark preference.
- Bundle licensed Latin font files locally with next/font. Rendering and building need no external font service.
- Keep all Phase 1 pages unindexed. A hosted preview also needs authenticated deployment protection. Use the existing repository for review and hold deployment until the hosting project and its protection can be confirmed.
- Phase 1 has no API, database, session or email sender. Test the visible role paths and absence of data collection now. Add the corresponding privacy acceptance cases as each later capability is introduced.
