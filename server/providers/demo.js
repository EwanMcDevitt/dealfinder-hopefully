// Demo catalog as a provider, so the full server pipeline runs without API keys.
import { searchCatalog } from '../../shared/demo.js';
import { detectCategory } from '../../shared/pipeline.js';

export const id = 'demo';
export const label = 'Demo catalog';
export const isConfigured = () => true;

export async function search(query) {
  const cat = detectCategory(query);
  return searchCatalog(query, { categoryId: cat?.id });
}
