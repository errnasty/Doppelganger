/** Only the year is known, so half the time this is a year too many: close enough for tables that go by ten. */
export const ageIn = (birthYear: number, day = new Date().toISOString()) => Number(day.slice(0, 4)) - birthYear;

export const isAdultAge = (age: number) => age >= 16 && age <= 110;
