// Written by scripts/tour-shots.mjs. Take the pictures again rather than change it by hand.
import type { StaticImageData } from "next/image";
import type { LessonId } from "../lessons";
import tabs1PhoneLight from "./tabs-1-phone-light.webp";
import tabs1PhoneDark from "./tabs-1-phone-dark.webp";
import tabs1WideLight from "./tabs-1-wide-light.webp";
import tabs1WideDark from "./tabs-1-wide-dark.webp";
import skill1PhoneLight from "./skill-1-phone-light.webp";
import skill1PhoneDark from "./skill-1-phone-dark.webp";
import skill1WideLight from "./skill-1-wide-light.webp";
import skill1WideDark from "./skill-1-wide-dark.webp";
import checkIn1PhoneLight from "./check-in-1-phone-light.webp";
import checkIn1PhoneDark from "./check-in-1-phone-dark.webp";
import checkIn1WideLight from "./check-in-1-wide-light.webp";
import checkIn1WideDark from "./check-in-1-wide-dark.webp";
import checkIn2PhoneLight from "./check-in-2-phone-light.webp";
import checkIn2PhoneDark from "./check-in-2-phone-dark.webp";
import checkIn2WideLight from "./check-in-2-wide-light.webp";
import checkIn2WideDark from "./check-in-2-wide-dark.webp";
import checkIn3PhoneLight from "./check-in-3-phone-light.webp";
import checkIn3PhoneDark from "./check-in-3-phone-dark.webp";
import checkIn3WideLight from "./check-in-3-wide-light.webp";
import checkIn3WideDark from "./check-in-3-wide-dark.webp";
import checkIn4PhoneLight from "./check-in-4-phone-light.webp";
import checkIn4PhoneDark from "./check-in-4-phone-dark.webp";
import checkIn4WideLight from "./check-in-4-wide-light.webp";
import checkIn4WideDark from "./check-in-4-wide-dark.webp";
import note1PhoneLight from "./note-1-phone-light.webp";
import note1PhoneDark from "./note-1-phone-dark.webp";
import note1WideLight from "./note-1-wide-light.webp";
import note1WideDark from "./note-1-wide-dark.webp";
import note2PhoneLight from "./note-2-phone-light.webp";
import note2PhoneDark from "./note-2-phone-dark.webp";
import note2WideLight from "./note-2-wide-light.webp";
import note2WideDark from "./note-2-wide-dark.webp";
import ask1PhoneLight from "./ask-1-phone-light.webp";
import ask1PhoneDark from "./ask-1-phone-dark.webp";
import ask1WideLight from "./ask-1-wide-light.webp";
import ask1WideDark from "./ask-1-wide-dark.webp";
import ask2PhoneLight from "./ask-2-phone-light.webp";
import ask2PhoneDark from "./ask-2-phone-dark.webp";
import ask2WideLight from "./ask-2-wide-light.webp";
import ask2WideDark from "./ask-2-wide-dark.webp";
import search1PhoneLight from "./search-1-phone-light.webp";
import search1PhoneDark from "./search-1-phone-dark.webp";
import search1WideLight from "./search-1-wide-light.webp";
import search1WideDark from "./search-1-wide-dark.webp";
import search2PhoneLight from "./search-2-phone-light.webp";
import search2PhoneDark from "./search-2-phone-dark.webp";
import search2WideLight from "./search-2-wide-light.webp";
import search2WideDark from "./search-2-wide-dark.webp";
import look1PhoneLight from "./look-1-phone-light.webp";
import look1PhoneDark from "./look-1-phone-dark.webp";
import look1WideLight from "./look-1-wide-light.webp";
import look1WideDark from "./look-1-wide-dark.webp";
import look2PhoneLight from "./look-2-phone-light.webp";
import look2PhoneDark from "./look-2-phone-dark.webp";
import look2WideLight from "./look-2-wide-light.webp";
import look2WideDark from "./look-2-wide-dark.webp";
import look3PhoneLight from "./look-3-phone-light.webp";
import look3PhoneDark from "./look-3-phone-dark.webp";
import look3WideLight from "./look-3-wide-light.webp";
import look3WideDark from "./look-3-wide-dark.webp";
import run1PhoneLight from "./run-1-phone-light.webp";
import run1PhoneDark from "./run-1-phone-dark.webp";
import run1WideLight from "./run-1-wide-light.webp";
import run1WideDark from "./run-1-wide-dark.webp";
import review1PhoneLight from "./review-1-phone-light.webp";
import review1PhoneDark from "./review-1-phone-dark.webp";
import review1WideLight from "./review-1-wide-light.webp";
import review1WideDark from "./review-1-wide-dark.webp";
import money1PhoneLight from "./money-1-phone-light.webp";
import money1PhoneDark from "./money-1-phone-dark.webp";
import money1WideLight from "./money-1-wide-light.webp";
import money1WideDark from "./money-1-wide-dark.webp";

