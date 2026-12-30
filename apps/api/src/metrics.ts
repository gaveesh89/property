// The denominator includes people who only supplied a postcode. The headline
// numerator counts distinct, resolved dwellings, never candidate pairs.
export const demand = `
(SELECT count(DISTINCT dwelling) FROM monitored) homes,
(SELECT count(*) FROM monitored WHERE dwelling IS NULL) unclear,
(SELECT count(*) FROM monitored) checking,
(SELECT count(DISTINCT i.contact_id) FROM renter_interests i JOIN active_contacts c ON c.id=i.contact_id WHERE route='buy_current' OR current_or_other IN ('current','either')) current_renters,
(SELECT count(*) FROM help_enquiries h JOIN active_contacts c ON c.id=h.contact_id WHERE NOT EXISTS(SELECT 1 FROM renter_interests i WHERE i.contact_id=h.contact_id)) help_only,
(SELECT count(*) FROM follow_ups f JOIN active_contacts c ON c.id=f.contact_id WHERE purpose='approach_landlord' AND completed_at IS NULL) approaches,
(SELECT count(*) FROM live_notices WHERE response='question' AND answered IS NULL) questions,
(SELECT count(DISTINCT t.dwelling) FROM review_context t JOIN registration_sources s ON s.contact_id=t.landlord_id AND s.role='landlord' AND s.source='independent' WHERE t.compatible=1 AND t.exact_home=1) independent,
(SELECT count(DISTINCT session_key) FROM comparison_pending p JOIN pending_renters r ON r.token_hash=p.proof_hash WHERE p.expires>unixepoch() AND NOT EXISTS(SELECT 1 FROM comparison_conversions v WHERE v.session_key=p.session_key)) pending,
(SELECT count(*) FROM monitoring_periods WHERE decision<>'stop' AND expires<=unixepoch() AND ends=expires AND (next_event IS NULL OR next_event>expires)) pauses,
(SELECT count(*) FROM monitoring_periods WHERE decision='stop') withdrawals,
(SELECT count(*) FROM monitoring_periods WHERE decision<>'stop' AND (previous='stop' OR recorded_at>=last_expiry)) reactivations,`;

export const activity = [
  `SELECT 'Comparison sessions' category,event label,total FROM comparison_counts`,
  `SELECT 'Current home entry' category,coalesce(p.entry,'unknown') label,count(*) total FROM renter_interests i JOIN active_contacts c ON c.id=i.contact_id LEFT JOIN purchase_preferences p ON p.contact_id=i.contact_id WHERE i.route='buy_current' GROUP BY 2`,
  `SELECT 'Compatible homes by owner source' category,coalesce(s.source,'unknown') label,count(DISTINCT t.dwelling) total FROM review_context t LEFT JOIN registration_sources s ON s.contact_id=t.landlord_id AND s.role='landlord' WHERE t.compatible=1 AND t.exact_home=1 GROUP BY 2`,
  ...['conditions', 'support'].map(
    (
      field
    ) => `WITH answers AS (SELECT p.${field} choices FROM purchase_preferences p JOIN active_contacts c ON c.id=p.contact_id WHERE json_array_length(p.${field})>0)
 SELECT '${field}' category,j.value label,count(*) total,(SELECT count(*) FROM answers) denominator FROM answers,json_each(choices) j GROUP BY j.value`
  ),
  ...[6, 12].map(
    (
      months
    ) => `WITH cohort AS (SELECT home,min(recorded_at) first_at,unixepoch(min(recorded_at),'unixepoch','+${months} months') milestone FROM monitoring_periods WHERE decision<>'stop' GROUP BY home)
 SELECT 'Active after ${months} months' category,strftime('%Y-%m',first_at,'unixepoch') label,
 sum(EXISTS(SELECT 1 FROM monitoring_periods p WHERE p.home=c.home AND decision<>'stop' AND p.recorded_at<=milestone AND p.ends>milestone)) total,count(*) denominator
 FROM cohort c WHERE milestone<=unixepoch() GROUP BY 2`
  ),
];
