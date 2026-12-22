// Garmin has several type keys for one sport (trail_running, treadmill_running,
// virtual_run…). A skill is linked to the sport, and the pattern finds them all.
const ACTIVITIES = [
  { id: "running", label: "Running", match: /run/ },
  { id: "cycling", label: "Cycling", match: /cycling|biking|virtual_ride|cyclocross|bmx|e_bike/ },
  { id: "swimming", label: "Swimming", match: /swim/ },
  { id: "strength", label: "Strength training", match: /strength/ },
  { id: "walking", label: "Walking", match: /walking/ },
  { id: "hiking", label: "Hiking", match: /hiking/ },
  { id: "yoga", label: "Yoga", match: /yoga/ },
  { id: "pilates", label: "Pilates", match: /pilates/ },
  { id: "rowing", label: "Rowing", match: /rowing/ },
  { id: "climbing", label: "Climbing", match: /climbing|bouldering/ },
  { id: "martial_arts", label: "Boxing and martial arts", match: /boxing|martial/ },
  { id: "tennis", label: "Tennis", match: /^tennis/ },
  { id: "badminton", label: "Badminton", match: /badminton/ },
  { id: "football", label: "Football", match: /soccer/ },
  { id: "basketball", label: "Basketball", match: /basketball/ },
  { id: "golf", label: "Golf", match: /golf/ },
  { id: "dance", label: "Dance", match: /dance|dancing/ },
  { id: "skiing", label: "Skiing and snowboarding", match: /ski|snowboard/ },
];

export const ACTIVITY_OPTIONS = ACTIVITIES.map(({ id, label }) => ({ value: id, label }));
export const isActivity = (id: string) => ACTIVITIES.some((a) => a.id === id);
export const activityLabel = (id: string) => ACTIVITIES.find((a) => a.id === id)?.label ?? id;
export const isKind = (id: string, garminType: string) =>
  ACTIVITIES.find((a) => a.id === id)?.match.test(garminType) ?? false;
