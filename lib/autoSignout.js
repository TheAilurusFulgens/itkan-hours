// What happens to a student who leaves without a mentor signing them out.
//
// Every night a scheduled job (app/api/cron/auto-signout) finds every session that is
// still open and closes it. This function decides the sign-out time it gets, which
// decides how many hours the forgetful student is credited for.
//
// Cheesy Hours used `now - 2 hours`. Because their job ran late at night, that
// usually still credited the whole evening, minus a 2-hour penalty. It had a bug,
// though: a session that started less than 2 hours before the job ran ended up with
// a sign-out time *before* its sign-in time, which counted as negative hours.
//
// Every auto sign-out is also flagged in "Needs review" on the mentor dashboard, so
// a mentor can fix the time by hand if the student really was there.

/**
 * @param {object} p
 * @param {number} p.timeIn        when the student signed in (UTC ms)
 * @param {number} p.now           when the job is running (UTC ms)
 * @param {number} p.penaltyHours  AUTO_SIGNOUT_PENALTY_HOURS from .env (default 2)
 * @returns {number} the sign-out time to record (UTC ms). Must be >= timeIn.
 */
export function chooseAutoSignoutTime({ timeIn, now, penaltyHours }) {
  // TODO(ITKAN): decide the rule for students who don't get signed out.
  // Until this is written, they're signed out at the moment the job runs (no penalty).
  return now;
}
