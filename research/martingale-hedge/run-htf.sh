# all IS and OOS grid jobs for TF=h1 then TF=h4; jobs whose output already exists are skipped (resumable)
for tf in h1 h4; do
  J=""; for p in is oos; do for c in BTC ETH SOL BNB XRP ADA DOGE LINK; do [ -f out/grid-$p-$tf-$c.json ] || J="$J $c:$p"; done; done
  [ -n "$J" ] && TF=$tf node queue.js $J >> out/queue-$tf.log 2>&1; echo "$tf finished"
done
for tf in h1 h4; do for p in is oos; do TF=$tf node --max-old-space-size=3000 rank.js $p -$tf > /dev/null || echo "rank $tf $p failed"; done; done
