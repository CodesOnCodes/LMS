/** What children are praised for. Each value has its own strip in a child's cloth. */
export const VALUES = { kindness: "Kindness", courage: "Courage", effort: "Effort", curiosity: "Curiosity", teamwork: "Teamwork", leadership: "Leadership" } as const;
export type Value = keyof typeof VALUES;
export const isValue = (v: string): v is Value => Object.hasOwn(VALUES, v);
