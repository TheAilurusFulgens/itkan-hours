// The leaderboard card a student sees on their phone right after they sign out with a
// tag tap, under "This visit" and "Season". The data comes from seasonStanding() in
// lib/hours.js.

/**
 * @param {object} standing
 * @param {number} standing.hours       season hours now, this visit included
 * @param {number} standing.rank        leaderboard rank now (ties share a rank)
 * @param {number} standing.rankBefore  rank before this visit
 * @param {{first_name: string, last_name: string, hours: number}[]} standing.passed
 *        students they overtook with this visit, closest first
 * @param {{first_name: string, last_name: string, hours: number, gap: number} | null} standing.nextUp
 *        the nearest student still ahead of them, and the hours between them (null at #1)
 * @returns {{ title: string, detail: string } | null}
 *        what the card says, or null to leave the card out
 *
 * Example: { title: "You moved up to #3", detail: "You passed Ibrahim by 2.1 hours." }
 */
export function rankNote(standing) {
  // TODO: decide what students see here. Things to weigh:
  //  - Moving up is the moment worth celebrating. What about a visit that doesn't change
  //    their rank: say nothing, or show how close the next person is (nextUp.gap)?
  //  - Naming classmates ("You passed Ibrahim") is motivating for some and pressure for
  //    others. First names only, or no names at all?
  //  - What should #1 see? And someone with a tiny season total?
  return null;
}
