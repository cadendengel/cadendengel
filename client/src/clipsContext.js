import { createContext } from 'react'

// [{ paused }, setState]: one pause or play for every project clip on the page.
// Each press sets a new object, so that a press on play starts every clip again.
export const ClipsContext = createContext(null);
