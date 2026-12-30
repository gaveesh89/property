# Founder launch review

The build is ready for synthetic review. Record the reviewer, date, commit and evidence beside each item. Open items remain launch gates.

| Review | Evidence required before live use |
| --- | --- |
| Code and access | Review each phase PR and its checks, verify the repository is private, identify the release owner and limit write access. Use the agreed manual merge review on the current plan. |
| Accessibility | Try the renter and landlord journeys on a phone and by keyboard. Check focus, error recovery, zoom and screen reader announcements. Review the light and dark automated results at 375px and 1280px. |
| Role privacy | Register synthetic renter and landlord interests at one address. Verify role-specific responses, invitation pages and landlord permission previews. Confirm the landlord preview does not name the renter. Check consent revocation, withdrawal, deletion and restricted CSV export. |
| Data handling | Approve the retention and consent schedule, implement and rehearse the approved inactivity workflow, test backup expiry and recovery after a deletion. Assign the privacy and incident owners. |
| Public wording | Approve the operator identity, contact details, legal and fee wording, London boundary, usable terms and launch copy. Complete the [founder input list](PENDING_DETAILS.md). |
| Hosting and mail | Verify protected preview access, independent hostnames, secrets, EU databases and widgets. After explicit approval, test a reply-capable sender with approved Gmail and Outlook recipients. Record delivery and replies. |
| Recovery | Record the backup bookmark and application versions. Rehearse a rollback and restoration with synthetic records. Verify the incident contact and deletion process in the [runbook](RUNBOOK.md). |
| Go-live | Review the changes needed to replace synthetic-only restrictions. Record explicit approvals for the chosen release, production migration, DNS and live mail. Keep the pilot in Simulation. Live introductions stay unavailable until separately approved after legal review. |

Record the founder’s go or hold decision and any unresolved items. A green build alone does not open live collection.
