/** Turns the pictures in markdown an AI wrote into links, before it's kept as a note. See components/ui/markdown-impl.tsx. */
export const linkPictures = (markdown: string) => markdown.replace(/!+(?=\[)/g, "");
