window.DrawHostScoring = (() => {
  const {
    POINTS_CORRECT_GUESS,
    POINTS_ARTIST_PER_GUESS,
    POINTS_FOOLED_PLAYER
  } = window.DrawHostConstants;

  function buildVotingOptions(artistId, realPrompt, lies) {
    const options = [
      { authorId: artistId, text: realPrompt, isReal: true },
      ...lies.map(lie => ({
        authorId: lie.authorId,
        text: lie.text,
        isReal: false
      }))
    ];

    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }

    return options;
  }

  function scoreRound({ players, artistId, options, votes }) {
    const artist = players[artistId];
    const roundDeltas = {};

    Object.keys(players).forEach(id => {
      roundDeltas[id] = 0;
    });

    const breakdown = options.map((option, optionIndex) => {
      const voterIds = Object.entries(votes)
        .filter(([, chosenIdx]) => chosenIdx === optionIndex)
        .map(([voterId]) => voterId);

      if (option.isReal) {
        voterIds.forEach(voterId => {
          if (!players[voterId]) return;
          players[voterId].score += POINTS_CORRECT_GUESS;
          roundDeltas[voterId] += POINTS_CORRECT_GUESS;
        });

        if (artist) {
          const artistGain = voterIds.length * POINTS_ARTIST_PER_GUESS;
          artist.score += artistGain;
          roundDeltas[artistId] = (roundDeltas[artistId] || 0) + artistGain;
        }
      } else {
        const author = players[option.authorId];
        if (author && voterIds.length > 0) {
          const foolGain = voterIds.length * POINTS_FOOLED_PLAYER;
          author.score += foolGain;
          roundDeltas[option.authorId] = (roundDeltas[option.authorId] || 0) + foolGain;
        }
      }

      return {
        optionIndex,
        text: option.text,
        isReal: option.isReal,
        authorId: option.authorId,
        authorName: players[option.authorId]?.name || '?',
        voterIds,
        voterNames: voterIds.map(voterId => players[voterId]?.name || '?')
      };
    });

    return { breakdown, roundDeltas };
  }

  function getSortedStandings(players) {
    return Object.values(players).sort((a, b) => b.score - a.score);
  }

  return {
    buildVotingOptions,
    scoreRound,
    getSortedStandings
  };
})();