/** Where a step's ring goes, in hundredths of the picture. */
export type Mark = { n: number; x: number; y: number; w: number; h: number };
/** Across: how wide it was on the screen. */
export type Picture = { light: StaticImageData; dark: StaticImageData; across: number; marks: Mark[] };

export const SHOTS: Record<LessonId, { phone: Picture; wide: Picture }[]> = {
  "tabs": [
    { phone: { light: tabs1PhoneLight, dark: tabs1PhoneDark, across: 390, marks: [{n:1,x:18.7,y:80.3,w:22.6,h:18.3},{n:2,x:38.7,y:80.3,w:22.6,h:18.3},{n:3,x:58.7,y:80.3,w:22.6,h:18.3},{n:4,x:78.7,y:80.3,w:20.3,h:18.3},{n:5,x:1,y:80.3,w:20.3,h:18.3}] }, wide: { light: tabs1WideLight, dark: tabs1WideDark, across: 360, marks: [{n:1,x:1.1,y:31.9,w:64.7,h:15.6},{n:2,x:1.1,y:43.7,w:64.7,h:15.6},{n:3,x:1.1,y:55.6,w:64.7,h:15.6},{n:4,x:1.1,y:67.4,w:64.7,h:15.6},{n:5,x:1.1,y:20,w:64.7,h:15.6}] } },
  ],
  "skill": [
    { phone: { light: skill1PhoneLight, dark: skill1PhoneDark, across: 390, marks: [{n:1,x:5.1,y:45.6,w:89.7,h:11.6}] }, wide: { light: skill1WideLight, dark: skill1WideDark, across: 564, marks: [{n:1,x:2.5,y:35.2,w:95,h:7.1}] } },
  ],
  "check-in": [
    { phone: { light: checkIn1PhoneLight, dark: checkIn1PhoneDark, across: 390, marks: [{n:1,x:71.7,y:23.6,w:25.5,h:14.4}] }, wide: { light: checkIn1WideLight, dark: checkIn1WideDark, across: 360, marks: [{n:1,x:51.7,y:7,w:25.4,h:15.6}] } },
    { phone: { light: checkIn2PhoneLight, dark: checkIn2PhoneDark, across: 390, marks: [{n:2,x:3.1,y:33.9,w:93.8,h:22.6},{n:3,x:7.2,y:54.4,w:85.6,h:14.4}] }, wide: { light: checkIn2WideLight, dark: checkIn2WideDark, across: 580, marks: [{n:2,x:2.4,y:27.6,w:95.2,h:15.2},{n:3,x:5.2,y:41.4,w:89.7,h:9.7}] } },
    { phone: { light: checkIn3PhoneLight, dark: checkIn3PhoneDark, across: 390, marks: [{n:4,x:2.8,y:43.5,w:94.4,h:15.7}] }, wide: { light: checkIn3WideLight, dark: checkIn3WideDark, across: 582, marks: [{n:4,x:2.4,y:45.6,w:95.2,h:10.5}] } },
    { phone: { light: checkIn4PhoneLight, dark: checkIn4PhoneDark, across: 390, marks: [{n:5,x:2.8,y:7.5,w:94.4,h:92.1}] }, wide: { light: checkIn4WideLight, dark: checkIn4WideDark, across: 442, marks: [{n:5,x:3.2,y:8.8,w:93.7,h:84.8}] } },
  ],
  "note": [
    { phone: { light: note1PhoneLight, dark: note1PhoneDark, across: 390, marks: [{n:1,x:85.4,y:62.6,w:11.8,h:15.7}] }, wide: { light: note1WideLight, dark: note1WideDark, across: 360, marks: [{n:1,x:44.7,y:22.4,w:10.6,h:14.1}] } },
    { phone: { light: note2PhoneLight, dark: note2PhoneDark, across: 390, marks: [{n:2,x:6.2,y:7.5,w:87.7,h:77.3},{n:3,x:67.5,y:88.5,w:25.3,h:11.1}] }, wide: { light: note2WideLight, dark: note2WideDark, across: 416, marks: [{n:2,x:3.4,y:45.6,w:93.3,h:11.4}] } },
  ],
  "ask": [
    { phone: { light: ask1PhoneLight, dark: ask1PhoneDark, across: 390, marks: [{n:1,x:3.1,y:39.7,w:93.8,h:39.3},{n:2,x:84.1,y:61.9,w:10.8,h:14.4}] }, wide: { light: ask1WideLight, dark: ask1WideDark, across: 771, marks: [{n:1,x:1.8,y:75.8,w:96.4,h:19},{n:2,x:91.7,y:86.2,w:5.4,h:7.3}] } },
    { phone: { light: ask2PhoneLight, dark: ask2PhoneDark, across: 390, marks: [{n:3,x:2.8,y:22.3,w:94.4,h:58.2}] }, wide: { light: ask2WideLight, dark: ask2WideDark, across: 758, marks: [{n:3,x:1.8,y:24.7,w:96.3,h:26.3}] } },
  ],
  "search": [
    { phone: { light: search1PhoneLight, dark: search1PhoneDark, across: 390, marks: [{n:1,x:79.8,y:1.4,w:10.8,h:13.8}] }, wide: { light: search1WideLight, dark: search1WideDark, across: 360, marks: [{n:1,x:1.1,y:21.9,w:64.7,h:14.1}] } },
    { phone: { light: search2PhoneLight, dark: search2PhoneDark, across: 390, marks: [{n:2,x:3.1,y:7.5,w:93.8,h:20.2},{n:3,x:3.1,y:24.3,w:93.8,h:75.4}] }, wide: { light: search2WideLight, dark: search2WideDark, across: 612, marks: [{n:2,x:2.3,y:20.9,w:95.4,h:12.9},{n:3,x:2.3,y:31.6,w:95.4,h:49.2}] } },
  ],
  "look": [
    { phone: { light: look1PhoneLight, dark: look1PhoneDark, across: 390, marks: [{n:1,x:89,y:1.4,w:10,h:13.8}] }, wide: { light: look1WideLight, dark: look1WideDark, across: 360, marks: [{n:1,x:44.2,y:4.1,w:11.7,h:15.6}] } },
    { phone: { light: look2PhoneLight, dark: look2PhoneDark, across: 390, marks: [{n:2,x:1.8,y:51.5,w:96.4,h:22.6}] }, wide: { light: look2WideLight, dark: look2WideDark, across: 360, marks: [{n:2,x:19.2,y:43.7,w:61.7,h:15.6}] } },
    { phone: { light: look3PhoneLight, dark: look3PhoneDark, across: 390, marks: [{n:3,x:3.8,y:7.5,w:92.3,h:92.1}] }, wide: { light: look3WideLight, dark: look3WideDark, across: 509, marks: [{n:3,x:2.8,y:38.2,w:94.5,h:25.7}] } },
  ],
  "run": [
    { phone: { light: run1PhoneLight, dark: run1PhoneDark, across: 390, marks: [{n:1,x:3.1,y:38,w:93.8,h:26.7}] }, wide: { light: run1WideLight, dark: run1WideDark, across: 565, marks: [{n:1,x:2.5,y:27.4,w:95,h:17.5}] } },
  ],
  "review": [
    { phone: { light: review1PhoneLight, dark: review1PhoneDark, across: 390, marks: [{n:1,x:30.2,y:43.5,w:39.6,h:15.7}] }, wide: { light: review1WideLight, dark: review1WideDark, across: 360, marks: [{n:1,x:22.9,y:43,w:54.3,h:17}] } },
  ],
  "money": [
    { phone: { light: money1PhoneLight, dark: money1PhoneDark, across: 390, marks: [{n:1,x:70.9,y:44.2,w:25.3,h:14.4}] }, wide: { light: money1WideLight, dark: money1WideDark, across: 360, marks: [{n:1,x:50,y:43.7,w:26,h:15.6}] } },
  ],
};
