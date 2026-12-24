// Shared by the server and the page.
export const VARIANTS = 3;
/** How many titles the page takes; each gets its own thumbnail. */
export const TITLES = 3;
export const LIMITS = { title: 150, script: 2000, template: 3000, prompt: 8000 };
export const DEFAULT_TEMPLATE = `თემა: {title}
რა ხდება ვიდეოში: {script}
სტილი: რეალისტური ფოტო, ერთი მთავარი ობიექტი, ძლიერი ემოცია, კაშკაშა კონტრასტული ფერები, სუფთა ფონი.`;
