// Runs the kitchen Worker's every-minute schedule on the local server, as if
// it were `ahead` minutes from now: a bill's 10 minutes to undo then pass at once.
export async function runSchedule(api, ahead = 0) {
  const r = await fetch(`${api}/cdn-cgi/local/explorer/api/local/scheduled?worker=cookpool-kitchen-worker`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ cron: "* * * * *", scheduled_time: Date.now() + ahead * 60_000 }),
  });
  if (!r.ok) throw new Error(`the schedule did not run (${r.status})`);
}
