-- MKT-108 M5, stage 2b — close the member-data tables to the public key; Pro-only reads.
-- STATUS: NOT APPLIED. DO NOT APPLY until every line of the PRE-FLIGHT below is true.
-- Needs the operator's yes at that time.
--
-- WHAT IT DOES
--   1. Signal Check for a signed-in member, served by a function (Free: 1 per Eastern
--      day, counted on the server by member_signal_check_use; Pro: not limited).
--   2. Removes the "anyone may read" policies from the board, record, result and
--      dataset tables. After this the public key reads none of them.
--   3. Pro-only reads, by policy: results history (Pattern Explorer), pair tables
--      (pair readings), box table. A Free member's token gets no rows from them.
--   4. Boards, matches and the record are reachable by members ONLY through the
--      stage 2a functions (member_boards / member_matches / member_results), which
--      carry the release clock, the 45-day / full-record window and the late-board
--      rule. No member, Free or Pro, reads slate_snapshots, daily_intelligence or
--      adaptive_tracking directly, so no match can be served outside the late-board rule.
--
-- PRE-FLIGHT (each must be true first; none is true on 2026-12-14)
--   [ ] admin-ops and the eleven M1-g functions are deployed, and the Admin app runs
--       with EXPO_PUBLIC_EDGE_FN_ADMIN_KEY=1 (it reads these tables with the public key today).
--   [ ] The reel rig and the brief capture reach the app with the admin key
--       (M5 ruling 7) and their captures were eyeballed once that way.
--   [ ] Every script that reads these tables uses the service key, not the public key
--       (list to be produced by a search of scripts/ before applying).
--   [ ] The member home and the member screens read through the stage 2a functions (stage 3).
--   [ ] No installed native build is in members' hands that reads these tables with the
--       public key, or the operator accepts that it stops showing data.
--   Not affected: edge functions and the engine (service role bypasses these policies);
--   the site build (reads its own views as site_build).
--
-- Nothing here touches the engine, grading or any stored row.

-- ── 1. Signal Check ─────────────────────────────────────────────────────────
-- Returns the rows the Signal Check screen reads today for ONE three-digit entry:
-- the national any-order row, its three pair rows, and today's stored reading if any.
-- It never says whether the entry is on a board.
CREATE FUNCTION public.member_signal_check(p_digits text) RETURNS json
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  v_use  json;
  v_set  text;
  v_keys text[];
  d      text[];
BEGIN
  IF auth.uid() IS NULL OR p_digits !~ '^[0-9]{3}$' THEN RETURN json_build_object('allowed', false, 'left', 0); END IF;
  v_use := public.member_signal_check_use();
  IF NOT (v_use ->> 'allowed')::boolean THEN RETURN v_use; END IF;
  SELECT array_agg(x ORDER BY x) INTO d FROM unnest(string_to_array(p_digits, NULL)) AS x;
  v_set := array_to_string(d, '');
  v_keys := ARRAY[d[1] || d[2], d[2] || d[3], d[1] || d[3]];
  RETURN json_build_object(
    'allowed', true, 'left', v_use -> 'left',
    'box', (SELECT row_to_json(b) FROM (SELECT x.key, x.ds_raw, x.times_drawn, x.draws_since, x.last_seen
              FROM public.datasets_box x
              WHERE x.key = v_set AND x.class_id = 1 AND x.scope = 'allday' AND x.horizon_label = 'H01Y' AND x.deleted_at IS NULL
              LIMIT 1) b),
    'pairs', (SELECT coalesce(json_agg(row_to_json(p)), '[]'::json) FROM (SELECT x.key, x.class_id, x.ds_raw, x.times_drawn
              FROM public.datasets_pair x
              WHERE x.key = ANY (v_keys) AND x.scope = 'allday' AND x.horizon_label = 'H01Y' AND x.deleted_at IS NULL) p),
    'reading', (SELECT row_to_json(r) FROM (SELECT x.signal_box, x.signal_pburst, x.signal_co, x.signal_dgc, x.energy_score
              FROM public.daily_intelligence x
              WHERE x.slate_date = (now() AT TIME ZONE 'America/New_York')::date
                AND replace(replace(replace(x.combo_set, '{', ''), '}', ''), ',', '') = v_set
              LIMIT 1) r));
END;
$$;
REVOKE ALL ON FUNCTION public.member_signal_check(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_signal_check(text) TO authenticated, service_role;

-- ── 2. Close the tables to the public key ───────────────────────────────────
DROP POLICY "snapshots_select_anon"          ON public.slate_snapshots;
DROP POLICY "snapshots_select_public"        ON public.slate_snapshots;
DROP POLICY "tracking_select_public"         ON public.adaptive_tracking;
DROP POLICY "Public read-only intelligence"  ON public.daily_intelligence;
DROP POLICY "intelligence_select_anon"       ON public.daily_intelligence;
DROP POLICY "histories_select_public"        ON public.histories;
DROP POLICY "datasets_pair_select_public"    ON public.datasets_pair;
DROP POLICY "datasets_box_select_public"     ON public.datasets_box;

-- ── 3. Pro-only reads ───────────────────────────────────────────────────────
CREATE POLICY "histories_select_pro"     ON public.histories     FOR SELECT TO authenticated USING (public.is_pro());
CREATE POLICY "datasets_pair_select_pro" ON public.datasets_pair FOR SELECT TO authenticated USING (public.is_pro());
CREATE POLICY "datasets_box_select_pro"  ON public.datasets_box  FOR SELECT TO authenticated USING (public.is_pro());

-- ROLLBACK (restores today's open reads)
--   DROP POLICY "histories_select_pro" ON public.histories;
--   DROP POLICY "datasets_pair_select_pro" ON public.datasets_pair;
--   DROP POLICY "datasets_box_select_pro" ON public.datasets_box;
--   CREATE POLICY "snapshots_select_anon"         ON public.slate_snapshots    FOR SELECT TO anon   USING (true);
--   CREATE POLICY "snapshots_select_public"       ON public.slate_snapshots    FOR SELECT TO public USING (true);
--   CREATE POLICY "tracking_select_public"        ON public.adaptive_tracking  FOR SELECT TO public USING (true);
--   CREATE POLICY "Public read-only intelligence" ON public.daily_intelligence FOR SELECT TO public USING (true);
--   CREATE POLICY "intelligence_select_anon"      ON public.daily_intelligence FOR SELECT TO anon   USING (true);
--   CREATE POLICY "histories_select_public"       ON public.histories          FOR SELECT TO public USING (true);
--   CREATE POLICY "datasets_pair_select_public"   ON public.datasets_pair      FOR SELECT TO public USING (true);
--   CREATE POLICY "datasets_box_select_public"    ON public.datasets_box       FOR SELECT TO public USING (true);
--   DROP FUNCTION public.member_signal_check(text);
