// Countries and categories offered by the site and by the MCP tools.
export const REGIONS = [
  { code: "GE", label: "საქართველო", lang: "ka" },
  { code: "US", label: "აშშ", lang: "en" },
  { code: "GB", label: "დიდი ბრიტანეთი", lang: "en" },
  { code: "DE", label: "გერმანია", lang: "de" },
  { code: "UA", label: "უკრაინა", lang: "uk" },
  { code: "TR", label: "თურქეთი", lang: "tr" },
  { code: "RU", label: "რუსეთი", lang: "ru" },
];

/** Search regions plus "all countries" (no regionCode sent to YouTube, English suggestions). */
export const REGIONS_GLOBAL = [{ code: "ALL", label: "გლობალი (ყველა ქვეყანა)", lang: "en" }, ...REGIONS];

/** YouTube video categories for the trending list; "" means all of them. */
export const CATEGORIES = [["", "ყველა"], ["10", "მუსიკა"], ["20", "გეიმინგი"], ["24", "გართობა"], ["22", "ხალხი და ბლოგები"], ["27", "განათლება"], ["28", "მეცნიერება და ტექ."], ["17", "სპორტი"], ["25", "ახალი ამბები"], ["26", "როგორ და სტილი"]];
