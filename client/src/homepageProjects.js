// The projects that get a card on the homepage, and whether a link card to the page with every project
// follows them. A link card in place of a single project saves no room, so that project is shown instead.
export function pickHomepageProjects(projects, count) {
  const showLinkCard = projects.length > count + 1;
  return { shown: showLinkCard ? projects.slice(0, count) : projects, showLinkCard };
}
