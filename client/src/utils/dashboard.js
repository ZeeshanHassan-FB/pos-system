export function getGreeting(date = new Date()) {
  const hour = date.getHours();

  if (hour >= 5 && hour < 12) return 'Good morning';    // 5:00 AM - 11:59 AM
  if (hour >= 12 && hour < 17) return 'Good afternoon'; // 12:00 PM - 4:59 PM
  if (hour >= 17 && hour < 21) return 'Good evening';   // 5:00 PM - 8:59 PM
  return 'Good night';                                  // 9:00 PM - 4:59 AM
}