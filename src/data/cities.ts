import type { GeoLocation } from '../types';
const rows: [string, string, number, number, string?][] = [
  ['New Delhi', 'Delhi', 28.6139, 77.209, 'नई दिल्ली|दिल्ली|delhi'],
  ['Mumbai', 'Maharashtra', 19.076, 72.8777, 'मुंबई|bombay'],
  ['Bengaluru', 'Karnataka', 12.9716, 77.5946, 'बेंगलुरु|bangalore'],
  ['Kolkata', 'West Bengal', 22.5726, 88.3639, 'कोलकाता|calcutta'],
  ['Chennai', 'Tamil Nadu', 13.0827, 80.2707, 'चेन्नई|madras'],
  ['Hyderabad', 'Telangana', 17.385, 78.4867, 'हैदराबाद'],
  ['Pune', 'Maharashtra', 18.5204, 73.8567, 'पुणे'],
  ['Ahmedabad', 'Gujarat', 23.0225, 72.5714, 'अहमदाबाद'],
  ['Jaipur', 'Rajasthan', 26.9124, 75.7873, 'जयपुर'],
  ['Lucknow', 'Uttar Pradesh', 26.8467, 80.9462, 'लखनऊ'],
  ['Kanpur', 'Uttar Pradesh', 26.4499, 80.3319, 'कानपुर'],
  ['Patna', 'Bihar', 25.5941, 85.1376, 'पटना'],
  ['Chandigarh', 'Chandigarh', 30.7333, 76.7794, 'चंडीगढ़'],
  ['Gurugram', 'Haryana', 28.4595, 77.0266, 'गुरुग्राम|gurgaon'],
  ['Noida', 'Uttar Pradesh', 28.5355, 77.391, 'नोएडा'],
  ['Bhopal', 'Madhya Pradesh', 23.2599, 77.4126, 'भोपाल'],
  ['Indore', 'Madhya Pradesh', 22.7196, 75.8577, 'इंदौर'],
  ['Nagpur', 'Maharashtra', 21.1458, 79.0882, 'नागपुर'],
  ['Surat', 'Gujarat', 21.1702, 72.8311, 'सूरत'],
  ['Kochi', 'Kerala', 9.9312, 76.2673, 'कोच्चि|cochin'],
  ['Guwahati', 'Assam', 26.1445, 91.7362, 'गुवाहाटी'],
  ['Bhubaneswar', 'Odisha', 20.2961, 85.8245, 'भुवनेश्वर'],
  ['Visakhapatnam', 'Andhra Pradesh', 17.6868, 83.2185, 'विशाखापत्तनम|vizag'],
  ['Varanasi', 'Uttar Pradesh', 25.3176, 82.9739, 'वाराणसी'],
  ['Amritsar', 'Punjab', 31.634, 74.8723, 'अमृतसर'],
  ['Dehradun', 'Uttarakhand', 30.3165, 78.0322, 'देहरादून'],
  ['Ranchi', 'Jharkhand', 23.3441, 85.3096, 'रांची'],
  ['Raipur', 'Chhattisgarh', 21.2514, 81.6296, 'रायपुर'],
  ['Thiruvananthapuram', 'Kerala', 8.5241, 76.9366, 'तिरुवनंतपुरम|trivandrum'],
  ['Srinagar', 'Jammu and Kashmir', 34.0837, 74.7973, 'श्रीनगर'],
];

export const CITIES: (GeoLocation & { aliases: string[] })[] = rows.map(([name, region, latitude, longitude, alias]) => ({
  name, region, latitude, longitude, countryCode: 'IN', timezone: 'Asia/Kolkata', via: 'preset',
  aliases: [name.toLowerCase(), ...(alias?.split('|') ?? [])],
}));

/** Finds a known city mentioned in free text (English or Hindi). */
export function findCityInText(text: string): GeoLocation | null {
  const t = text.toLowerCase();
  const hit = CITIES.find((c) =>
    c.aliases.some((a) => (/^[a-z ]+$/.test(a) ? new RegExp(`\\b${a}\\b`).test(t) : t.includes(a))),
  );
  if (!hit) return null;
  const { aliases: _aliases, ...loc } = hit;
  return loc;
}
