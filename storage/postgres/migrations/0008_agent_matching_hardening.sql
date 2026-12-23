-- 0008_agent_matching_hardening.sql
-- Hardening migration addressing independent QA & security audit findings:
-- 1. Enforce currency = 'USD' & anti-demo ID checks across all listing views.
-- 2. Extend v_record_pairs so accepted Agent-matched deals (both business and
--    fractional unit offers) can use the seller disclosure workflow (ask-records).
-- 3. Add DB trigger trg_agent_mandates_invalidate_matches to cancel open deals
--    and revoke contact access automatically when an agent mandate is closed.

CREATE OR REPLACE VIEW v_active_eligible_listings AS
SELECT
  s.id AS listing_id,
  COALESCE(s.seller_user_id, c.user_id) AS seller_user_id,
  s.kind,
  s.right_type,
  s.domain,
  s.name,
  s.sector,
  s.description,
  s.mrr_cents,
  s.asking_cents,
  s.margin_bps,
  s.available_units,
  s.unit_price_cents,
  s.currency,
  s.expires_at,
  s.seller_authorized,
  s.listing_status,
  s.active,
  s.created_at,
  s.updated_at
FROM sale_listings s
LEFT JOIN account_claims c ON c.guest_id = s.legacy_owner_key
WHERE s.active = TRUE
  AND s.listing_status = 'active'
  AND s.currency = 'USD'
  AND s.is_demo = FALSE
  AND s.id !~* '^(demo|sample|test)-'
  AND COALESCE(s.seller_user_id, c.user_id) IS NOT NULL
  AND (s.expires_at IS NULL OR s.expires_at > NOW());

CREATE OR REPLACE VIEW v_eligible_business_listings AS
SELECT
  s.id AS listing_id,
  s.name,
  s.sector,
  s.asking_cents,
  s.mrr_cents,
  s.active,
  COALESCE(s.seller_user_id, c.user_id) AS seller_user_id
FROM sale_listings s
LEFT JOIN account_claims c ON c.guest_id = s.legacy_owner_key
WHERE s.kind = 'business'
  AND s.currency = 'USD'
  AND s.is_demo = FALSE
  AND s.id !~* '^(demo|sample|test)-'
  AND (s.expires_at IS NULL OR s.expires_at > NOW())
  AND COALESCE(s.seller_user_id, c.user_id) IS NOT NULL;

-- Support both legacy buyer_demand introductions and Agent auto-matched deals
-- in v_record_pairs so accepted bilateral pairs can request & share statements.
CREATE OR REPLACE VIEW v_record_pairs AS
SELECT
  m.id AS match_id,
  m.deal_id,
  m.deal_no,
  c.buyer_user_id,
  c.seller_user_id
FROM deal_matches m
JOIN v_business_sale_candidates c
  ON c.demand_id = m.buyer_demand_id AND c.listing_id = m.sale_listing_id
WHERE m.status = 'accepted'
  AND m.buyer_demand_id IS NOT NULL
  AND c.buyer_user_id <> c.seller_user_id
  AND c.asking_cents = m.snapshot_asking_cents
  AND c.mrr_cents = m.snapshot_mrr_cents
UNION ALL
SELECT
  m.id AS match_id,
  m.deal_id,
  m.deal_no,
  am.buyer_user_id,
  s.seller_user_id
FROM deal_matches m
JOIN agent_match_mandates am ON am.id = m.agent_mandate_id
JOIN v_active_eligible_listings s ON s.listing_id = m.sale_listing_id
WHERE m.status = 'accepted'
  AND m.agent_mandate_id IS NOT NULL
  AND am.status = 'active'
  AND am.buyer_user_id <> s.seller_user_id
  AND s.asking_cents = m.snapshot_asking_cents
  AND s.mrr_cents = m.snapshot_mrr_cents
  AND s.available_units IS NOT DISTINCT FROM m.snapshot_available_units
  AND s.unit_price_cents IS NOT DISTINCT FROM m.snapshot_unit_price_cents
  AND s.expires_at IS NOT DISTINCT FROM m.snapshot_expires_at;

-- Automatically cancel open matches/deals/disclosures when an Agent mandate closes.
CREATE OR REPLACE FUNCTION fn_invalidate_on_agent_mandate_close()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  rec RECORD;
BEGIN
  IF OLD.status <> 'closed' AND NEW.status = 'closed' THEN
    UPDATE agent_match_hits
       SET match_status = 'stale', updated_at = NOW()
     WHERE mandate_id = OLD.id
       AND match_status IN ('qualified', 'pending_verification', 'promoted');

    FOR rec IN
      UPDATE deal_matches
         SET status = 'cancelled', seller_contact_email = NULL, updated_at = NOW()
       WHERE agent_mandate_id = OLD.id AND status IN ('requested', 'accepted')
       RETURNING id, deal_id, deal_no
    LOOP
      UPDATE deals
         SET status = 'cancelled', closed_at = COALESCE(closed_at, NOW()), updated_at = NOW()
       WHERE id = rec.deal_id AND status NOT IN ('declined', 'cancelled', 'revoked', 'settled');

      UPDATE seller_disclosures
         SET status = 'revoked', statement_json = NULL, ended_at = NOW()
       WHERE match_id = rec.id AND status IN ('requested', 'shared');

      INSERT INTO audit_events(
        event_id, deal_id, deal_no, entity_type, entity_id, action,
        from_status, to_status, actor_user_id, actor_role, reason, metadata_json
      ) VALUES (
        'evt_trig_mnd_' || md5(rec.id || ':' || clock_timestamp()::text || ':' || random()::text),
        rec.deal_id, rec.deal_no, 'deal_match', rec.id, 'auto_cancel_mandate_closed',
        'open', 'cancelled', NEW.buyer_user_id, 'system',
        'Agent matching mandate closed; prior consent invalidated.',
        jsonb_build_object('mandate_id', OLD.id)
      );
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_agent_mandates_invalidate_matches ON agent_match_mandates;
CREATE TRIGGER trg_agent_mandates_invalidate_matches
  AFTER UPDATE OF status ON agent_match_mandates
  FOR EACH ROW EXECUTE FUNCTION fn_invalidate_on_agent_mandate_close();
