import fuzzysort from 'fuzzysort';
import type { CommandDestination } from './types';

// So that "cafe" finds "Café".
function normalize(text: string) {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase();
}

function directNameRank(destination: CommandDestination, query: string) {
  const normalizedName = normalize(destination.name);
  if (normalizedName === query) return 3;
  if (normalizedName.startsWith(query)) return 2;
  if (normalizedName.includes(query)) return 1;
  return 0;
}

export function searchDestinations(
  query: string,
  destinations: CommandDestination[],
): CommandDestination[] {
  const normalizedQuery = normalize(query.trim());
  if (!normalizedQuery) {
    // The builders already emit destinations grouped by kind in display order.
    return destinations;
  }

  return Array.from(
    fuzzysort.go(
      normalizedQuery,
      destinations.map((destination) => ({
        destination,
        searchText: normalize(destination.searchText),
      })),
      { key: 'searchText', threshold: -10000 },
    ),
  )
    .map(({ obj: { destination }, score }) => ({
      destination,
      score,
      rank: directNameRank(destination, normalizedQuery),
    }))
    .sort((left, right) => {
      if (right.rank !== left.rank) {
        return right.rank - left.rank;
      }

      const scoreDifference = right.score - left.score;
      if (scoreDifference !== 0) {
        return scoreDifference;
      }

      return left.destination.order - right.destination.order;
    })
    .map(({ destination }) => destination);
}
