window.DrawHostScoring = (() => {
  const { MIN_RATING, MAX_RATING } = window.DrawHostConstants;

  function normalizeRating(value) {
    const num = Number(value);
    if (!Number.isInteger(num)) return null;
    if (num < MIN_RATING || num > MAX_RATING) return null;
    return num;
  }

  function scoreRatingRound({ players, artistId, ratings }) {
    const artist = players[artistId];
    const entries = Object.entries(ratings || {})
      .filter(([voterId]) => voterId !== artistId)
      .map(([voterId, rawRating]) => ({
        voterId,
        voterName: players[voterId]?.name || '?',
        voterAvatar: players[voterId]?.avatar || '',
        rating: normalizeRating(rawRating)
      }))
      .filter(entry => entry.rating !== null);

    const totalRating = entries.reduce((sum, entry) => sum + entry.rating, 0);
    const count = entries.length;
    const average = count > 0 ? Number((totalRating / count).toFixed(1)) : 0;
    const pointsAwarded = count > 0 ? Math.round(totalRating / count) : 0;

    if (artist) {
      artist.score += pointsAwarded;
    }

    return {
      entries,
      count,
      totalRating,
      average,
      pointsAwarded
    };
  }

  function getSortedStandings(players) {
    return Object.values(players).sort((a, b) => b.score - a.score);
  }

  return {
    normalizeRating,
    scoreRatingRound,
    getSortedStandings
  };
})();