/** A matching MediaWiki username alone does not establish authorship of earlier edits. */
export const contributorHref = (name: string) => "/bidragsyter/" + encodeURIComponent(name);
