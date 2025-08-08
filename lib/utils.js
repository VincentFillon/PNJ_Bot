// Analyse simplifiée des réputations pour générer une ligne collective
function summarizeReputation(reputations) {
  const counts = {};
  for (const rep of reputations) {
    counts[rep] = (counts[rep] || 0) + 1;
  }

  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const [dominantRep, count] = entries[0];

  if (dominantRep.includes('noble') || dominantRep.includes('célèbre') || dominantRep.includes('héroïque')) {
    return 'Le groupe est connu pour ses exploits et inspire le respect.';
  } else if (dominantRep.includes('mal vu') || dominantRep.includes('soupçonné') || dominantRep.includes('dangereux')) {
    return 'Le groupe est entouré de rumeurs inquiétantes et suscite la méfiance.';
  } else {
    return 'Le groupe semble compétent, mais leur réputation varie selon les rumeurs.';
  }
}

export function generateGroupDescription(players) {
  if (players.length === 0) return 'Le groupe semble vide pour le moment.';

  const lines = [];
  lines.push('Voici les membres du groupe qui te font face :');

  const groupReputation = [];

  for (const player of players) {
    if (player.reputation && player.reputation.toLowerCase() !== 'inconnue') {
      groupReputation.push(player.reputation.toLowerCase());
    }
    lines.push(player.getDescription());
  }

  // Résumé de réputation collective
  if (groupReputation.length > 0) {
    const reputationSummary = summarizeReputation(groupReputation);
    lines.push(reputationSummary);
  } else {
    lines.push('Le groupe semble bien équipé, mais leur réputation reste inconnue.');
  }

  return lines.join('\n');
}
