-- Read-only. The live bots' real entries and exits from the dashboard, as the CSV that `node bot-tester/run.js verify` reads.
-- Run in the Supabase SQL editor and save the one result cell as bot-tester/data/live/live-trades.csv (that folder is not committed).
select string_agg(concat_ws(',', coalesce(data->>'bot','bbcore'), type, replace(symbol,'_USDT',''), case side when 'LONG' then '1' else '-1' end,
         (ts_ms/1000)::bigint, coalesce(((data->>'signal_candle_open_ms')::bigint/1000)::text,''), coalesce(data->>'entry',''), coalesce(data->>'sl',''),
         coalesce(data->>'contracts',''), coalesce(data->>'qty',''), coalesce(left(data->>'risk_pct',8),''), coalesce(data->>'exit',''),
         coalesce(data->>'reason',''), coalesce(left(data->>'r',7),''), coalesce(data->>'trade_id','')), E'\n' order by ts_ms) as csv
from public.bot_events
where mode = 'live' and type in ('entry','exit') and coalesce(data->>'bot','bbcore') in ('bbcore','icore','tcore')
  and ts_ms > (extract(epoch from timestamp '2026-10-20') * 1000)::bigint;
