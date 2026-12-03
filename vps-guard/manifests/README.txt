These are drift-check manifests (lucidio.json, icore.json, tcore.json): the expected file list and hashes of each bot.
Build them with make-manifests.cmd / make-manifests.sh from a clone of the GitHub repo, then copy to /opt/vps-guard/manifests/.
Rebuild and re-copy them after EVERY bot update pushed to GitHub, otherwise the drift check reports the new code as drift.
They hold only file names and hashes (no secrets, no file contents).
The *.json files are git-ignored on purpose; only this README and .gitignore are tracked.
