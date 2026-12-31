// Which phone this is and whether the page is open inside another app. Apps
// like X, Instagram and Telegram show pages in a window of their own, which
// cannot put anything on the home screen.
const APPS = /Instagram|FBAN|FBAV|FB_IAB|Twitter|Telegram|LinkedInApp|Snapchat|BytedanceWebview|musical_ly|TikTok|Line\/|MicroMessenger|WhatsApp|Pinterest|Reddit|Discord/i;

/// `touch` is navigator.maxTouchPoints: an iPad says it is a Mac.
export function where(agent, touch = 0) {
  const phone = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touch > 1) ? "iphone" : /Android/.test(agent) ? "android" : "";
  // Every real browser on an iPhone says Safari; a window inside an app often
  // does not. On Android such a window says "wv".
  const inside = !!phone && (APPS.test(agent) || (phone === "iphone" ? !/Safari\//.test(agent) : /; wv\)/.test(agent)));
  return { phone, inside };
}
