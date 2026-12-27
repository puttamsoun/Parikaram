/** Prefer an existing selection, including a manually entered model ID.
 * Replace empty/default placeholders when the provider has a real model list. */
export function chooseDiscoveredModel(current: string, defaultModel: string, models: string[]): string {
  if (models.length === 0) return current;
  if (current && (models.includes(current) || (current !== defaultModel && current !== "local-model"))) {
    return current;
  }
  return models.includes(defaultModel) ? defaultModel : models[0];
}
