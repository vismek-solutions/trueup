const TAG = /\[[\w-]+(?:\/[\w-]+)+\]/g;

export const tagOf = (intent: string, claim: string): string => `[${intent}/${claim}]`;

export const tagsIn = (title: string): readonly string[] => [...new Set(title.match(TAG))];
