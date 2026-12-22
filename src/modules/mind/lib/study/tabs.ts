/** Study's tabs, in order. The page and the tab strip both read this list. */
export const STUDY_TABS = ["overview", "tasks", "review", "quiz", "cards", "calendar"] as const;
export type StudyTab = (typeof STUDY_TABS)[number];

export const isStudyTab = (tab: string | undefined): tab is StudyTab => STUDY_TABS.some((t) => t === tab);
