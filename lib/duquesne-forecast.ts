export const DUQUESNE_FORECAST_TABLES_URL =
  "https://www.pjm.com/-/media/DotCom/planning/res-adeq/load-forecast/2026-load-report-tables.xlsx";

// DLCO summer peak row of the January 2026 PJM forecast, Table B-1, in MW.
export const DUQUESNE_SUMMER_FORECAST = [
  { year: 2026, peakMw: 2674 },
  { year: 2027, peakMw: 2663 },
  { year: 2028, peakMw: 2655 },
  { year: 2029, peakMw: 2656 },
  { year: 2030, peakMw: 2705 },
  { year: 2031, peakMw: 2737 },
  { year: 2032, peakMw: 2753 },
  { year: 2033, peakMw: 2765 },
  { year: 2034, peakMw: 2780 },
  { year: 2035, peakMw: 2800 },
  { year: 2036, peakMw: 2828 },
  { year: 2037, peakMw: 2855 },
  { year: 2038, peakMw: 2885 },
  { year: 2039, peakMw: 2917 },
  { year: 2040, peakMw: 2956 },
  { year: 2041, peakMw: 2992 },
  { year: 2042, peakMw: 3028 },
  { year: 2043, peakMw: 3065 },
  { year: 2044, peakMw: 3102 },
  { year: 2045, peakMw: 3145 },
  { year: 2046, peakMw: 3184 },
] as const;

export const DEFAULT_DUQUESNE_FORECAST_YEAR = 2027;

export function duquesneForecast(year: number | undefined) {
  return DUQUESNE_SUMMER_FORECAST.find((row) => row.year === year)
    ?? DUQUESNE_SUMMER_FORECAST.find((row) => row.year === DEFAULT_DUQUESNE_FORECAST_YEAR)!;
}
